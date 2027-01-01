import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { LightFlickerMode, SceneLight3d } from '../types';

interface SceneLightNodeProps {
  light: SceneLight3d;
  isSelected: boolean;
  hideHelpers: boolean;
  accentColor: string;
  registerSceneNode: (id: string, node: THREE.Object3D | null) => void;
  onSelect: (id: string, shiftKey: boolean) => void;
}

function hashSeed(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i += 1) {
    h = (h * 31 + id.charCodeAt(i)) % 997;
  }
  return h * 0.137;
}

function computeFlickerMultiplier(
  mode: LightFlickerMode,
  elapsed: number,
  speed: number,
  depth01: number,
  seed: number,
): number {
  const t = elapsed * speed + seed;
  if (mode === 'pulse') {
    const wave = 0.5 + 0.5 * Math.sin(t * Math.PI * 1.4);
    return 1 - depth01 * (1 - wave);
  }
  if (mode === 'fluorescent') {
    const hum = Math.sin(t * 28.0) * 0.18 + Math.sin(t * 7.3) * 0.25;
    const drop = Math.sin(t * 1.9) > 0.86 && Math.sin(t * 21.0) > 0.2 ? 0.72 : 0;
    return Math.max(0.08, 1 - depth01 * Math.max(0, Math.min(1, drop + (0.5 - hum * 0.5) * 0.35)));
  }
  if (mode === 'faulty') {
    const step = Math.floor(t * 6.5);
    const n = Math.abs(Math.sin(step * 12.9898 + seed * 78.233) * 43758.5453) % 1;
    const cut = n < 0.22 ? 0.92 : n < 0.42 ? 0.45 : 0;
    return Math.max(0.05, 1 - depth01 * cut);
  }
  // candle
  const w1 = Math.sin(t * 3.7) * 0.35;
  const w2 = Math.sin(t * 8.3 + 1.4) * 0.25;
  const w3 = Math.sin(t * 17.1 + 2.9) * 0.15;
  const raw = 0.5 + 0.5 * (w1 + w2 + w3);
  return Math.max(0.15, 1 - depth01 * Math.max(0, 1 - raw) * 0.75);
}

export const SceneLightNode = memo(function SceneLightNode({
  light,
  isSelected,
  hideHelpers,
  accentColor,
  registerSceneNode,
  onSelect,
}: SceneLightNodeProps) {
  const spotRef = useRef<THREE.SpotLight | null>(null);
  const pointRef = useRef<THREE.PointLight | null>(null);
  const seed = useMemo(() => hashSeed(light.id), [light.id]);

  // Target lives inside the rotating group at local (0, -1, 0) so light beam rotates 1:1 with gizmo
  const spotTarget = useMemo(() => {
    const obj = new THREE.Object3D();
    obj.position.set(0, -1, 0);
    return obj;
  }, []);

  const bulbGeo = useMemo(() => new THREE.SphereGeometry(0.18, 16, 12), []);
  const ringGeo = useMemo(() => new THREE.RingGeometry(0.24, 0.29, 24), []);

  const coneHeight = 1.4;
  const coneGeo = useMemo(() => {
    const radius = Math.tan(THREE.MathUtils.degToRad(Math.min(75, Math.max(8, light.angleDeg)))) * coneHeight;
    const cone = new THREE.ConeGeometry(radius, coneHeight, 16, 1, true);
    cone.translate(0, -coneHeight * 0.5, 0);
    const edges = new THREE.EdgesGeometry(cone, 12);
    cone.dispose();
    return edges;
  }, [light.angleDeg]);

  const bulbMat = useMemo(() => {
    const c = new THREE.Color(light.color);
    if (light.intensity > 0) c.multiplyScalar(1.55);
    return new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
  }, [light.color, light.intensity]);
  const ringMat = useMemo(() => new THREE.MeshBasicMaterial({ color: accentColor, side: THREE.DoubleSide }), [accentColor]);
  const coneMat = useMemo(
    () => new THREE.LineBasicMaterial({ color: isSelected ? accentColor : light.color }),
    [accentColor, isSelected, light.color],
  );

  useEffect(() => () => bulbGeo.dispose(), [bulbGeo]);
  useEffect(() => () => ringGeo.dispose(), [ringGeo]);
  useEffect(() => () => coneGeo.dispose(), [coneGeo]);
  useEffect(() => () => bulbMat.dispose(), [bulbMat]);
  useEffect(() => () => ringMat.dispose(), [ringMat]);
  useEffect(() => () => coneMat.dispose(), [coneMat]);

  useEffect(() => {
    if (light.kind === 'spot' && spotRef.current) {
      spotRef.current.target = spotTarget;
    }
  }, [light.kind, spotTarget]);

  useEffect(() => {
    const target = light.kind === 'spot' ? spotRef.current : pointRef.current;
    if (target && !light.flicker?.enabled) {
      target.intensity = light.intensity;
    }
  }, [light.flicker?.enabled, light.intensity, light.kind]);

  useEffect(() => {
    return () => {
      if (spotRef.current?.shadow?.map) {
        spotRef.current.shadow.map.dispose();
        spotRef.current.shadow.map = null;
      }
      if (pointRef.current?.shadow?.map) {
        pointRef.current.shadow.map.dispose();
        pointRef.current.shadow.map = null;
      }
    };
  }, [light.castShadow, light.kind]);

  useFrame(({ clock }) => {
    const flicker = light.flicker;
    if (!flicker?.enabled) return;
    const depth01 = Math.max(0, Math.min(1, flicker.intensity / 100));
    const mult = computeFlickerMultiplier(flicker.mode, clock.elapsedTime, flicker.speed, depth01, seed);
    const nextIntensity = light.intensity * mult;
    if (light.kind === 'spot' && spotRef.current) {
      spotRef.current.intensity = nextIntensity;
    } else if (pointRef.current) {
      pointRef.current.intensity = nextIntensity;
    }
    bulbMat.color.set(light.color).multiplyScalar(Math.max(0.2, 1.55 * mult));
  });

  const rx = THREE.MathUtils.degToRad(light.rotation.x);
  const ry = THREE.MathUtils.degToRad(light.rotation.y);
  const rz = THREE.MathUtils.degToRad(light.rotation.z);

  return (
    <group
      ref={(node) => registerSceneNode(light.id, node)}
      name={light.id}
      position={[light.position.x, light.position.y, light.position.z]}
      rotation={[rx, ry, rz]}
    >
      {light.kind === 'spot' ? (
        <>
          <primitive object={spotTarget} />
          <spotLight
            ref={spotRef}
            color={light.color}
            intensity={light.intensity}
            distance={light.distance}
            angle={THREE.MathUtils.degToRad(light.angleDeg)}
            penumbra={light.penumbra}
            decay={1.4}
            castShadow={light.castShadow}
            shadow-mapSize={[512, 512]}
            shadow-bias={-0.0005}
            shadow-normalBias={0.03}
          />
        </>
      ) : (
        <pointLight
          ref={pointRef}
          color={light.color}
          intensity={light.intensity}
          distance={light.distance}
          decay={1.4}
          castShadow={light.castShadow}
          shadow-mapSize={[512, 512]}
          shadow-bias={-0.001}
        />
      )}

      {!hideHelpers && (
        <group
          onClick={(event) => {
            event.stopPropagation();
            onSelect(light.id, Boolean(event.shiftKey));
          }}
        >
          <mesh geometry={bulbGeo} material={bulbMat} />
          {isSelected && <mesh geometry={ringGeo} material={ringMat} rotation={[Math.PI / 2, 0, 0]} raycast={() => null} />}
          {light.kind === 'spot' && <lineSegments geometry={coneGeo} material={coneMat} raycast={() => null} />}
        </group>
      )}
    </group>
  );
});

import { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { SceneLight3d } from '../types';

interface SceneLightNodeProps {
  light: SceneLight3d;
  isSelected: boolean;
  hideHelpers: boolean;
  accentColor: string;
  objectMapRef: React.MutableRefObject<Map<string, THREE.Object3D>>;
  onSelect: (id: string) => void;
}

export const SceneLightNode = memo(function SceneLightNode({
  light,
  isSelected,
  hideHelpers,
  accentColor,
  objectMapRef,
  onSelect,
}: SceneLightNodeProps) {
  const spotRef = useRef<THREE.SpotLight | null>(null);
  const pointRef = useRef<THREE.PointLight | null>(null);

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

  const bulbMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: light.color }),
    [light.color],
  );
  const ringMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: accentColor, side: THREE.DoubleSide }),
    [accentColor],
  );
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

  // Dispose shadow map when disabling shadows or unmounting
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

  const rx = THREE.MathUtils.degToRad(light.rotation.x);
  const ry = THREE.MathUtils.degToRad(light.rotation.y);
  const rz = THREE.MathUtils.degToRad(light.rotation.z);

  return (
    <group
      ref={(node) => {
        if (node) objectMapRef.current.set(light.id, node);
        else objectMapRef.current.delete(light.id);
      }}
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
            onSelect(light.id);
          }}
        >
          <mesh geometry={bulbGeo} material={bulbMat} />
          {isSelected && <mesh geometry={ringGeo} material={ringMat} rotation={[Math.PI / 2, 0, 0]} />}
          {light.kind === 'spot' && <lineSegments geometry={coneGeo} material={coneMat} />}
        </group>
      )}
    </group>
  );
});

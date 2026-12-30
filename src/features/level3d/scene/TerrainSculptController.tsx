import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { clampScale3d } from '../primitives/primitiveGeometry';
import {
  applyTerrainBrush,
  createFlatTerrainHeights,
  DEFAULT_TERRAIN_RESOLUTION,
  updateTerrainGeometryHeights,
} from '../primitives/terrainMorphEngine';
import { useLevel3dStore } from '../store/useLevel3dStore';

interface TerrainSculptControllerProps {
  objectMapRef: React.MutableRefObject<Map<string, THREE.Object3D>>;
  orbitRef: React.MutableRefObject<OrbitControlsImpl | null>;
  isTransformingRef: React.MutableRefObject<boolean>;
  lastTransformEndRef: React.MutableRefObject<number>;
}

export function TerrainSculptController({
  objectMapRef,
  orbitRef,
  isTransformingRef,
  lastTransformEndRef,
}: TerrainSculptControllerProps) {
  const { camera, gl } = useThree();
  const cameraMode = useLevel3dStore((s) => s.cameraMode);
  const activeTool = useLevel3dStore((s) => s.activeTool);
  const selectedTerrain = useLevel3dStore((s) => {
    const obj = s.objects.find((item) => item.id === s.selectedObjectId);
    return obj?.kind === 'terrain' ? obj : null;
  });
  const commitObjectChange = useLevel3dStore((s) => s.commitObjectChange);

  const ringRef = useRef<THREE.Mesh | null>(null);
  const raycasterRef = useRef(new THREE.Raycaster());
  const ndcRef = useRef(new THREE.Vector2());
  const sculptingRef = useRef(false);
  const beforeHeightsRef = useRef<number[] | null>(null);
  const workingHeightsRef = useRef<number[] | null>(null);
  const flattenTargetYRef = useRef(0);
  const modifiedRef = useRef(false);
  const lastHitLocalRef = useRef<{ lx: number; lz: number } | null>(null);
  const activeTerrainIdRef = useRef<string | null>(null);

  const enabled = cameraMode !== 'walk' && activeTool === 'morph' && selectedTerrain !== null;

  const ringGeo = useMemo(() => {
    const g = new THREE.RingGeometry(0.92, 1.0, 48);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);

  const ringMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#f59e0b',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        depthTest: false,
      }),
    [],
  );

  useEffect(() => () => ringGeo.dispose(), [ringGeo]);
  useEffect(() => () => ringMat.dispose(), [ringMat]);

  useEffect(() => {
    if (!enabled || !selectedTerrain) {
      if (ringRef.current) ringRef.current.visible = false;
      return;
    }

    const dom = gl.domElement;
    const terrainId = selectedTerrain.id;
    activeTerrainIdRef.current = terrainId;

    const raycastTerrain = (clientX: number, clientY: number) => {
      const node = objectMapRef.current.get(terrainId);
      if (!(node instanceof THREE.Mesh)) return null;
      const rect = dom.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      ndcRef.current.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycasterRef.current.setFromCamera(ndcRef.current, camera);
      const hits = raycasterRef.current.intersectObject(node, false);
      const hit = hits[0];
      if (!hit) return null;
      const localPt = node.worldToLocal(hit.point.clone());
      return { hit, localPt, mesh: node };
    };

    const finishSculpt = () => {
      if (!sculptingRef.current) return;
      sculptingRef.current = false;
      isTransformingRef.current = false;
      lastTransformEndRef.current = performance.now();
      if (orbitRef.current) orbitRef.current.enabled = true;

      const before = beforeHeightsRef.current;
      const after = workingHeightsRef.current;
      beforeHeightsRef.current = null;
      workingHeightsRef.current = null;

      if (modifiedRef.current && before && after) {
        commitObjectChange(terrainId, { terrainHeights: before }, { terrainHeights: after });
      }
      modifiedRef.current = false;
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0 || event.altKey) return;
      const res = raycastTerrain(event.clientX, event.clientY);
      if (!res) return;

      const st = useLevel3dStore.getState();
      const obj = st.objects.find((i) => i.id === terrainId);
      if (!obj || obj.kind !== 'terrain') return;

      const resolution = obj.terrainResolution ?? DEFAULT_TERRAIN_RESOLUTION;
      const current =
        obj.terrainHeights && obj.terrainHeights.length === (resolution + 1) * (resolution + 1)
          ? [...obj.terrainHeights]
          : createFlatTerrainHeights(resolution);

      event.stopPropagation();
      sculptingRef.current = true;
      isTransformingRef.current = true;
      modifiedRef.current = false;
      beforeHeightsRef.current = [...current];
      workingHeightsRef.current = current;
      flattenTargetYRef.current = res.localPt.y;
      lastHitLocalRef.current = { lx: res.localPt.x, lz: res.localPt.z };
      if (orbitRef.current) orbitRef.current.enabled = false;

      const changed = applyTerrainBrush(
        current,
        resolution,
        clampScale3d(obj.scale.x),
        clampScale3d(obj.scale.z),
        res.localPt.x,
        res.localPt.z,
        st.terrainBrush,
        flattenTargetYRef.current,
        0.04,
      );
      if (changed) {
        modifiedRef.current = true;
        updateTerrainGeometryHeights(res.mesh.geometry, current);
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      const res = raycastTerrain(event.clientX, event.clientY);
      if (ringRef.current) {
        if (res) {
          const r = useLevel3dStore.getState().terrainBrush.radius;
          ringRef.current.visible = true;
          ringRef.current.position.set(res.hit.point.x, res.hit.point.y + 0.08, res.hit.point.z);
          ringRef.current.scale.set(r, 1, r);
          lastHitLocalRef.current = { lx: res.localPt.x, lz: res.localPt.z };
        } else {
          ringRef.current.visible = false;
          if (!sculptingRef.current) lastHitLocalRef.current = null;
        }
      }
    };

    dom.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', finishSculpt);
    window.addEventListener('blur', finishSculpt);

    return () => {
      finishSculpt();
      dom.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', finishSculpt);
      window.removeEventListener('blur', finishSculpt);
      if (ringRef.current) ringRef.current.visible = false;
    };
  }, [
    camera,
    commitObjectChange,
    enabled,
    gl,
    isTransformingRef,
    lastTransformEndRef,
    objectMapRef,
    orbitRef,
    selectedTerrain?.id,
  ]);

  useFrame((_, delta) => {
    if (!enabled || !sculptingRef.current) return;
    const hitLocal = lastHitLocalRef.current;
    const working = workingHeightsRef.current;
    const terrainId = activeTerrainIdRef.current;
    if (!hitLocal || !working || !terrainId) return;

    const st = useLevel3dStore.getState();
    const obj = st.objects.find((i) => i.id === terrainId);
    const node = objectMapRef.current.get(terrainId);
    if (!obj || !(node instanceof THREE.Mesh)) return;

    const resolution = obj.terrainResolution ?? DEFAULT_TERRAIN_RESOLUTION;
    const changed = applyTerrainBrush(
      working,
      resolution,
      clampScale3d(obj.scale.x),
      clampScale3d(obj.scale.z),
      hitLocal.lx,
      hitLocal.lz,
      st.terrainBrush,
      flattenTargetYRef.current,
      Math.min(0.05, delta),
    );
    if (changed) {
      modifiedRef.current = true;
      updateTerrainGeometryHeights(node.geometry, working);
    }
  });

  if (!enabled) return null;

  return (
    <mesh
      ref={ringRef}
      geometry={ringGeo}
      material={ringMat}
      renderOrder={20}
      visible={false}
    />
  );
}

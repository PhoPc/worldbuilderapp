import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { clampScale3d } from '../primitives/primitiveGeometry';
import { applyTerrainBrush, createFlatTerrainHeights, DEFAULT_TERRAIN_RESOLUTION, updateTerrainGeometryHeights } from '../primitives/terrainMorphEngine';
import { exportTerrainPaintDataUrl, markTerrainPaintCurrent, paintTerrainBrushDab } from '../primitives/terrainPaintEngine';
import { buildSyncedScatterPatches, captureTerrainScatterTrackPlan, type TerrainScatterTrackPlan } from '../scatter/scatterTerrainSync';
import { isItemEffectivelyHidden, isItemEffectivelyLocked } from '../store/level3dGroupHelpers';
import type { BatchItemPatch } from '../store/level3dHistory';
import { useLevel3dStore } from '../store/useLevel3dStore';

interface TerrainSculptControllerProps {
  objectMapRef: React.MutableRefObject<Map<string, THREE.Object3D>>;
  orbitRef: React.MutableRefObject<OrbitControlsImpl | null>;
  isTransformingRef: React.MutableRefObject<boolean>;
  lastTransformEndRef: React.MutableRefObject<number>;
}

export function TerrainSculptController({
  objectMapRef, orbitRef, isTransformingRef, lastTransformEndRef,
}: TerrainSculptControllerProps) {
  const { camera, gl } = useThree();
  const cameraMode = useLevel3dStore((s) => s.cameraMode);
  const activeTool = useLevel3dStore((s) => s.activeTool);
  const terrainToolTab = useLevel3dStore((s) => s.terrainToolTab);
  const paintColor = useLevel3dStore((s) => s.terrainPaintBrush.color);
  const paintErase = useLevel3dStore((s) => s.terrainPaintBrush.erase);
  const selectedTerrain = useLevel3dStore((s) => {
    const obj = s.objects.find((item) => item.id === s.selectedObjectId);
    if (!obj || obj.kind !== 'terrain') return null;
    if (isItemEffectivelyHidden(obj, s.groups) || isItemEffectivelyLocked(obj, s.groups)) return null;
    return obj;
  });
  const commitObjectChange = useLevel3dStore((s) => s.commitObjectChange);
  const commitMultiTransform = useLevel3dStore((s) => s.commitMultiTransform);
  const setTerrainBrushActive = useLevel3dStore((s) => s.setTerrainBrushActive);

  const ringRef = useRef<THREE.Mesh | null>(null);
  const raycasterRef = useRef(new THREE.Raycaster());
  const ndcRef = useRef(new THREE.Vector2());
  const activeModeRef = useRef<'sculpt' | 'paint' | null>(null);
  const beforeHeightsRef = useRef<number[] | null>(null);
  const workingHeightsRef = useRef<number[] | null>(null);
  const scatterTrackPlanRef = useRef<TerrainScatterTrackPlan | null>(null);
  const beforePaintUrlRef = useRef<string | null>(null);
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
    () => new THREE.MeshBasicMaterial({ color: '#f59e0b', side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthTest: false }),
    [],
  );

  useEffect(() => {
    ringMat.color.set(terrainToolTab === 'paint' ? (paintErase ? '#ef4444' : paintColor) : '#f59e0b');
  }, [paintColor, paintErase, ringMat, terrainToolTab]);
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
      ndcRef.current.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
      raycasterRef.current.setFromCamera(ndcRef.current, camera);
      const hit = raycasterRef.current.intersectObject(node, false)[0];
      return hit ? { hit, localPt: node.worldToLocal(hit.point.clone()), mesh: node } : null;
    };

    const finishStroke = () => {
      const mode = activeModeRef.current;
      if (!mode) return;
      activeModeRef.current = null;
      isTransformingRef.current = false;
      lastTransformEndRef.current = performance.now();
      if (orbitRef.current) orbitRef.current.enabled = true;
      setTerrainBrushActive(false);

      if (mode === 'sculpt') {
        const before = beforeHeightsRef.current;
        const after = workingHeightsRef.current;
        const plan = scatterTrackPlanRef.current;
        beforeHeightsRef.current = null;
        workingHeightsRef.current = null;
        scatterTrackPlanRef.current = null;
        if (modifiedRef.current && before && after) {
          const st = useLevel3dStore.getState();
          const obj = st.objects.find((i) => i.id === terrainId);
          const scatterPatches = obj
            ? buildSyncedScatterPatches(obj, after, plan, st.scatterBrush.alignNormal)
            : [];
          const patches: BatchItemPatch[] = [
            { kind: 'object', id: terrainId, before: { terrainHeights: before }, after: { terrainHeights: after } },
            ...scatterPatches,
          ];
          commitMultiTransform(patches);
        }
      } else {
        const beforeUrl = beforePaintUrlRef.current;
        beforePaintUrlRef.current = null;
        if (modifiedRef.current) {
          const afterUrl = exportTerrainPaintDataUrl(terrainId);
          markTerrainPaintCurrent(terrainId, afterUrl);
          commitObjectChange(terrainId, { terrainPaintDataUrl: beforeUrl }, { terrainPaintDataUrl: afterUrl });
        }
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

      event.stopPropagation();
      isTransformingRef.current = true;
      modifiedRef.current = false;
      lastHitLocalRef.current = { lx: res.localPt.x, lz: res.localPt.z };
      if (orbitRef.current) orbitRef.current.enabled = false;
      setTerrainBrushActive(true);

      if (st.terrainToolTab === 'paint') {
        activeModeRef.current = 'paint';
        beforePaintUrlRef.current = obj.terrainPaintDataUrl ?? null;
        if (paintTerrainBrushDab(terrainId, clampScale3d(obj.scale.x), clampScale3d(obj.scale.z), res.localPt.x, res.localPt.z, st.terrainPaintBrush, 0.04)) {
          modifiedRef.current = true;
        }
        return;
      }

      activeModeRef.current = 'sculpt';
      const resolution = obj.terrainResolution ?? DEFAULT_TERRAIN_RESOLUTION;
      const current = obj.terrainHeights && obj.terrainHeights.length === (resolution + 1) * (resolution + 1)
        ? [...obj.terrainHeights]
        : createFlatTerrainHeights(resolution);

      beforeHeightsRef.current = [...current];
      workingHeightsRef.current = current;
      scatterTrackPlanRef.current = captureTerrainScatterTrackPlan(obj, current, st.scatters, st.groups);
      flattenTargetYRef.current = res.localPt.y;

      const changed = applyTerrainBrush(current, resolution, clampScale3d(obj.scale.x), clampScale3d(obj.scale.z), res.localPt.x, res.localPt.z, st.terrainBrush, flattenTargetYRef.current, 0.04);
      if (changed) {
        modifiedRef.current = true;
        updateTerrainGeometryHeights(res.mesh.geometry, current);
        const scatterPatches = buildSyncedScatterPatches(obj, current, scatterTrackPlanRef.current, st.scatterBrush.alignNormal);
        if (scatterPatches.length > 0) st.updateMultiTransformLive(scatterPatches);
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      const res = raycastTerrain(event.clientX, event.clientY);
      if (!ringRef.current) return;
      if (res) {
        const st = useLevel3dStore.getState();
        const r = st.terrainToolTab === 'paint' ? st.terrainPaintBrush.radius : st.terrainBrush.radius;
        ringRef.current.visible = true;
        ringRef.current.position.set(res.hit.point.x, res.hit.point.y + 0.08, res.hit.point.z);
        ringRef.current.scale.set(r, 1, r);
        lastHitLocalRef.current = { lx: res.localPt.x, lz: res.localPt.z };
      } else {
        ringRef.current.visible = false;
        if (!activeModeRef.current) lastHitLocalRef.current = null;
      }
    };

    dom.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', finishStroke);
    window.addEventListener('blur', finishStroke);
    return () => {
      finishStroke();
      dom.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', finishStroke);
      window.removeEventListener('blur', finishStroke);
      if (ringRef.current) ringRef.current.visible = false;
    };
  }, [camera, commitMultiTransform, commitObjectChange, enabled, gl, isTransformingRef, lastTransformEndRef, objectMapRef, orbitRef, selectedTerrain?.id, setTerrainBrushActive]);

  useFrame((_, delta) => {
    const mode = activeModeRef.current;
    if (!enabled || !mode) return;
    const hitLocal = lastHitLocalRef.current;
    const terrainId = activeTerrainIdRef.current;
    if (!hitLocal || !terrainId) return;

    const st = useLevel3dStore.getState();
    const obj = st.objects.find((i) => i.id === terrainId);
    const node = objectMapRef.current.get(terrainId);
    if (!obj || !(node instanceof THREE.Mesh)) return;

    const dt = Math.min(0.05, delta);
    if (mode === 'paint') {
      if (paintTerrainBrushDab(terrainId, clampScale3d(obj.scale.x), clampScale3d(obj.scale.z), hitLocal.lx, hitLocal.lz, st.terrainPaintBrush, dt)) {
        modifiedRef.current = true;
      }
      return;
    }

    const working = workingHeightsRef.current;
    if (!working) return;
    const resolution = obj.terrainResolution ?? DEFAULT_TERRAIN_RESOLUTION;
    const changed = applyTerrainBrush(working, resolution, clampScale3d(obj.scale.x), clampScale3d(obj.scale.z), hitLocal.lx, hitLocal.lz, st.terrainBrush, flattenTargetYRef.current, dt);
    if (changed) {
      modifiedRef.current = true;
      updateTerrainGeometryHeights(node.geometry, working);
      const scatterPatches = buildSyncedScatterPatches(obj, working, scatterTrackPlanRef.current, st.scatterBrush.alignNormal);
      if (scatterPatches.length > 0) st.updateMultiTransformLive(scatterPatches);
      gl.shadowMap.needsUpdate = true;
    }
  });

  if (!enabled) return null;
  return <mesh ref={ringRef} geometry={ringGeo} material={ringMat} renderOrder={20} visible={false} raycast={() => null} />;
}

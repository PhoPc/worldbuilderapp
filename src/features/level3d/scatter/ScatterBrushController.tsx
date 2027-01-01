import { useEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useTranslation } from '../../../shared/i18n';
import { isItemEffectivelyHidden, isItemEffectivelyLocked } from '../store/level3dGroupHelpers';
import { buildNewScatterLayer, cloneScatterInstance } from '../store/level3dScatterHelpers';
import { useLevel3dStore } from '../store/useLevel3dStore';
import {
  collectScatterSurfaceTargets,
  eraseScatterInstancesInRadius,
  generateScatterStrokeAdditions,
  raycastScatterSurface,
} from './scatterBrushMath';
import { MAX_SCATTER_INSTANCES, type ScatterInstance3d, type SceneScatter3d } from './scatterTypes';

interface ScatterBrushControllerProps {
  objectMapRef: React.MutableRefObject<Map<string, THREE.Object3D>>;
  orbitRef: React.MutableRefObject<OrbitControlsImpl | null>;
}

const STROKE_THROTTLE_MS = 55;
const ndc = new THREE.Vector2();
const raycaster = new THREE.Raycaster();

export function ScatterBrushController({ objectMapRef, orbitRef }: ScatterBrushControllerProps) {
  const { camera, gl } = useThree();
  const { t } = useTranslation();

  const cameraMode = useLevel3dStore((s) => s.cameraMode);
  const activeTool = useLevel3dStore((s) => s.activeTool);
  const brushMode = useLevel3dStore((s) => s.scatterBrush.mode);
  const setTerrainBrushActive = useLevel3dStore((s) => s.setTerrainBrushActive);
  const enabled = cameraMode !== 'walk' && activeTool === 'scatter';

  const ringRef = useRef<THREE.Mesh | null>(null);
  const isPaintingRef = useRef(false);
  const lastDabTimeRef = useRef(0);
  const strokeLayerIdRef = useRef<string | null>(null);
  const strokeCreatedNewRef = useRef(false);
  const strokeBeforeRef = useRef<ScatterInstance3d[] | null>(null);
  const strokeWorkingRef = useRef<ScatterInstance3d[] | null>(null);
  const strokeEraseBeforeRef = useRef<Map<string, ScatterInstance3d[]> | null>(null);
  const labelRef = useRef('');

  const brush = useLevel3dStore((s) => s.scatterBrush);
  labelRef.current =
    brush.sourceType === 'custom'
      ? useLevel3dStore.getState().customAssets.find((a) => a.id === brush.customAssetId)?.name ?? t('scatter.layerDefault')
      : brush.presetKind === 'pine'
        ? t('scatter.presetPine')
        : brush.presetKind === 'tree'
          ? t('scatter.presetTree')
          : brush.presetKind === 'rock'
            ? t('scatter.presetRock')
            : brush.presetKind === 'bush'
              ? t('scatter.presetBush')
              : t('scatter.presetGrass');

  const ringGeo = useMemo(() => {
    const g = new THREE.RingGeometry(0.92, 1.0, 48);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  const ringMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: '#f59e0b', side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthTest: false }),
    [],
  );

  useEffect(() => { ringMat.color.set(brushMode === 'erase' ? '#ef4444' : '#f59e0b'); }, [brushMode, ringMat]);
  useEffect(() => () => ringGeo.dispose(), [ringGeo]);
  useEffect(() => () => ringMat.dispose(), [ringMat]);

  useEffect(() => {
    if (!enabled) {
      if (ringRef.current) ringRef.current.visible = false;
      setTerrainBrushActive(false);
      return;
    }
    const dom = gl.domElement;

    const getHit = (clientX: number, clientY: number) => {
      const rect = dom.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const st = useLevel3dStore.getState();
      const targets = collectScatterSurfaceTargets(objectMapRef.current, st.objects);
      const hit = raycastScatterSurface(raycaster.ray.origin, raycaster.ray.direction, targets);
      return hit ? { hit, targets } : null;
    };

    const resolvePaintLayer = (): { layer: SceneScatter3d | null; created: boolean } => {
      const st = useLevel3dStore.getState();
      const b = st.scatterBrush;
      const matchesSource = (layer: SceneScatter3d) =>
        layer.sourceType === b.sourceType &&
        (b.sourceType === 'preset' ? layer.presetKind === b.presetKind : layer.customAssetId === b.customAssetId);

      const selected = st.scatters.find((l) => l.id === st.selectedScatterId);
      if (selected) {
        if (isItemEffectivelyLocked(selected, st.groups)) return { layer: null, created: false };
        if (!isItemEffectivelyHidden(selected, st.groups) && matchesSource(selected)) {
          return { layer: selected, created: false };
        }
      }
      const existing = st.scatters.find(
        (l) => !isItemEffectivelyHidden(l, st.groups) && !isItemEffectivelyLocked(l, st.groups) && matchesSource(l),
      );
      if (existing) return { layer: existing, created: false };

      const newLayer = buildNewScatterLayer(st.scatters, b, labelRef.current);
      st.addScatterLayerTemp(newLayer);
      return { layer: newLayer, created: true };
    };

    const applyDab = (clientX: number, clientY: number) => {
      const res = getHit(clientX, clientY);
      if (!res) return;
      const st = useLevel3dStore.getState();
      const b = st.scatterBrush;

      if (b.mode === 'erase') {
        const map = strokeEraseBeforeRef.current;
        if (!map) return;
        const selected = st.scatters.find((l) => l.id === st.selectedScatterId);
        const candidates = selected
          ? (isItemEffectivelyLocked(selected, st.groups) || isItemEffectivelyHidden(selected, st.groups) ? [] : [selected])
          : st.scatters.filter((l) => !isItemEffectivelyLocked(l, st.groups) && !isItemEffectivelyHidden(l, st.groups));
        for (const layer of candidates) {
          const next = eraseScatterInstancesInRadius(layer.instances, res.hit.point, b.radius);
          if (next.length !== layer.instances.length) {
            if (!map.has(layer.id)) map.set(layer.id, layer.instances.map(cloneScatterInstance));
            st.updateScatterLive(layer.id, { instances: next });
          }
        }
        return;
      }

      const layerId = strokeLayerIdRef.current;
      const working = strokeWorkingRef.current;
      if (!layerId || !working) return;
      const added = generateScatterStrokeAdditions(res.hit.point, b, working, res.targets, MAX_SCATTER_INSTANCES);
      if (added.length > 0) {
        const next = [...working, ...added];
        strokeWorkingRef.current = next;
        st.updateScatterLive(layerId, { instances: next });
      }
    };

    const finishStroke = () => {
      if (!isPaintingRef.current) return;
      isPaintingRef.current = false;
      if (orbitRef.current) orbitRef.current.enabled = true;
      setTerrainBrushActive(false);

      const st = useLevel3dStore.getState();
      if (strokeEraseBeforeRef.current) {
        const map = strokeEraseBeforeRef.current;
        strokeEraseBeforeRef.current = null;
        if (map.size > 0) st.commitScatterEraseBatch(map);
        return;
      }

      const layerId = strokeLayerIdRef.current;
      const before = strokeBeforeRef.current;
      const after = strokeWorkingRef.current;
      const created = strokeCreatedNewRef.current;
      strokeLayerIdRef.current = null;
      strokeBeforeRef.current = null;
      strokeWorkingRef.current = null;
      strokeCreatedNewRef.current = false;
      if (!layerId || !after) return;

      if (created) {
        const finalLayer = st.scatters.find((l) => l.id === layerId);
        if (finalLayer && finalLayer.instances.length > 0) st.commitNewScatterLayer(finalLayer);
        else st.discardTempScatterLayer(layerId);
      } else if (before && after.length !== before.length) {
        st.commitScatterChange(layerId, { instances: before }, { instances: after });
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 || e.altKey) return;
      const st = useLevel3dStore.getState();
      if (!getHit(e.clientX, e.clientY)) return;
      if (st.scatterBrush.mode === 'paint') {
        const { layer, created } = resolvePaintLayer();
        if (!layer) return;
        strokeLayerIdRef.current = layer.id;
        strokeCreatedNewRef.current = created;
        strokeBeforeRef.current = layer.instances.map(cloneScatterInstance);
        strokeWorkingRef.current = layer.instances.map(cloneScatterInstance);
      } else {
        strokeEraseBeforeRef.current = new Map();
      }
      e.stopPropagation();
      isPaintingRef.current = true;
      lastDabTimeRef.current = performance.now();
      if (orbitRef.current) orbitRef.current.enabled = false;
      setTerrainBrushActive(true);
      applyDab(e.clientX, e.clientY);
    };

    const onPointerMove = (e: PointerEvent) => {
      const res = getHit(e.clientX, e.clientY);
      if (ringRef.current) {
        if (res) {
          const r = useLevel3dStore.getState().scatterBrush.radius;
          ringRef.current.visible = true;
          ringRef.current.position.set(res.hit.point.x, res.hit.point.y + 0.09, res.hit.point.z);
          ringRef.current.scale.set(r, 1, r);
        } else {
          ringRef.current.visible = false;
        }
      }
      if (isPaintingRef.current && performance.now() - lastDabTimeRef.current >= STROKE_THROTTLE_MS) {
        lastDabTimeRef.current = performance.now();
        applyDab(e.clientX, e.clientY);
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
  }, [camera, enabled, gl, objectMapRef, orbitRef, setTerrainBrushActive]);

  if (!enabled) return null;
  return <mesh ref={ringRef} geometry={ringGeo} material={ringMat} renderOrder={22} visible={false} userData={{ isBrushRing: true, noCollision: true }} raycast={() => null} />;
}

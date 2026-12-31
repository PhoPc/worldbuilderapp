import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import type * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useTranslation } from '../../../shared/i18n';
import { useAppStore } from '../../../shared/store/useAppStore';
import {
  filterVisibleLights,
  filterVisibleObjects,
  filterVisibleTexts,
  findSceneItemById,
  isGroupLocked,
  isItemEffectivelyLocked,
} from '../store/level3dGroupHelpers';
import { useLevel3dStore } from '../store/useLevel3dStore';
import { CamRotationGizmo, type CamRotationGizmoHandle } from './CamRotationGizmo';
import { FreeCameraController } from './FreeCameraController';
import { SceneLightNode } from './SceneLightNode';
import { SceneObjectMesh } from './SceneObjectMesh';
import { SceneRig, type GroundRaycastHandle, type ScenePalette } from './SceneRig';
import { SceneTextNode } from './SceneTextNode';
import { TerrainSculptController } from './TerrainSculptController';
import { TransformGizmoController } from './TransformGizmoController';
import { canAcceptViewportDrop, handleViewportDrop, LEVEL3D_DND_MIME, LEVEL3D_PREFAB_MIME } from './viewportDropHelper';
import { ViewportStatusBar } from './ViewportStatusBar';
import { WalkHudOverlay } from './WalkHudOverlay';
import { WalkModeController } from './WalkModeController';

export { LEVEL3D_DND_MIME, LEVEL3D_PREFAB_MIME };

function readScenePalette(): ScenePalette {
  const styles = getComputedStyle(document.documentElement);
  return {
    canvasBg: styles.getPropertyValue('--wb-bg-canvas').trim() || '#0d0e10',
    gridCell: styles.getPropertyValue('--wb-border-subtle').trim() || '#2b2e35',
    gridSection: styles.getPropertyValue('--wb-border-strong').trim() || '#3c4049',
    accent: styles.getPropertyValue('--wb-accent').trim() || '#dfa224',
  };
}

export function Level3dViewport() {
  const { t } = useTranslation();
  const theme = useAppStore((state) => state.preferences.theme);
  const showToast = useAppStore((state) => state.showToast);

  const objects = useLevel3dStore((state) => state.objects);
  const lights = useLevel3dStore((state) => state.lights);
  const texts = useLevel3dStore((state) => state.texts);
  const groups = useLevel3dStore((state) => state.groups);
  const selectedIds = useLevel3dStore((state) => state.selectedIds);
  const selectedId = useLevel3dStore((state) => state.selectedId);
  const cameraMode = useLevel3dStore((state) => state.cameraMode);
  const snapEnabled = useLevel3dStore((state) => state.snapEnabled);
  const stepScale = useLevel3dStore((state) => state.stepScale);
  const toggleSelectItem = useLevel3dStore((state) => state.toggleSelectItem);
  const selectGroup = useLevel3dStore((state) => state.selectGroup);
  const clearSelection = useLevel3dStore((state) => state.clearSelection);
  const addPrimitive = useLevel3dStore((state) => state.addPrimitive);
  const addLight = useLevel3dStore((state) => state.addLight);
  const addTextLabel = useLevel3dStore((state) => state.addTextLabel);
  const addCustomObjectInstance = useLevel3dStore((state) => state.addCustomObjectInstance);
  const spawnPrefab = useLevel3dStore((state) => state.spawnPrefab);
  const requestCameraPreset = useLevel3dStore((state) => state.requestCameraPreset);
  const enterWalkMode = useLevel3dStore((state) => state.enterWalkMode);
  const exitWalkMode = useLevel3dStore((state) => state.exitWalkMode);

  const [palette, setPalette] = useState<ScenePalette>(readScenePalette);
  const [sceneRefRevision, setSceneRefRevision] = useState(0);
  const [isDraggingPegman, setIsDraggingPegman] = useState(false);
  const [pegmanHoverPoint, setPegmanHoverPoint] = useState<THREE.Vector3 | null>(null);
  const [webglLost, setWebglLost] = useState(false);

  const objectMapRef = useRef<Map<string, THREE.Object3D>>(new Map());
  const orbitRef = useRef<OrbitControlsImpl | null>(null);
  const raycastRef = useRef<GroundRaycastHandle | null>(null);
  const gizmoRef = useRef<CamRotationGizmoHandle | null>(null);
  const isTransformingRef = useRef(false);
  const lastTransformEndRef = useRef(0);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const wasOrbitDragRef = useRef(false);
  const pegmanDragMovedRef = useRef(false);
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => { setPalette(readScenePalette()); }, [theme]);

  const visibleObjects = useMemo(() => filterVisibleObjects(objects, groups), [objects, groups]);
  const visibleLights = useMemo(() => filterVisibleLights(lights, groups), [lights, groups]);
  const visibleTexts = useMemo(() => filterVisibleTexts(texts, groups), [texts, groups]);
  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const registerSceneNode = useCallback((id: string, node: THREE.Object3D | null) => {
    const map = objectMapRef.current;
    const prev = map.get(id) ?? null;
    if (prev === node) return;
    if (node) map.set(id, node);
    else map.delete(id);
    setSceneRefRevision((v) => v + 1);
  }, []);

  const handleContextLost = useCallback((e: Event) => { e.preventDefault(); setWebglLost(true); }, []);
  const handleContextRestored = useCallback(() => { setWebglLost(false); }, []);

  useEffect(() => {
    return () => {
      const canvas = glCanvasRef.current;
      if (!canvas) return;
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
    };
  }, [handleContextLost, handleContextRestored]);

  const handleCameraBasisChange = useCallback((quat: THREE.Quaternion) => {
    gizmoRef.current?.updateQuaternion(quat);
  }, []);

  const canSelectFromClick = useCallback(() => {
    if (cameraMode === 'walk') return false;
    if (isTransformingRef.current) return false;
    if (wasOrbitDragRef.current) return false;
    if (performance.now() - lastTransformEndRef.current < 180) return false;
    return true;
  }, [cameraMode]);

  const handleViewportSelect = useCallback((id: string, shiftKey: boolean) => {
    if (!canSelectFromClick()) return;
    const st = useLevel3dStore.getState();
    const found = findSceneItemById(id, st.objects, st.lights, st.texts);
    if (!found || isItemEffectivelyLocked(found.item, st.groups)) return;
    const gid = found.item.groupId ?? null;
    if (gid && !isGroupLocked(gid, st.groups) && !shiftKey) {
      selectGroup(gid, false);
      return;
    }
    toggleSelectItem(id, shiftKey);
  }, [canSelectFromClick, selectGroup, toggleSelectItem]);

  const handlePointerMissed = useCallback(() => {
    if (!canSelectFromClick()) return;
    clearSelection();
  }, [canSelectFromClick, clearSelection]);

  useEffect(() => {
    if (!isDraggingPegman) return;
    const onMove = (event: PointerEvent) => {
      pegmanDragMovedRef.current = true;
      setPegmanHoverPoint(raycastRef.current?.raycastSurface(event.clientX, event.clientY) ?? null);
    };
    const onUp = (event: PointerEvent) => {
      setIsDraggingPegman(false);
      const hit = raycastRef.current?.raycastSurface(event.clientX, event.clientY);
      setPegmanHoverPoint(null);
      if (pegmanDragMovedRef.current && hit) enterWalkMode({ x: hit.x, y: Math.max(0, hit.y), z: hit.z });
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); };
  }, [enterWalkMode, isDraggingPegman]);

  const isWalk = cameraMode === 'walk';
  const activeName = useMemo(() => {
    if (!selectedId) return null;
    return findSceneItemById(selectedId, objects, lights, texts)?.item.name ?? null;
  }, [lights, objects, selectedId, texts]);

  return (
    <main
      className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden bg-canvas"
      onDragOver={(event) => {
        if (canAcceptViewportDrop(event.dataTransfer)) {
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
        }
      }}
      onDrop={(event) =>
        handleViewportDrop(event, {
          snapEnabled, stepScale, raycastRef,
          addPrimitive, addLight, addTextLabel, addCustomObjectInstance, spawnPrefab,
          onMissingPrefabAssets: (names) => showToast(t('prefabs.missingAssetsWarning', { names: names.join(', ') })),
        })
      }
      onPointerDown={(event) => {
        pointerDownPosRef.current = { x: event.clientX, y: event.clientY };
        wasOrbitDragRef.current = false;
      }}
      onPointerUp={(event) => {
        const start = pointerDownPosRef.current; pointerDownPosRef.current = null;
        if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 5) wasOrbitDragRef.current = true;
      }}
    >
      <Canvas
        shadows="soft"
        dpr={[1, 1.5]}
        gl={{ antialias: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' }}
        onPointerMissed={handlePointerMissed}
        onCreated={({ gl }) => {
          const canvas = gl.domElement;
          glCanvasRef.current = canvas;
          canvas.addEventListener('webglcontextlost', handleContextLost);
          canvas.addEventListener('webglcontextrestored', handleContextRestored);
        }}
        className="h-full w-full"
      >
        <SceneRig palette={palette} orbitRef={orbitRef} raycastRef={raycastRef} objectMapRef={objectMapRef} pegmanHoverPoint={pegmanHoverPoint} onCameraBasisChange={handleCameraBasisChange} />
        <FreeCameraController enabled={cameraMode === 'free'} onCameraBasisChange={handleCameraBasisChange} />
        <WalkModeController enabled={isWalk} objectMapRef={objectMapRef} />

        {visibleObjects.map((obj) => (
          <SceneObjectMesh key={obj.id} object={obj} isSelected={!isWalk && selectedIdSet.has(obj.id)} accentColor={palette.accent} registerSceneNode={registerSceneNode} onSelect={handleViewportSelect} />
        ))}
        {visibleLights.map((light) => (
          <SceneLightNode key={light.id} light={light} isSelected={!isWalk && selectedIdSet.has(light.id)} hideHelpers={isWalk} accentColor={palette.accent} registerSceneNode={registerSceneNode} onSelect={handleViewportSelect} />
        ))}
        {visibleTexts.map((item) => (
          <SceneTextNode key={item.id} item={item} isSelected={!isWalk && selectedIdSet.has(item.id)} isWalkMode={isWalk} accentColor={palette.accent} registerSceneNode={registerSceneNode} onSelect={handleViewportSelect} />
        ))}
        <TerrainSculptController objectMapRef={objectMapRef} orbitRef={orbitRef} isTransformingRef={isTransformingRef} lastTransformEndRef={lastTransformEndRef} />
        <TransformGizmoController objectMapRef={objectMapRef} sceneRefRevision={sceneRefRevision} orbitRef={orbitRef} isTransformingRef={isTransformingRef} lastTransformEndRef={lastTransformEndRef} />
      </Canvas>

      <WalkHudOverlay
        cameraMode={cameraMode}
        isDraggingPegman={isDraggingPegman}
        onStartPegmanDrag={(event) => { event.preventDefault(); pegmanDragMovedRef.current = false; setIsDraggingPegman(true); }}
        onClickWalk={() => {
          if (pegmanDragMovedRef.current) return;
          const target = raycastRef.current?.getOrbitTarget();
          enterWalkMode(target ? { x: target.x, y: 0, z: target.z + 3 } : { x: 0, y: 0, z: 4 });
        }}
        onExitWalk={exitWalkMode}
      />

      {!isWalk && <CamRotationGizmo ref={gizmoRef} onSelectPreset={requestCameraPreset} />}

      <ViewportStatusBar
        webglLost={webglLost}
        objectCount={objects.length}
        cameraMode={cameraMode}
        snapEnabled={snapEnabled}
        stepScale={stepScale}
        selectedCount={selectedIds.length}
        activeName={activeName}
      />
    </main>
  );
}

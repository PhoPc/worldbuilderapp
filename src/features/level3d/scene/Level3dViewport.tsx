import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import type * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useTranslation } from '../../../shared/i18n';
import { useAppStore } from '../../../shared/store/useAppStore';
import { MarkerPointGizmo } from '../markers/MarkerPointGizmo';
import { MarkerToolController } from '../markers/MarkerToolController';
import { RulerHudOverlay } from '../markers/RulerHudOverlay';
import { RulerToolController } from '../markers/RulerToolController';
import { SceneMarkerNode } from '../markers/SceneMarkerNode';
import { isCsgCutout } from '../primitives/csgEngine';
import { ScatterBrushController } from '../scatter/ScatterBrushController';
import { SceneScatterNode } from '../scatter/SceneScatterNode';
import { SceneSplineNode } from '../splines/SceneSplineNode';
import { SplinePointGizmo } from '../splines/SplinePointGizmo';
import { SplineToolController } from '../splines/SplineToolController';
import {
  filterVisibleLights, filterVisibleMarkers, filterVisibleObjects, filterVisibleScatters, filterVisibleSplines, filterVisibleTexts,
  findSceneItemById, isGroupLocked, isItemEffectivelyLocked,
} from '../store/level3dGroupHelpers';
import { useLevel3dStore } from '../store/useLevel3dStore';
import { CamRotationGizmo, type CamRotationGizmoHandle } from './CamRotationGizmo';
import { FreeCameraController } from './FreeCameraController';
import { SceneAtmosphere } from './SceneAtmosphere';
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

  const objects = useLevel3dStore((s) => s.objects);
  const lights = useLevel3dStore((s) => s.lights);
  const texts = useLevel3dStore((s) => s.texts);
  const splines = useLevel3dStore((s) => s.splines);
  const scatters = useLevel3dStore((s) => s.scatters);
  const markers = useLevel3dStore((s) => s.markers);
  const groups = useLevel3dStore((s) => s.groups);
  const selectedIds = useLevel3dStore((s) => s.selectedIds);
  const selectedId = useLevel3dStore((s) => s.selectedId);
  const selectedSplinePointIndex = useLevel3dStore((s) => s.selectedSplinePointIndex);
  const selectedMarkerPointIndex = useLevel3dStore((s) => s.selectedMarkerPointIndex);
  const patrolPreviewMarkerId = useLevel3dStore((s) => s.patrolPreviewMarkerId);
  const activeTool = useLevel3dStore((s) => s.activeTool);
  const setActiveTool = useLevel3dStore((s) => s.setActiveTool);
  const splineDrawMode = useLevel3dStore((s) => s.splineDrawMode);
  const splineDraftPoints = useLevel3dStore((s) => s.splineDraftPoints);
  const markerDrawMode = useLevel3dStore((s) => s.markerDrawMode);
  const markerDraftPoints = useLevel3dStore((s) => s.markerDraftPoints);
  const scatterBrushMode = useLevel3dStore((s) => s.scatterBrush.mode);
  const scatterBrushRadius = useLevel3dStore((s) => s.scatterBrush.radius);
  const isDraggingTransform = useLevel3dStore((s) => s.isDraggingTransform);
  const cameraMode = useLevel3dStore((s) => s.cameraMode);
  const walkShowMarkers = useLevel3dStore((s) => s.walkShowMarkers);
  const snapEnabled = useLevel3dStore((s) => s.snapEnabled);
  const stepScale = useLevel3dStore((s) => s.stepScale);
  const toggleSelectItem = useLevel3dStore((s) => s.toggleSelectItem);
  const selectGroup = useLevel3dStore((s) => s.selectGroup);
  const selectSplinePoint = useLevel3dStore((s) => s.selectSplinePoint);
  const selectMarkerPoint = useLevel3dStore((s) => s.selectMarkerPoint);
  const clearSelection = useLevel3dStore((s) => s.clearSelection);
  const addPrimitive = useLevel3dStore((s) => s.addPrimitive);
  const addCutout = useLevel3dStore((s) => s.addCutout);
  const addLight = useLevel3dStore((s) => s.addLight);
  const addTextLabel = useLevel3dStore((s) => s.addTextLabel);
  const addSpawnMarker = useLevel3dStore((s) => s.addSpawnMarker);
  const addTriggerMarker = useLevel3dStore((s) => s.addTriggerMarker);
  const addCustomObjectInstance = useLevel3dStore((s) => s.addCustomObjectInstance);
  const spawnPrefab = useLevel3dStore((s) => s.spawnPrefab);
  const finishSplineDraft = useLevel3dStore((s) => s.finishSplineDraft);
  const cancelSplineDraft = useLevel3dStore((s) => s.cancelSplineDraft);
  const finishMarkerDraft = useLevel3dStore((s) => s.finishMarkerDraft);
  const cancelMarkerDraft = useLevel3dStore((s) => s.cancelMarkerDraft);
  const requestCameraPreset = useLevel3dStore((s) => s.requestCameraPreset);
  const enterWalkMode = useLevel3dStore((s) => s.enterWalkMode);
  const exitWalkMode = useLevel3dStore((s) => s.exitWalkMode);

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
  const visibleSplines = useMemo(() => filterVisibleSplines(splines, groups), [splines, groups]);
  const visibleScatters = useMemo(() => filterVisibleScatters(scatters, groups), [scatters, groups]);
  const visibleMarkers = useMemo(() => filterVisibleMarkers(markers, groups), [markers, groups]);
  const visibleCutouts = useMemo(() => visibleObjects.filter(isCsgCutout), [visibleObjects]);
  const visibleTerrains = useMemo(() => visibleObjects.filter((o) => o.kind === 'terrain'), [visibleObjects]);
  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const registerSceneNode = useCallback((id: string, node: THREE.Object3D | null) => {
    const map = objectMapRef.current;
    if ((map.get(id) ?? null) === node) return;
    if (node) map.set(id, node); else map.delete(id);
    setSceneRefRevision((v) => v + 1);
  }, []);

  const handleContextLost = useCallback((e: Event) => { e.preventDefault(); setWebglLost(true); }, []);
  const handleContextRestored = useCallback(() => { setWebglLost(false); }, []);

  useEffect(() => () => {
    const c = glCanvasRef.current;
    if (!c) return;
    c.removeEventListener('webglcontextlost', handleContextLost);
    c.removeEventListener('webglcontextrestored', handleContextRestored);
  }, [handleContextLost, handleContextRestored]);

  const handleCameraBasisChange = useCallback((quat: THREE.Quaternion) => { gizmoRef.current?.updateQuaternion(quat); }, []);

  const canSelectFromClick = useCallback(() => {
    if (cameraMode === 'walk' || activeTool === 'spline' || activeTool === 'scatter' || activeTool === 'marker' || activeTool === 'ruler') return false;
    if (isTransformingRef.current || wasOrbitDragRef.current) return false;
    return performance.now() - lastTransformEndRef.current >= 180;
  }, [activeTool, cameraMode]);

  const handleViewportSelect = useCallback((id: string, shiftKey: boolean) => {
    if (!canSelectFromClick()) return;
    const st = useLevel3dStore.getState();
    const found = findSceneItemById(id, st.objects, st.lights, st.texts, st.splines, st.scatters, st.markers);
    if (!found || isItemEffectivelyLocked(found.item, st.groups)) return;
    const gid = found.item.groupId ?? null;
    if (gid && !isGroupLocked(gid, st.groups) && !shiftKey) { selectGroup(gid, false); return; }
    toggleSelectItem(id, shiftKey);
  }, [canSelectFromClick, selectGroup, toggleSelectItem]);

  const handleSelectSplinePoint = useCallback((splineId: string, pointIdx: number) => { if (canSelectFromClick()) selectSplinePoint(splineId, pointIdx); }, [canSelectFromClick, selectSplinePoint]);
  const handleSelectMarkerPoint = useCallback((markerId: string, pointIdx: number) => { if (canSelectFromClick()) selectMarkerPoint(markerId, pointIdx); }, [canSelectFromClick, selectMarkerPoint]);
  const handlePointerMissed = useCallback(() => { if (canSelectFromClick()) clearSelection(); }, [canSelectFromClick, clearSelection]);

  useEffect(() => {
    if (!isDraggingPegman) return;
    const onMove = (e: PointerEvent) => { pegmanDragMovedRef.current = true; setPegmanHoverPoint(raycastRef.current?.raycastSurface(e.clientX, e.clientY) ?? null); };
    const onUp = (e: PointerEvent) => {
      setIsDraggingPegman(false);
      const hit = raycastRef.current?.raycastSurface(e.clientX, e.clientY);
      setPegmanHoverPoint(null);
      if (pegmanDragMovedRef.current && hit) enterWalkMode({ x: hit.x, y: Math.max(0, hit.y), z: hit.z });
    };
    window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp);
    return () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); };
  }, [enterWalkMode, isDraggingPegman]);

  const isWalk = cameraMode === 'walk';
  const disableMarkerRaycast = isWalk || activeTool === 'marker' || activeTool === 'ruler' || activeTool === 'scatter';
  const activeName = useMemo(() => (selectedId ? findSceneItemById(selectedId, objects, lights, texts, splines, scatters, markers)?.item.name ?? null : null), [lights, markers, objects, scatters, selectedId, splines, texts]);
  const splineModeLabel = splineDrawMode === 'road' ? t('spline.modeRoad') : splineDrawMode === 'wall' ? t('spline.modeWall') : t('spline.modeFence');
  const markerModeLabel = markerDrawMode === 'cover' ? t('markers.coverLine') : t('markers.patrolPath');

  return (
    <main
      className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden bg-canvas"
      onDragOver={(e) => { if (canAcceptViewportDrop(e.dataTransfer)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } }}
      onDrop={(e) => handleViewportDrop(e, {
        snapEnabled, stepScale, raycastRef, addPrimitive, addCutout, addLight, addTextLabel, addSpawnMarker, addTriggerMarker, addCustomObjectInstance, spawnPrefab,
        onMissingPrefabAssets: (names) => showToast(t('prefabs.missingAssetsWarning', { names: names.join(', ') })),
      })}
      onPointerDown={(e) => { pointerDownPosRef.current = { x: e.clientX, y: e.clientY }; wasOrbitDragRef.current = false; }}
      onPointerUp={(e) => { const s = pointerDownPosRef.current; pointerDownPosRef.current = null; if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 5) wasOrbitDragRef.current = true; }}
    >
      <Canvas
        shadows="soft" dpr={[1, 1.5]} gl={{ antialias: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' }}
        onPointerMissed={handlePointerMissed}
        onCreated={({ gl }) => {
          glCanvasRef.current = gl.domElement;
          gl.domElement.addEventListener('webglcontextlost', handleContextLost);
          gl.domElement.addEventListener('webglcontextrestored', handleContextRestored);
        }}
        className="h-full w-full"
      >
        <SceneRig palette={palette} orbitRef={orbitRef} raycastRef={raycastRef} objectMapRef={objectMapRef} pegmanHoverPoint={pegmanHoverPoint} onCameraBasisChange={handleCameraBasisChange} />
        <SceneAtmosphere />
        <FreeCameraController enabled={cameraMode === 'free'} onCameraBasisChange={handleCameraBasisChange} />
        <WalkModeController enabled={isWalk} objectMapRef={objectMapRef} />

        {visibleObjects.map((obj) => (
          <SceneObjectMesh key={obj.id} object={obj} isSelected={!isWalk && selectedIdSet.has(obj.id)} isWalkMode={isWalk} isDraggingTransform={isDraggingTransform} visibleCutouts={visibleCutouts} accentColor={palette.accent} registerSceneNode={registerSceneNode} onSelect={handleViewportSelect} />
        ))}
        {visibleSplines.map((sp) => (
          <SceneSplineNode key={sp.id} spline={sp} terrains={visibleTerrains} visibleCutouts={visibleCutouts} isDraggingTransform={isDraggingTransform} isSelected={!isWalk && selectedIdSet.has(sp.id)} isLocked={isItemEffectivelyLocked(sp, groups)} isWalkMode={isWalk} selectedPointIndex={selectedIds.length === 1 && selectedId === sp.id ? selectedSplinePointIndex : null} accentColor={palette.accent} registerSceneNode={registerSceneNode} onSelect={handleViewportSelect} onSelectPoint={handleSelectSplinePoint} />
        ))}
        {visibleScatters.map((sc) => (<SceneScatterNode key={sc.id} scatter={sc} />))}
        {visibleLights.map((light) => (
          <SceneLightNode key={light.id} light={light} isSelected={!isWalk && selectedIdSet.has(light.id)} hideHelpers={isWalk} accentColor={palette.accent} registerSceneNode={registerSceneNode} onSelect={handleViewportSelect} />
        ))}
        {visibleTexts.map((item) => (
          <SceneTextNode key={item.id} item={item} isSelected={!isWalk && selectedIdSet.has(item.id)} isWalkMode={isWalk} accentColor={palette.accent} registerSceneNode={registerSceneNode} onSelect={handleViewportSelect} />
        ))}
        {visibleMarkers.map((mk) => (
          <SceneMarkerNode key={mk.id} marker={mk} isSelected={!isWalk && selectedIdSet.has(mk.id)} isLocked={isItemEffectivelyLocked(mk, groups)} isWalkMode={isWalk && !walkShowMarkers} isPreviewing={patrolPreviewMarkerId === mk.id} disableRaycast={disableMarkerRaycast} selectedPointIndex={selectedIds.length === 1 && selectedId === mk.id ? selectedMarkerPointIndex : null} accentColor={palette.accent} registerSceneNode={registerSceneNode} onSelect={handleViewportSelect} onSelectPoint={handleSelectMarkerPoint} />
        ))}
        <SplineToolController raycastRef={raycastRef} />
        <MarkerToolController raycastRef={raycastRef} />
        <RulerToolController raycastRef={raycastRef} />
        <ScatterBrushController objectMapRef={objectMapRef} orbitRef={orbitRef} />
        <SplinePointGizmo objectMapRef={objectMapRef} sceneRefRevision={sceneRefRevision} orbitRef={orbitRef} isTransformingRef={isTransformingRef} lastTransformEndRef={lastTransformEndRef} />
        <MarkerPointGizmo objectMapRef={objectMapRef} sceneRefRevision={sceneRefRevision} orbitRef={orbitRef} isTransformingRef={isTransformingRef} lastTransformEndRef={lastTransformEndRef} />
        <TerrainSculptController objectMapRef={objectMapRef} orbitRef={orbitRef} isTransformingRef={isTransformingRef} lastTransformEndRef={lastTransformEndRef} />
        <TransformGizmoController objectMapRef={objectMapRef} sceneRefRevision={sceneRefRevision} orbitRef={orbitRef} isTransformingRef={isTransformingRef} lastTransformEndRef={lastTransformEndRef} />
      </Canvas>

      <WalkHudOverlay
        cameraMode={cameraMode} isDraggingPegman={isDraggingPegman}
        onStartPegmanDrag={(e) => { e.preventDefault(); pegmanDragMovedRef.current = false; setIsDraggingPegman(true); }}
        onClickWalk={() => { if (pegmanDragMovedRef.current) return; const tgt = raycastRef.current?.getOrbitTarget(); enterWalkMode(tgt ? { x: tgt.x, y: 0, z: tgt.z + 3 } : { x: 0, y: 0, z: 4 }); }}
        onExitWalk={exitWalkMode}
      />
      {!isWalk && <CamRotationGizmo ref={gizmoRef} onSelectPreset={requestCameraPreset} />}
      <RulerHudOverlay />
      <ViewportStatusBar
        webglLost={webglLost} objectCount={objects.length + splines.length + scatters.length} cameraMode={cameraMode}
        activeTool={activeTool} splineDrawMode={splineDrawMode} splineDraftCount={splineDraftPoints.length}
        markerDrawMode={markerDrawMode} markerDraftCount={markerDraftPoints.length}
        scatterBrushMode={scatterBrushMode} scatterBrushRadius={scatterBrushRadius}
        snapEnabled={snapEnabled} stepScale={stepScale} selectedCount={selectedIds.length} activeName={activeName}
        onFinishSpline={() => finishSplineDraft(splineModeLabel)} onCancelSpline={cancelSplineDraft}
        onFinishMarker={() => finishMarkerDraft(markerModeLabel)} onCancelMarker={cancelMarkerDraft}
        onExitScatter={() => setActiveTool('select')}
      />
    </main>
  );
}

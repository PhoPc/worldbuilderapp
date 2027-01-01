import { create } from 'zustand';
import { disposeAllCustomAssets, getCustomAssetMeta } from '../customAssets/customAssetRegistry';
import { applyMarkerPatch, buildNewCoverMarker, buildNewPatrolMarker, buildNewSpawnMarker, buildNewTriggerMarker, cloneSceneMarker3d, normalizeMarkerPatch } from '../markers/markerStoreHelpers';
import { instantiatePrefabItems } from '../prefabs/prefabStorage';
import { DEFAULT_OBJECT_MORPH } from '../primitives/meshMorphEngine';
import { MIN_UV_TILE_SCALE } from '../primitives/primitiveGeometry';
import { createFlatTerrainHeights, DEFAULT_TERRAIN_BRUSH, DEFAULT_TERRAIN_RESOLUTION } from '../primitives/terrainMorphEngine';
import { clearTerrainPaint, DEFAULT_TERRAIN_PAINT_BRUSH, disposeAllTerrainPaints } from '../primitives/terrainPaintEngine';
import { buildSyncedScatterPatches, captureTerrainScatterTrackPlan } from '../scatter/scatterTerrainSync';
import { DEFAULT_SCATTER_BRUSH } from '../scatter/scatterTypes';
import { DEFAULT_ENVIRONMENT_LIGHTING } from '../scene/environmentMath';
import { disposeAllCustom3dFonts, getBuiltIn3dFonts } from '../scene/text3dFontRegistry';
import { disposeAllCustom3dTextures, disposeCustom3dTexture, getBuiltIn3dTextures } from '../textures/texture3dRegistry';
import type { EditorCameraMode, SceneObject3d } from '../types';
import {
  applyBatchItemPatches, buildCreateGroupAction, buildDeleteSelectedAction, buildDuplicateSelectedAction,
  buildRenameGroupAction, buildRenameItemAction, buildSetSelectionFieldAction, buildToggleGroupFieldAction,
  buildToggleItemFieldAction, buildUngroupAction, type BatchActionResult,
} from './level3dBatchActions';
import { cloneLevel3dGroups, computeSelectionBounds, getGroupMemberIds, syncPrimarySelection } from './level3dGroupHelpers';
import { clearLevel3dHistory, getLevel3dHistoryFlags, popLevel3dRedo, popLevel3dUndo, pushLevel3dCommand, type BatchItemPatch } from './level3dHistory';
import { cloneScatterInstance, cloneSceneScatter3d, normalizeScatterPatch } from './level3dScatterHelpers';
import { buildNewCustomInstance, buildNewCutoutObject, buildNewLight, buildNewPrimitiveObject, buildNewTextLabel, makeLevel3dId } from './level3dSpawnHelpers';
import { buildNewSpline, cloneSceneSpline3d, normalizeSplinePatch } from './level3dSplineHelpers';
import {
  applyLevel3dCommand, cloneSceneLight3d, cloneSceneObject3d, cloneVec3,
  normalizeLightPatch, normalizeObjectPatch, patchHasChanges, round3d, safeNumber3d,
} from './level3dStoreHelpers';
import type { HydrateLevel3dSnapshot, Level3dState } from './level3dStoreTypes';
import { cloneSceneText3d, normalizeTextPatch } from './level3dTextHelpers';

export type { HydrateLevel3dSnapshot };
const EMPTY_SEL = { selectedIds: [] as string[], selectedId: null, selectedObjectId: null, selectedLightId: null, selectedTextId: null, selectedSplineId: null, selectedScatterId: null, selectedMarkerId: null, selectedSplinePointIndex: null, selectedMarkerPointIndex: null };
let requestNonce = 0;

export const useLevel3dStore = create<Level3dState>((set, get) => {
  const applyBatch = (res: BatchActionResult | null) => { if (!res) return; pushLevel3dCommand(res.command); set({ ...res.nextState, selectedSplinePointIndex: null, selectedMarkerPointIndex: null, isDirty: true, ...getLevel3dHistoryFlags() }); };
  const commitObjField = <K extends keyof SceneObject3d>(key: K, value: SceneObject3d[K]) => { const o = get().objects.find((i) => i.id === get().selectedObjectId); if (o && o[key] !== value) get().commitObjectChange(o.id, { [key]: o[key] }, { [key]: value }); };
  const pushAndAddObj = (obj: SceneObject3d) => {
    pushLevel3dCommand({ type: 'add-object', object: cloneSceneObject3d(obj), prevSelectedId: get().selectedId });
    set((s) => { const objects = [...s.objects, obj]; return { objects, ...syncPrimarySelection([obj.id], objects, s.lights, s.texts, s.splines, s.scatters, s.markers), selectedSplinePointIndex: null, selectedMarkerPointIndex: null, isDirty: true, ...getLevel3dHistoryFlags() }; });
  };
  const selectSingle = (id: string | null) => set((s) => ({ ...syncPrimarySelection(id ? [id] : [], s.objects, s.lights, s.texts, s.splines, s.scatters, s.markers), selectedSplinePointIndex: null, selectedMarkerPointIndex: null }));

  return {
    projectId: makeLevel3dId('level3d'), projectName: 'Untitled Level', isDirty: false,
    objects: [], lights: [], texts: [], splines: [], scatters: [], markers: [], groups: [], ...EMPTY_SEL,
    markerDrawMode: 'cover', markerDraftPoints: [], patrolPreviewMarkerId: null, rulerPoints: [], rulerHoverPoint: null,
    scatterBrush: { ...DEFAULT_SCATTER_BRUSH }, splineDrawMode: 'road', splineDraftPoints: [], isDraggingTransform: false, isTerrainBrushActive: false,
    fonts: getBuiltIn3dFonts(), fontRevision: 0, terrainToolTab: 'sculpt', terrainBrush: { ...DEFAULT_TERRAIN_BRUSH }, terrainPaintBrush: { ...DEFAULT_TERRAIN_PAINT_BRUSH },
    environment: { ...DEFAULT_ENVIRONMENT_LIGHTING }, textures: getBuiltIn3dTextures(), customAssets: [], activeTool: 'move',
    snapEnabled: true, stepScale: 0.5, cameraMode: 'perspective', previousEditorCameraMode: 'perspective', walkSpawnPoint: null, walkCameraMode: 'fps', walkCrouching: false, walkShowMarkers: false, walkIsoPitchDeg: 35, gridVisible: true,
    cameraRequest: null, isExport3dModalOpen: false, isExportMinimapModalOpen: false, canUndo: false, canRedo: false,

    initNewProject: (projectName, id) => {
      disposeAllCustom3dTextures(); disposeAllCustom3dFonts(); disposeAllCustomAssets(); disposeAllTerrainPaints(); clearLevel3dHistory();
      set((s) => ({
        projectId: id ?? makeLevel3dId('level3d'), projectName, isDirty: false, objects: [], lights: [], texts: [], splines: [], scatters: [], markers: [], groups: [], ...EMPTY_SEL,
        markerDrawMode: 'cover', markerDraftPoints: [], patrolPreviewMarkerId: null, rulerPoints: [], rulerHoverPoint: null,
        scatterBrush: { ...DEFAULT_SCATTER_BRUSH }, splineDrawMode: 'road', splineDraftPoints: [], isDraggingTransform: false, isTerrainBrushActive: false,
        fonts: getBuiltIn3dFonts(), fontRevision: s.fontRevision + 1, terrainToolTab: 'sculpt', terrainBrush: { ...DEFAULT_TERRAIN_BRUSH }, terrainPaintBrush: { ...DEFAULT_TERRAIN_PAINT_BRUSH },
        environment: { ...DEFAULT_ENVIRONMENT_LIGHTING }, textures: getBuiltIn3dTextures(), customAssets: [], activeTool: 'move', snapEnabled: true, stepScale: 0.5,
        cameraMode: 'perspective', previousEditorCameraMode: 'perspective', walkSpawnPoint: null, walkCameraMode: 'fps', walkCrouching: false, walkShowMarkers: false, walkIsoPitchDeg: 35, gridVisible: true, isExport3dModalOpen: false, isExportMinimapModalOpen: false,
        cameraRequest: { id: ++requestNonce, kind: 'preset', preset: 'iso' }, canUndo: false, canRedo: false,
      }));
    },
    hydrateProject: (snapshot) => {
      clearLevel3dHistory();
      set((s) => ({
        projectId: snapshot.projectId, projectName: snapshot.projectName, isDirty: false,
        objects: snapshot.objects, lights: snapshot.lights, texts: snapshot.texts ?? [], splines: (snapshot.splines ?? []).map(cloneSceneSpline3d), scatters: (snapshot.scatters ?? []).map(cloneSceneScatter3d), markers: (snapshot.markers ?? []).map(cloneSceneMarker3d),
        groups: cloneLevel3dGroups(snapshot.groups ?? []), ...EMPTY_SEL, splineDraftPoints: [], markerDraftPoints: [], patrolPreviewMarkerId: null, rulerPoints: [], rulerHoverPoint: null, isDraggingTransform: false, isTerrainBrushActive: false,
        fonts: snapshot.fonts ?? getBuiltIn3dFonts(), fontRevision: s.fontRevision + 1, environment: { ...DEFAULT_ENVIRONMENT_LIGHTING, ...snapshot.environment },
        textures: snapshot.textures, customAssets: snapshot.customAssets, snapEnabled: snapshot.snapEnabled, stepScale: snapshot.stepScale, gridVisible: snapshot.gridVisible,
        cameraMode: 'perspective', previousEditorCameraMode: 'perspective', walkSpawnPoint: null, walkCameraMode: 'fps', walkCrouching: false, walkShowMarkers: false, walkIsoPitchDeg: 35, isExport3dModalOpen: false, isExportMinimapModalOpen: false,
        cameraRequest: { id: ++requestNonce, kind: 'preset', preset: 'iso' }, canUndo: false, canRedo: false,
      }));
    },
    applyBridgeScene: (objects, groups) => {
      clearLevel3dHistory();
      set({ objects, groups, ...EMPTY_SEL, isDirty: true, ...getLevel3dHistoryFlags() });
    },
    markClean: (projectId, projectName) => set((s) => ({ isDirty: false, projectId: projectId ?? s.projectId, projectName: projectName ?? s.projectName })),
    setActiveTool: (activeTool) => set((s) => ({
      activeTool, splineDraftPoints: activeTool === 'spline' ? s.splineDraftPoints : [], markerDraftPoints: activeTool === 'marker' ? s.markerDraftPoints : [],
      rulerPoints: activeTool === 'ruler' ? s.rulerPoints : [], rulerHoverPoint: activeTool === 'ruler' ? s.rulerHoverPoint : null, isTerrainBrushActive: false,
    })),
    setDraggingTransform: (isDraggingTransform) => set({ isDraggingTransform }),
    setTerrainBrushActive: (isTerrainBrushActive) => set({ isTerrainBrushActive }),
    setTerrainToolTab: (terrainToolTab) => set({ terrainToolTab }),
    setTerrainBrush: (patch) => set((s) => ({ terrainBrush: { ...s.terrainBrush, ...patch } })),
    setTerrainPaintBrush: (patch) => set((s) => ({ terrainPaintBrush: { ...s.terrainPaintBrush, ...patch } })),
    toggleSnap: () => set((s) => ({ snapEnabled: !s.snapEnabled, isDirty: true })),
    setStepScale: (v) => set({ stepScale: Math.max(0.05, Math.min(100, round3d(safeNumber3d(v, 0.5)))), isDirty: true }),
    setCameraMode: (mode) => set({ cameraMode: mode, previousEditorCameraMode: mode }),
    toggleCameraMode: () => set((s) => { const next: EditorCameraMode = s.cameraMode === 'perspective' ? 'orthographic' : 'perspective'; return { cameraMode: next, previousEditorCameraMode: next }; }),
    enterWalkMode: (spawnPoint) => set((s) => ({ previousEditorCameraMode: s.cameraMode === 'walk' ? s.previousEditorCameraMode : s.cameraMode, cameraMode: 'walk', walkSpawnPoint: cloneVec3(spawnPoint), walkCrouching: false, activeTool: s.activeTool === 'ruler' || s.activeTool === 'marker' ? 'select' : s.activeTool, splineDraftPoints: [], markerDraftPoints: [], rulerPoints: [], rulerHoverPoint: null, patrolPreviewMarkerId: null, selectedSplinePointIndex: null, selectedMarkerPointIndex: null, isDraggingTransform: false, isTerrainBrushActive: false })),
    exitWalkMode: () => set((s) => ({ cameraMode: s.previousEditorCameraMode, walkSpawnPoint: null, walkCrouching: false })),
    setWalkCameraMode: (walkCameraMode) => set({ walkCameraMode }),
    cycleWalkCameraMode: () => set((s) => ({ walkCameraMode: s.walkCameraMode === 'fps' ? 'tps' : s.walkCameraMode === 'tps' ? 'iso' : 'fps' })),
    setWalkCrouching: (walkCrouching) => set({ walkCrouching }),
    toggleWalkShowMarkers: () => set((s) => ({ walkShowMarkers: !s.walkShowMarkers })),
    setWalkIsoPitchDeg: (walkIsoPitchDeg) => set({ walkIsoPitchDeg }),
    toggleGrid: () => set((s) => ({ gridVisible: !s.gridVisible, isDirty: true })),
    selectObject: selectSingle, selectLight: selectSingle, selectText: selectSingle, selectSpline: selectSingle, selectScatter: selectSingle, selectMarker: selectSingle,
    selectSplinePoint: (splineId, pointIndex) => set((s) => ({ ...syncPrimarySelection([splineId], s.objects, s.lights, s.texts, s.splines, s.scatters, s.markers), selectedSplinePointIndex: pointIndex, selectedMarkerPointIndex: null })),
    selectMarkerPoint: (markerId, pointIndex) => set((s) => ({ ...syncPrimarySelection([markerId], s.objects, s.lights, s.texts, s.splines, s.scatters, s.markers), selectedMarkerPointIndex: pointIndex, selectedSplinePointIndex: null })),
    clearSelection: () => set(EMPTY_SEL),
    toggleSelectItem: (id, additive = false) => set((s) => {
      if (!additive) return { ...syncPrimarySelection([id], s.objects, s.lights, s.texts, s.splines, s.scatters, s.markers), selectedSplinePointIndex: null, selectedMarkerPointIndex: null };
      const nextIds = s.selectedIds.includes(id) ? s.selectedIds.filter((i) => i !== id) : [...s.selectedIds, id];
      return { ...syncPrimarySelection(nextIds, s.objects, s.lights, s.texts, s.splines, s.scatters, s.markers), selectedSplinePointIndex: null, selectedMarkerPointIndex: null };
    }),
    selectGroup: (groupId, additive = false) => set((s) => {
      const mIds = getGroupMemberIds(groupId, s.objects, s.lights, s.texts, { groups: s.groups }, s.splines, s.scatters, s.markers);
      if (mIds.length === 0) return {};
      if (!additive) return { ...syncPrimarySelection(mIds, s.objects, s.lights, s.texts, s.splines, s.scatters, s.markers), selectedSplinePointIndex: null, selectedMarkerPointIndex: null };
      const ms = new Set(mIds);
      const nextIds = mIds.every((id) => s.selectedIds.includes(id)) ? s.selectedIds.filter((id) => !ms.has(id)) : [...s.selectedIds, ...mIds];
      return { ...syncPrimarySelection(nextIds, s.objects, s.lights, s.texts, s.splines, s.scatters, s.markers), selectedSplinePointIndex: null, selectedMarkerPointIndex: null };
    }),
    addSpawnMarker: (labelPrefix, role = 'player', spawnPos) => {
      const s = get(); const marker = buildNewSpawnMarker(s.markers, labelPrefix, role, s.snapEnabled, s.stepScale, spawnPos);
      pushLevel3dCommand({ type: 'add-marker', marker: cloneSceneMarker3d(marker), prevSelectedId: s.selectedId });
      const markers = [...s.markers, marker];
      set({ markers, ...syncPrimarySelection([marker.id], s.objects, s.lights, s.texts, s.splines, s.scatters, markers), selectedSplinePointIndex: null, selectedMarkerPointIndex: null, isDirty: true, ...getLevel3dHistoryFlags() });
      return marker;
    },
    addTriggerMarker: (labelPrefix, spawnPos) => {
      const s = get(); const marker = buildNewTriggerMarker(s.markers, labelPrefix, s.snapEnabled, s.stepScale, spawnPos);
      pushLevel3dCommand({ type: 'add-marker', marker: cloneSceneMarker3d(marker), prevSelectedId: s.selectedId });
      const markers = [...s.markers, marker];
      set({ markers, ...syncPrimarySelection([marker.id], s.objects, s.lights, s.texts, s.splines, s.scatters, markers), selectedSplinePointIndex: null, selectedMarkerPointIndex: null, isDirty: true, ...getLevel3dHistoryFlags() });
      return marker;
    },
    startMarkerTool: (mode) => set((s) => ({ activeTool: 'marker', markerDrawMode: mode ?? s.markerDrawMode, markerDraftPoints: [], splineDraftPoints: [], rulerPoints: [], rulerHoverPoint: null, selectedMarkerPointIndex: null, selectedSplinePointIndex: null })),
    setMarkerDrawMode: (markerDrawMode) => set({ markerDrawMode }),
    addMarkerDraftPoint: (point) => set((s) => ({ markerDraftPoints: [...s.markerDraftPoints, { x: round3d(point.x), y: round3d(point.y), z: round3d(point.z) }] })),
    finishMarkerDraft: (labelPrefix) => {
      const s = get(); if (s.markerDraftPoints.length < 2) { set({ markerDraftPoints: [], activeTool: 'move' }); return null; }
      const marker = s.markerDrawMode === 'cover' ? buildNewCoverMarker(s.markers, s.markerDraftPoints, labelPrefix) : buildNewPatrolMarker(s.markers, s.markerDraftPoints, labelPrefix);
      pushLevel3dCommand({ type: 'add-marker', marker: cloneSceneMarker3d(marker), prevSelectedId: s.selectedId });
      const markers = [...s.markers, marker];
      set({ markers, markerDraftPoints: [], activeTool: 'move', ...syncPrimarySelection([marker.id], s.objects, s.lights, s.texts, s.splines, s.scatters, markers), selectedMarkerPointIndex: null, selectedSplinePointIndex: null, isDirty: true, ...getLevel3dHistoryFlags() });
      return marker;
    },
    cancelMarkerDraft: () => set({ markerDraftPoints: [], activeTool: 'move' }),
    updateMarkerLive: (id, patch) => { const c = normalizeMarkerPatch(patch); set((s) => ({ markers: s.markers.map((m) => (m.id === id ? applyMarkerPatch(m, c) : m)), isDirty: true })); },
    commitMarkerChange: (id, before, after) => {
      const cb = normalizeMarkerPatch(before); const ca = normalizeMarkerPatch(after); if (!patchHasChanges(cb, ca)) return;
      pushLevel3dCommand({ type: 'update-marker', markerId: id, before: cb, after: ca });
      set((s) => ({ markers: s.markers.map((m) => (m.id === id ? applyMarkerPatch(m, ca) : m)), isDirty: true, ...getLevel3dHistoryFlags() }));
    },
    setPatrolPreviewMarkerId: (patrolPreviewMarkerId) => set({ patrolPreviewMarkerId }),
    startRulerTool: () => set({ activeTool: 'ruler', rulerPoints: [], rulerHoverPoint: null, splineDraftPoints: [], markerDraftPoints: [], isTerrainBrushActive: false }),
    addRulerPoint: (point) => set((s) => ({ rulerPoints: [...s.rulerPoints, { x: round3d(point.x), y: round3d(point.y), z: round3d(point.z) }] })),
    setRulerHoverPoint: (rulerHoverPoint) => set({ rulerHoverPoint }),
    clearRulerPoints: () => set({ rulerPoints: [], rulerHoverPoint: null }),
    startSplineTool: (mode) => set((s) => ({ activeTool: 'spline', splineDrawMode: mode ?? s.splineDrawMode, splineDraftPoints: [], selectedSplinePointIndex: null })),
    setSplineDrawMode: (splineDrawMode) => set({ splineDrawMode }),
    addSplineDraftPoint: (point) => set((s) => ({ splineDraftPoints: [...s.splineDraftPoints, { x: round3d(point.x), y: round3d(point.y), z: round3d(point.z) }] })),
    finishSplineDraft: (labelPrefix) => {
      const s = get(); if (s.splineDraftPoints.length < 2) { set({ splineDraftPoints: [], activeTool: 'move' }); return null; }
      const spline = buildNewSpline(s.splines, s.splineDrawMode, s.splineDraftPoints, labelPrefix);
      pushLevel3dCommand({ type: 'add-spline', spline: cloneSceneSpline3d(spline), prevSelectedId: s.selectedId });
      const splines = [...s.splines, spline];
      set({ splines, splineDraftPoints: [], activeTool: 'move', ...syncPrimarySelection([spline.id], s.objects, s.lights, s.texts, splines, s.scatters, s.markers), selectedSplinePointIndex: null, selectedMarkerPointIndex: null, isDirty: true, ...getLevel3dHistoryFlags() });
      return spline;
    },
    cancelSplineDraft: () => set({ splineDraftPoints: [], activeTool: 'move' }),
    startScatterTool: () => set({ activeTool: 'scatter', splineDraftPoints: [], selectedSplinePointIndex: null }),
    setScatterBrush: (patch) => set((s) => ({ scatterBrush: { ...s.scatterBrush, ...patch } })),
    addScatterLayerTemp: (layer) => set((s) => ({ scatters: [...s.scatters, layer], ...syncPrimarySelection([layer.id], s.objects, s.lights, s.texts, s.splines, [...s.scatters, layer]), isDirty: true })),
    discardTempScatterLayer: (id) => set((s) => { const scatters = s.scatters.filter((l) => l.id !== id); return { scatters, ...syncPrimarySelection(s.selectedIds.filter((x) => x !== id), s.objects, s.lights, s.texts, s.splines, scatters) }; }),
    commitNewScatterLayer: (layer) => { pushLevel3dCommand({ type: 'add-scatter', scatter: cloneSceneScatter3d(layer), prevSelectedId: null }); set({ isDirty: true, ...getLevel3dHistoryFlags() }); },
    updateScatterLive: (id, patch) => { const c = normalizeScatterPatch(patch); set((s) => ({ scatters: s.scatters.map((l) => (l.id === id ? { ...l, ...c } : l)), isDirty: true })); },
    commitScatterChange: (id, before, after) => {
      const cb = normalizeScatterPatch(before); const ca = normalizeScatterPatch(after); if (!patchHasChanges(cb, ca)) return;
      pushLevel3dCommand({ type: 'update-scatter', scatterId: id, before: cb, after: ca });
      set((s) => ({ scatters: s.scatters.map((l) => (l.id === id ? { ...l, ...ca } : l)), isDirty: true, ...getLevel3dHistoryFlags() }));
    },
    commitScatterEraseBatch: (beforeById) => {
      const s = get(); const patches: BatchItemPatch[] = [];
      beforeById.forEach((before, id) => {
        const cur = s.scatters.find((l) => l.id === id);
        if (cur && cur.instances.length !== before.length) patches.push({ kind: 'scatter', id, before: { instances: before }, after: { instances: cur.instances.map(cloneScatterInstance) } });
      });
      if (patches.length > 0) { pushLevel3dCommand({ type: 'batch-update', patches }); set({ isDirty: true, ...getLevel3dHistoryFlags() }); }
    },
    clearScatterLayer: (id) => { const l = get().scatters.find((x) => x.id === id); if (l && l.instances.length > 0) get().commitScatterChange(id, { instances: l.instances.map(cloneScatterInstance) }, { instances: [] }); },
    toggleItemHidden: (id) => applyBatch(buildToggleItemFieldAction(get(), id, 'hidden')),
    toggleItemLocked: (id) => applyBatch(buildToggleItemFieldAction(get(), id, 'locked')),
    setSelectionHidden: (hidden) => applyBatch(buildSetSelectionFieldAction(get(), 'hidden', hidden)),
    setSelectionLocked: (locked) => applyBatch(buildSetSelectionFieldAction(get(), 'locked', locked)),
    toggleGroupHidden: (groupId) => applyBatch(buildToggleGroupFieldAction(get(), groupId, 'hidden')),
    toggleGroupLocked: (groupId) => applyBatch(buildToggleGroupFieldAction(get(), groupId, 'locked')),
    toggleGroupCollapsed: (groupId) => set((s) => ({ groups: s.groups.map((g) => (g.id === groupId ? { ...g, collapsed: !g.collapsed } : g)) })),
    createGroupFromSelection: (defaultName) => applyBatch(buildCreateGroupAction(get(), defaultName)),
    ungroupSelection: () => applyBatch(buildUngroupAction(get())),
    renameGroup: (groupId, name) => applyBatch(buildRenameGroupAction(get(), groupId, name)),
    renameItem: (id, name) => applyBatch(buildRenameItemAction(get(), id, name)),
    openExport3dModal: () => set({ isExport3dModalOpen: true }), closeExport3dModal: () => set({ isExport3dModalOpen: false }),
    openExportMinimapModal: () => set({ isExportMinimapModalOpen: true }), closeExportMinimapModal: () => set({ isExportMinimapModalOpen: false }),
    addPrimitive: (kind, labelPrefix, spawnPos) => { const s = get(); const obj = buildNewPrimitiveObject(s.objects, kind, labelPrefix, s.snapEnabled, s.stepScale, spawnPos); pushAndAddObj(obj); return obj; },
    addCutout: (preset, labelPrefix, spawnPos) => { const s = get(); const obj = buildNewCutoutObject(s.objects, preset, labelPrefix, s.snapEnabled, s.stepScale, spawnPos); pushAndAddObj(obj); return obj; },
    setObjectCsgOperation: (id, op) => { const obj = get().objects.find((o) => o.id === id); if (obj && (obj.csgOperation ?? 'none') !== op) get().commitObjectChange(id, { csgOperation: obj.csgOperation ?? 'none' }, { csgOperation: op }); },
    addCustomAsset: (asset) => set((s) => ({ customAssets: [...s.customAssets, asset], isDirty: true })),
    addCustomObjectInstance: (assetId, spawnPos) => { const s = get(); const a = s.customAssets.find((i) => i.id === assetId) ?? getCustomAssetMeta(assetId); if (!a) return null; const obj = buildNewCustomInstance(s.objects, a, s.snapEnabled, s.stepScale, spawnPos); pushAndAddObj(obj); return obj; },
    addLight: (kind, labelPrefix, spawnPos) => { const s = get(); const light = buildNewLight(s.lights, kind, labelPrefix, spawnPos); pushLevel3dCommand({ type: 'add-light', light: cloneSceneLight3d(light), prevSelectedLightId: s.selectedId }); const lights = [...s.lights, light]; set({ lights, ...syncPrimarySelection([light.id], s.objects, lights, s.texts, s.splines, s.scatters, s.markers), selectedSplinePointIndex: null, selectedMarkerPointIndex: null, isDirty: true, ...getLevel3dHistoryFlags() }); return light; },
    addTextLabel: (labelPrefix, spawnPos) => { const s = get(); const item = buildNewTextLabel(s.texts, labelPrefix, spawnPos); pushLevel3dCommand({ type: 'add-text', text: cloneSceneText3d(item), prevSelectedTextId: s.selectedId }); const texts = [...s.texts, item]; set({ texts, ...syncPrimarySelection([item.id], s.objects, s.lights, texts, s.splines, s.scatters, s.markers), selectedSplinePointIndex: null, selectedMarkerPointIndex: null, isDirty: true, ...getLevel3dHistoryFlags() }); return item; },
    spawnPrefab: (prefab, spawnPos) => {
      const s = get(); const inst = instantiatePrefabItems(prefab, s.groups, s.customAssets, spawnPos, s.snapEnabled, s.stepScale);
      const nextIds = [...inst.objects.map((o) => o.id), ...inst.lights.map((l) => l.id), ...inst.texts.map((t) => t.id)]; if (nextIds.length === 0) return { missingAssets: inst.missingAssets };
      const gb = cloneLevel3dGroups(s.groups); const ga = [...gb, inst.group]; const objects = [...s.objects, ...inst.objects]; const lights = [...s.lights, ...inst.lights]; const texts = [...s.texts, ...inst.texts];
      pushLevel3dCommand({ type: 'batch-add', objects: inst.objects.map(cloneSceneObject3d), lights: inst.lights.map(cloneSceneLight3d), texts: inst.texts.map(cloneSceneText3d), groupsBefore: gb, groupsAfter: ga, prevSelectedIds: [...s.selectedIds], nextSelectedIds: nextIds });
      set({ objects, lights, texts, groups: ga, ...syncPrimarySelection(nextIds, objects, lights, texts, s.splines, s.scatters, s.markers), selectedSplinePointIndex: null, selectedMarkerPointIndex: null, isDirty: true, ...getLevel3dHistoryFlags() }); return { missingAssets: inst.missingAssets };
    },
    duplicateSelected: () => applyBatch(buildDuplicateSelectedAction(get())),
    deleteSelected: () => applyBatch(buildDeleteSelectedAction(get())),
    updateObjectLive: (id, patch) => { const c = normalizeObjectPatch(patch); set((s) => ({ objects: s.objects.map((o) => (o.id === id ? { ...o, ...c } : o)), isDirty: true })); },
    commitObjectChange: (id, before, after) => { const cb = normalizeObjectPatch(before); const ca = normalizeObjectPatch(after); if (!patchHasChanges(cb, ca)) return; pushLevel3dCommand({ type: 'update-object', objectId: id, before: cb, after: ca }); set((s) => ({ objects: s.objects.map((o) => (o.id === id ? { ...o, ...ca } : o)), isDirty: true, ...getLevel3dHistoryFlags() })); },
    updateMultiTransformLive: (patches) => set((s) => ({ ...applyBatchItemPatches(s, patches, 'after'), isDirty: true })),
    commitMultiTransform: (patches) => { const ch = patches.filter((p) => patchHasChanges(p.before, p.after)); if (ch.length === 0) return; pushLevel3dCommand({ type: 'batch-update', patches: ch }); set((s) => ({ ...applyBatchItemPatches(s, ch, 'after'), isDirty: true, ...getLevel3dHistoryFlags() })); },
    resetSelectedMorph: () => { const o = get().objects.find((i) => i.id === get().selectedObjectId); if (o && o.kind !== 'custom' && o.kind !== 'terrain') get().commitObjectChange(o.id, { morph: o.morph ?? { ...DEFAULT_OBJECT_MORPH } }, { morph: { ...DEFAULT_OBJECT_MORPH } }); },
    resetSelectedTerrain: () => {
      const s = get();
      const o = s.objects.find((i) => i.id === s.selectedObjectId);
      if (!o || o.kind !== 'terrain') return;
      const r = o.terrainResolution ?? DEFAULT_TERRAIN_RESOLUTION;
      const beforeHeights = o.terrainHeights ? [...o.terrainHeights] : createFlatTerrainHeights(r);
      const afterHeights = createFlatTerrainHeights(r);
      const plan = captureTerrainScatterTrackPlan(o, beforeHeights, s.scatters, s.groups);
      const scatterPatches = buildSyncedScatterPatches(o, afterHeights, plan, s.scatterBrush.alignNormal);
      get().commitMultiTransform([
        { kind: 'object', id: o.id, before: { terrainHeights: beforeHeights }, after: { terrainHeights: afterHeights } },
        ...scatterPatches,
      ]);
    },
    resetSelectedTerrainPaint: () => { const o = get().objects.find((i) => i.id === get().selectedObjectId); if (o?.kind === 'terrain') { clearTerrainPaint(o.id); get().commitObjectChange(o.id, { terrainPaintDataUrl: o.terrainPaintDataUrl ?? null }, { terrainPaintDataUrl: null }); } },
    updateLightLive: (id, patch) => { const c = normalizeLightPatch(patch); set((s) => ({ lights: s.lights.map((l) => (l.id === id ? { ...l, ...c } : l)), isDirty: true })); },
    commitLightChange: (id, before, after) => { const cb = normalizeLightPatch(before); const ca = normalizeLightPatch(after); if (!patchHasChanges(cb, ca)) return; pushLevel3dCommand({ type: 'update-light', lightId: id, before: cb, after: ca }); set((s) => ({ lights: s.lights.map((l) => (l.id === id ? { ...l, ...ca } : l)), isDirty: true, ...getLevel3dHistoryFlags() })); },
    updateTextLive: (id, patch) => { const c = normalizeTextPatch(patch); set((s) => ({ texts: s.texts.map((tx) => (tx.id === id ? { ...tx, ...c } : tx)), isDirty: true })); },
    commitTextChange: (id, before, after) => { const cb = normalizeTextPatch(before); const ca = normalizeTextPatch(after); if (!patchHasChanges(cb, ca)) return; pushLevel3dCommand({ type: 'update-text', textId: id, before: cb, after: ca }); set((s) => ({ texts: s.texts.map((tx) => (tx.id === id ? { ...tx, ...ca } : tx)), isDirty: true, ...getLevel3dHistoryFlags() })); },
    updateSplineLive: (id, patch) => { const c = normalizeSplinePatch(patch); set((s) => ({ splines: s.splines.map((sp) => (sp.id === id ? { ...sp, ...c } : sp)), isDirty: true })); },
    commitSplineChange: (id, before, after) => { const cb = normalizeSplinePatch(before); const ca = normalizeSplinePatch(after); if (!patchHasChanges(cb, ca)) return; pushLevel3dCommand({ type: 'update-spline', splineId: id, before: cb, after: ca }); set((s) => ({ splines: s.splines.map((sp) => (sp.id === id ? { ...sp, ...ca } : sp)), isDirty: true, ...getLevel3dHistoryFlags() })); },
    setEnvironment: (patch, recordUndo = false) => { const before = { ...get().environment }; const after = { ...before, ...patch }; if (!patchHasChanges(before, after)) return; if (recordUndo) pushLevel3dCommand({ type: 'update-environment', before, after }); set({ environment: after, isDirty: true, ...(recordUndo ? getLevel3dHistoryFlags() : {}) }); },
    addCustomTexture: (asset) => { set((s) => ({ textures: [...s.textures, asset], isDirty: true })); if (get().selectedObjectId) get().applyTextureToSelected(asset.id); },
    addCustomFont: (asset) => set((s) => ({ fonts: [...s.fonts, asset], fontRevision: s.fontRevision + 1, isDirty: true })),
    removeCustomTexture: (id) => { disposeCustom3dTexture(id); set((s) => ({ textures: s.textures.filter((t) => t.id !== id || t.builtIn), objects: s.objects.map((o) => (o.textureId === id ? { ...o, textureId: null } : o)), splines: s.splines.map((sp) => (sp.textureId === id ? { ...sp, textureId: null } : sp)), isDirty: true })); },
    applyTextureToSelected: (textureId) => commitObjField('textureId', textureId),
    removeTextureFromSelected: () => commitObjField('textureId', null),
    setSelectedTint: (colorHex) => commitObjField('colorTint', colorHex),
    setSelectedUvTileScale: (v) => commitObjField('uvTileScale', Math.max(MIN_UV_TILE_SCALE, round3d(safeNumber3d(v, 2)))),
    setSelectedMinimapTag: (tag) => commitObjField('minimapTag', tag),
    requestCameraPreset: (preset) => set({ cameraRequest: { id: ++requestNonce, kind: 'preset', preset } }),
    requestCameraFocus: (target, radius) => set({ cameraRequest: { id: ++requestNonce, kind: 'focus', target: cloneVec3(target), radius } }),
    focusSelected: () => { const s = get(); const b = computeSelectionBounds(s.selectedIds, s.objects, s.lights, s.texts, s.splines, s.scatters, s.markers); set({ cameraRequest: b ? { id: ++requestNonce, kind: 'focus', target: b.center, radius: b.radius } : { id: ++requestNonce, kind: 'preset', preset: 'iso' } }); },
    undo: () => { const cmd = popLevel3dUndo(); if (!cmd) return; set((s) => ({ ...applyLevel3dCommand(s, cmd, 'undo'), selectedSplinePointIndex: null, selectedMarkerPointIndex: null, isDirty: true, ...getLevel3dHistoryFlags() })); },
    redo: () => { const cmd = popLevel3dRedo(); if (!cmd) return; set((s) => ({ ...applyLevel3dCommand(s, cmd, 'redo'), selectedSplinePointIndex: null, selectedMarkerPointIndex: null, isDirty: true, ...getLevel3dHistoryFlags() })); },
  };
});

import { create } from 'zustand';
import { disposeAllCustomAssets, getCustomAssetMeta } from '../customAssets/customAssetRegistry';
import { instantiatePrefabItems } from '../prefabs/prefabStorage';
import { DEFAULT_OBJECT_MORPH } from '../primitives/meshMorphEngine';
import { MIN_UV_TILE_SCALE } from '../primitives/primitiveGeometry';
import { createFlatTerrainHeights, DEFAULT_TERRAIN_BRUSH, DEFAULT_TERRAIN_RESOLUTION } from '../primitives/terrainMorphEngine';
import { clearTerrainPaint, DEFAULT_TERRAIN_PAINT_BRUSH, disposeAllTerrainPaints } from '../primitives/terrainPaintEngine';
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
import { clearLevel3dHistory, getLevel3dHistoryFlags, popLevel3dRedo, popLevel3dUndo, pushLevel3dCommand } from './level3dHistory';
import { buildNewCustomInstance, buildNewCutoutObject, buildNewLight, buildNewPrimitiveObject, buildNewTextLabel, makeLevel3dId } from './level3dSpawnHelpers';
import { buildNewSpline, cloneSceneSpline3d, normalizeSplinePatch } from './level3dSplineHelpers';
import {
  applyLevel3dCommand, cloneSceneLight3d, cloneSceneObject3d, cloneVec3,
  normalizeLightPatch, normalizeObjectPatch, patchHasChanges, round3d, safeNumber3d,
} from './level3dStoreHelpers';
import type { HydrateLevel3dSnapshot, Level3dState } from './level3dStoreTypes';
import { cloneSceneText3d, normalizeTextPatch } from './level3dTextHelpers';

export type { HydrateLevel3dSnapshot };
const EMPTY_SEL = { selectedIds: [] as string[], selectedId: null, selectedObjectId: null, selectedLightId: null, selectedTextId: null, selectedSplineId: null, selectedSplinePointIndex: null };
let requestNonce = 0;

export const useLevel3dStore = create<Level3dState>((set, get) => {
  const applyBatch = (res: BatchActionResult | null) => {
    if (!res) return;
    pushLevel3dCommand(res.command);
    set({ ...res.nextState, selectedSplinePointIndex: null, isDirty: true, ...getLevel3dHistoryFlags() });
  };
  const commitObjField = <K extends keyof SceneObject3d>(key: K, value: SceneObject3d[K]) => {
    const obj = get().objects.find((item) => item.id === get().selectedObjectId);
    if (!obj || obj[key] === value) return;
    get().commitObjectChange(obj.id, { [key]: obj[key] }, { [key]: value });
  };
  const pushAndAddObj = (obj: SceneObject3d) => {
    pushLevel3dCommand({ type: 'add-object', object: cloneSceneObject3d(obj), prevSelectedId: get().selectedId });
    set((s) => {
      const objects = [...s.objects, obj];
      return { objects, ...syncPrimarySelection([obj.id], objects, s.lights, s.texts, s.splines), selectedSplinePointIndex: null, isDirty: true, ...getLevel3dHistoryFlags() };
    });
  };
  const selectSingle = (id: string | null) => set((s) => ({ ...syncPrimarySelection(id ? [id] : [], s.objects, s.lights, s.texts, s.splines), selectedSplinePointIndex: null }));

  return {
    projectId: makeLevel3dId('level3d'), projectName: 'Untitled Level', isDirty: false,
    objects: [], lights: [], texts: [], splines: [], groups: [], ...EMPTY_SEL,
    splineDrawMode: 'road', splineDraftPoints: [], isDraggingTransform: false, isTerrainBrushActive: false,
    fonts: getBuiltIn3dFonts(), fontRevision: 0,
    terrainToolTab: 'sculpt', terrainBrush: { ...DEFAULT_TERRAIN_BRUSH },
    terrainPaintBrush: { ...DEFAULT_TERRAIN_PAINT_BRUSH }, environment: { ...DEFAULT_ENVIRONMENT_LIGHTING },
    textures: getBuiltIn3dTextures(), customAssets: [], activeTool: 'move',
    snapEnabled: true, stepScale: 0.5, cameraMode: 'perspective', previousEditorCameraMode: 'perspective',
    walkSpawnPoint: null, gridVisible: true, cameraRequest: null,
    isExport3dModalOpen: false, isExportMinimapModalOpen: false, canUndo: false, canRedo: false,

    initNewProject: (projectName, id) => {
      disposeAllCustom3dTextures(); disposeAllCustom3dFonts(); disposeAllCustomAssets(); disposeAllTerrainPaints(); clearLevel3dHistory();
      set((s) => ({
        projectId: id ?? makeLevel3dId('level3d'), projectName, isDirty: false,
        objects: [], lights: [], texts: [], splines: [], groups: [], ...EMPTY_SEL,
        splineDrawMode: 'road', splineDraftPoints: [], isDraggingTransform: false, isTerrainBrushActive: false,
        fonts: getBuiltIn3dFonts(), fontRevision: s.fontRevision + 1,
        terrainToolTab: 'sculpt', terrainBrush: { ...DEFAULT_TERRAIN_BRUSH },
        terrainPaintBrush: { ...DEFAULT_TERRAIN_PAINT_BRUSH }, environment: { ...DEFAULT_ENVIRONMENT_LIGHTING },
        textures: getBuiltIn3dTextures(), customAssets: [], activeTool: 'move', snapEnabled: true, stepScale: 0.5,
        cameraMode: 'perspective', previousEditorCameraMode: 'perspective', walkSpawnPoint: null, gridVisible: true,
        isExport3dModalOpen: false, isExportMinimapModalOpen: false,
        cameraRequest: { id: ++requestNonce, kind: 'preset', preset: 'iso' }, canUndo: false, canRedo: false,
      }));
    },
    hydrateProject: (snapshot) => {
      clearLevel3dHistory();
      set((s) => ({
        projectId: snapshot.projectId, projectName: snapshot.projectName, isDirty: false,
        objects: snapshot.objects, lights: snapshot.lights, texts: snapshot.texts ?? [],
        splines: (snapshot.splines ?? []).map(cloneSceneSpline3d),
        groups: cloneLevel3dGroups(snapshot.groups ?? []), ...EMPTY_SEL,
        splineDraftPoints: [], isDraggingTransform: false, isTerrainBrushActive: false,
        fonts: snapshot.fonts ?? getBuiltIn3dFonts(), fontRevision: s.fontRevision + 1,
        environment: { ...DEFAULT_ENVIRONMENT_LIGHTING, ...snapshot.environment },
        textures: snapshot.textures, customAssets: snapshot.customAssets, snapEnabled: snapshot.snapEnabled,
        stepScale: snapshot.stepScale, gridVisible: snapshot.gridVisible, cameraMode: 'perspective',
        previousEditorCameraMode: 'perspective', walkSpawnPoint: null, isExport3dModalOpen: false,
        isExportMinimapModalOpen: false, cameraRequest: { id: ++requestNonce, kind: 'preset', preset: 'iso' }, canUndo: false, canRedo: false,
      }));
    },
    markClean: (projectId, projectName) => set((s) => ({ isDirty: false, projectId: projectId ?? s.projectId, projectName: projectName ?? s.projectName })),
    setActiveTool: (activeTool) => set((s) => ({ activeTool, splineDraftPoints: activeTool === 'spline' ? s.splineDraftPoints : [] })),
    setDraggingTransform: (isDraggingTransform) => set({ isDraggingTransform }),
    setTerrainBrushActive: (isTerrainBrushActive) => set({ isTerrainBrushActive }),
    setTerrainToolTab: (terrainToolTab) => set({ terrainToolTab }),
    setTerrainBrush: (patch) => set((s) => ({ terrainBrush: { ...s.terrainBrush, ...patch } })),
    setTerrainPaintBrush: (patch) => set((s) => ({ terrainPaintBrush: { ...s.terrainPaintBrush, ...patch } })),
    toggleSnap: () => set((s) => ({ snapEnabled: !s.snapEnabled, isDirty: true })),
    setStepScale: (v) => set({ stepScale: Math.max(0.05, Math.min(100, round3d(safeNumber3d(v, 0.5)))), isDirty: true }),
    setCameraMode: (mode) => set({ cameraMode: mode, previousEditorCameraMode: mode }),
    toggleCameraMode: () => set((s) => { const next: EditorCameraMode = s.cameraMode === 'perspective' ? 'orthographic' : 'perspective'; return { cameraMode: next, previousEditorCameraMode: next }; }),
    enterWalkMode: (spawnPoint) => set((s) => ({ previousEditorCameraMode: s.cameraMode === 'walk' ? s.previousEditorCameraMode : s.cameraMode, cameraMode: 'walk', walkSpawnPoint: cloneVec3(spawnPoint), splineDraftPoints: [], selectedSplinePointIndex: null, isDraggingTransform: false, isTerrainBrushActive: false })),
    exitWalkMode: () => set((s) => ({ cameraMode: s.previousEditorCameraMode, walkSpawnPoint: null })),
    toggleGrid: () => set((s) => ({ gridVisible: !s.gridVisible, isDirty: true })),
    selectObject: selectSingle, selectLight: selectSingle, selectText: selectSingle, selectSpline: selectSingle,
    selectSplinePoint: (splineId, pointIndex) => set((s) => ({ ...syncPrimarySelection([splineId], s.objects, s.lights, s.texts, s.splines), selectedSplinePointIndex: pointIndex })),
    clearSelection: () => set(EMPTY_SEL),
    toggleSelectItem: (id, additive = false) => set((s) => {
      if (!additive) return { ...syncPrimarySelection([id], s.objects, s.lights, s.texts, s.splines), selectedSplinePointIndex: null };
      const nextIds = s.selectedIds.includes(id) ? s.selectedIds.filter((item) => item !== id) : [...s.selectedIds, id];
      return { ...syncPrimarySelection(nextIds, s.objects, s.lights, s.texts, s.splines), selectedSplinePointIndex: null };
    }),
    selectGroup: (groupId, additive = false) => set((s) => {
      const memberIds = getGroupMemberIds(groupId, s.objects, s.lights, s.texts, { groups: s.groups }, s.splines);
      if (memberIds.length === 0) return {};
      if (!additive) return { ...syncPrimarySelection(memberIds, s.objects, s.lights, s.texts, s.splines), selectedSplinePointIndex: null };
      const memberSet = new Set(memberIds);
      const nextIds = memberIds.every((id) => s.selectedIds.includes(id)) ? s.selectedIds.filter((id) => !memberSet.has(id)) : [...s.selectedIds, ...memberIds];
      return { ...syncPrimarySelection(nextIds, s.objects, s.lights, s.texts, s.splines), selectedSplinePointIndex: null };
    }),
    startSplineTool: (mode) => set((s) => ({ activeTool: 'spline', splineDrawMode: mode ?? s.splineDrawMode, splineDraftPoints: [], selectedSplinePointIndex: null })),
    setSplineDrawMode: (splineDrawMode) => set({ splineDrawMode }),
    addSplineDraftPoint: (point) => set((s) => ({ splineDraftPoints: [...s.splineDraftPoints, { x: round3d(point.x), y: round3d(point.y), z: round3d(point.z) }] })),
    finishSplineDraft: (labelPrefix) => {
      const s = get();
      if (s.splineDraftPoints.length < 2) { set({ splineDraftPoints: [], activeTool: 'move' }); return null; }
      const spline = buildNewSpline(s.splines, s.splineDrawMode, s.splineDraftPoints, labelPrefix);
      pushLevel3dCommand({ type: 'add-spline', spline: cloneSceneSpline3d(spline), prevSelectedId: s.selectedId });
      const splines = [...s.splines, spline];
      set({ splines, splineDraftPoints: [], activeTool: 'move', ...syncPrimarySelection([spline.id], s.objects, s.lights, s.texts, splines), selectedSplinePointIndex: null, isDirty: true, ...getLevel3dHistoryFlags() });
      return spline;
    },
    cancelSplineDraft: () => set({ splineDraftPoints: [], activeTool: 'move' }),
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
    setObjectCsgOperation: (id, op) => { const obj = get().objects.find((o) => o.id === id); if (!obj || (obj.csgOperation ?? 'none') === op) return; get().commitObjectChange(id, { csgOperation: obj.csgOperation ?? 'none' }, { csgOperation: op }); },
    addCustomAsset: (asset) => set((s) => ({ customAssets: [...s.customAssets, asset], isDirty: true })),
    addCustomObjectInstance: (assetId, spawnPos) => { const s = get(); const asset = s.customAssets.find((i) => i.id === assetId) ?? getCustomAssetMeta(assetId); if (!asset) return null; const obj = buildNewCustomInstance(s.objects, asset, s.snapEnabled, s.stepScale, spawnPos); pushAndAddObj(obj); return obj; },
    addLight: (kind, labelPrefix, spawnPos) => {
      const s = get(); const light = buildNewLight(s.lights, kind, labelPrefix, spawnPos);
      pushLevel3dCommand({ type: 'add-light', light: cloneSceneLight3d(light), prevSelectedLightId: s.selectedId });
      const lights = [...s.lights, light];
      set({ lights, ...syncPrimarySelection([light.id], s.objects, lights, s.texts, s.splines), selectedSplinePointIndex: null, isDirty: true, ...getLevel3dHistoryFlags() });
      return light;
    },
    addTextLabel: (labelPrefix, spawnPos) => {
      const s = get(); const item = buildNewTextLabel(s.texts, labelPrefix, spawnPos);
      pushLevel3dCommand({ type: 'add-text', text: cloneSceneText3d(item), prevSelectedTextId: s.selectedId });
      const texts = [...s.texts, item];
      set({ texts, ...syncPrimarySelection([item.id], s.objects, s.lights, texts, s.splines), selectedSplinePointIndex: null, isDirty: true, ...getLevel3dHistoryFlags() });
      return item;
    },
    spawnPrefab: (prefab, spawnPos) => {
      const s = get(); const inst = instantiatePrefabItems(prefab, s.groups, s.customAssets, spawnPos, s.snapEnabled, s.stepScale);
      const nextSelectedIds = [...inst.objects.map((o) => o.id), ...inst.lights.map((l) => l.id), ...inst.texts.map((t) => t.id)];
      if (nextSelectedIds.length === 0) return { missingAssets: inst.missingAssets };
      const groupsBefore = cloneLevel3dGroups(s.groups); const groupsAfter = [...groupsBefore, inst.group];
      const objects = [...s.objects, ...inst.objects]; const lights = [...s.lights, ...inst.lights]; const texts = [...s.texts, ...inst.texts];
      pushLevel3dCommand({ type: 'batch-add', objects: inst.objects.map(cloneSceneObject3d), lights: inst.lights.map(cloneSceneLight3d), texts: inst.texts.map(cloneSceneText3d), groupsBefore, groupsAfter, prevSelectedIds: [...s.selectedIds], nextSelectedIds });
      set({ objects, lights, texts, groups: groupsAfter, ...syncPrimarySelection(nextSelectedIds, objects, lights, texts, s.splines), selectedSplinePointIndex: null, isDirty: true, ...getLevel3dHistoryFlags() });
      return { missingAssets: inst.missingAssets };
    },
    duplicateSelected: () => applyBatch(buildDuplicateSelectedAction(get())),
    deleteSelected: () => applyBatch(buildDeleteSelectedAction(get())),
    updateObjectLive: (id, patch) => { const clean = normalizeObjectPatch(patch); set((s) => ({ objects: s.objects.map((o) => (o.id === id ? { ...o, ...clean } : o)), isDirty: true })); },
    commitObjectChange: (id, before, after) => { const cb = normalizeObjectPatch(before); const ca = normalizeObjectPatch(after); if (!patchHasChanges(cb, ca)) return; pushLevel3dCommand({ type: 'update-object', objectId: id, before: cb, after: ca }); set((s) => ({ objects: s.objects.map((o) => (o.id === id ? { ...o, ...ca } : o)), isDirty: true, ...getLevel3dHistoryFlags() })); },
    updateMultiTransformLive: (patches) => set((s) => ({ ...applyBatchItemPatches(s, patches, 'after'), isDirty: true })),
    commitMultiTransform: (patches) => { const changed = patches.filter((p) => patchHasChanges(p.before, p.after)); if (changed.length === 0) return; pushLevel3dCommand({ type: 'batch-update', patches: changed }); set((s) => ({ ...applyBatchItemPatches(s, changed, 'after'), isDirty: true, ...getLevel3dHistoryFlags() })); },
    resetSelectedMorph: () => { const obj = get().objects.find((i) => i.id === get().selectedObjectId); if (!obj || obj.kind === 'custom' || obj.kind === 'terrain') return; get().commitObjectChange(obj.id, { morph: obj.morph ?? { ...DEFAULT_OBJECT_MORPH } }, { morph: { ...DEFAULT_OBJECT_MORPH } }); },
    resetSelectedTerrain: () => { const obj = get().objects.find((i) => i.id === get().selectedObjectId); if (!obj || obj.kind !== 'terrain') return; const res = obj.terrainResolution ?? DEFAULT_TERRAIN_RESOLUTION; get().commitObjectChange(obj.id, { terrainHeights: obj.terrainHeights ? [...obj.terrainHeights] : createFlatTerrainHeights(res) }, { terrainHeights: createFlatTerrainHeights(res) }); },
    resetSelectedTerrainPaint: () => { const obj = get().objects.find((i) => i.id === get().selectedObjectId); if (!obj || obj.kind !== 'terrain') return; clearTerrainPaint(obj.id); get().commitObjectChange(obj.id, { terrainPaintDataUrl: obj.terrainPaintDataUrl ?? null }, { terrainPaintDataUrl: null }); },
    updateLightLive: (id, patch) => { const clean = normalizeLightPatch(patch); set((s) => ({ lights: s.lights.map((l) => (l.id === id ? { ...l, ...clean } : l)), isDirty: true })); },
    commitLightChange: (id, before, after) => { const cb = normalizeLightPatch(before); const ca = normalizeLightPatch(after); if (!patchHasChanges(cb, ca)) return; pushLevel3dCommand({ type: 'update-light', lightId: id, before: cb, after: ca }); set((s) => ({ lights: s.lights.map((l) => (l.id === id ? { ...l, ...ca } : l)), isDirty: true, ...getLevel3dHistoryFlags() })); },
    updateTextLive: (id, patch) => { const clean = normalizeTextPatch(patch); set((s) => ({ texts: s.texts.map((tx) => (tx.id === id ? { ...tx, ...clean } : tx)), isDirty: true })); },
    commitTextChange: (id, before, after) => { const cb = normalizeTextPatch(before); const ca = normalizeTextPatch(after); if (!patchHasChanges(cb, ca)) return; pushLevel3dCommand({ type: 'update-text', textId: id, before: cb, after: ca }); set((s) => ({ texts: s.texts.map((tx) => (tx.id === id ? { ...tx, ...ca } : tx)), isDirty: true, ...getLevel3dHistoryFlags() })); },
    updateSplineLive: (id, patch) => { const clean = normalizeSplinePatch(patch); set((s) => ({ splines: s.splines.map((sp) => (sp.id === id ? { ...sp, ...clean } : sp)), isDirty: true })); },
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
    focusSelected: () => { const s = get(); const bounds = computeSelectionBounds(s.selectedIds, s.objects, s.lights, s.texts, s.splines); set({ cameraRequest: bounds ? { id: ++requestNonce, kind: 'focus', target: bounds.center, radius: bounds.radius } : { id: ++requestNonce, kind: 'preset', preset: 'iso' } }); },
    undo: () => { const cmd = popLevel3dUndo(); if (!cmd) return; set((s) => ({ ...applyLevel3dCommand(s, cmd, 'undo'), selectedSplinePointIndex: null, isDirty: true, ...getLevel3dHistoryFlags() })); },
    redo: () => { const cmd = popLevel3dRedo(); if (!cmd) return; set((s) => ({ ...applyLevel3dCommand(s, cmd, 'redo'), selectedSplinePointIndex: null, isDirty: true, ...getLevel3dHistoryFlags() })); },
  };
});

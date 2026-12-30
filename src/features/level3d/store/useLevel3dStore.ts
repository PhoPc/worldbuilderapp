import { create } from 'zustand';
import { disposeAllCustomAssets, getCustomAssetMeta } from '../customAssets/customAssetRegistry';
import { DEFAULT_OBJECT_MORPH } from '../primitives/meshMorphEngine';
import { computeObjectBoundingRadius, getPrimitiveDefaults, MIN_UV_TILE_SCALE } from '../primitives/primitiveGeometry';
import { createFlatTerrainHeights, DEFAULT_TERRAIN_BRUSH, DEFAULT_TERRAIN_RESOLUTION } from '../primitives/terrainMorphEngine';
import { DEFAULT_ENVIRONMENT_LIGHTING } from '../scene/environmentMath';
import { disposeAllCustom3dFonts, getBuiltIn3dFonts } from '../scene/text3dFontRegistry';
import { disposeAllCustom3dTextures, disposeCustom3dTexture, getBuiltIn3dTextures } from '../textures/texture3dRegistry';
import type {
  CameraMode, CameraRequest, CameraViewPreset, CustomAsset3d, EditorCameraMode,
  EnvironmentLightingState, FontAsset3d, LightKind, MinimapTag, PrimitiveKind, SceneLight3d,
  SceneObject3d, SceneText3d, TerrainBrushState, TextureAsset3d, TransformTool, Vec3,
} from '../types';
import { clearLevel3dHistory, getLevel3dHistoryFlags, popLevel3dRedo, popLevel3dUndo, pushLevel3dCommand } from './level3dHistory';
import {
  applyLevel3dCommand, cloneSceneLight3d, cloneSceneObject3d, cloneVec3,
  normalizeLightPatch, normalizeObjectPatch, patchHasChanges, round3d, safeNumber3d,
} from './level3dStoreHelpers';
import { cloneSceneText3d, createDefaultTextLabel, normalizeTextPatch } from './level3dTextHelpers';

export interface HydrateLevel3dSnapshot {
  projectId: string; projectName: string; objects: SceneObject3d[]; lights: SceneLight3d[];
  texts?: SceneText3d[]; environment: EnvironmentLightingState; textures: TextureAsset3d[];
  fonts?: FontAsset3d[]; customAssets: CustomAsset3d[]; snapEnabled: boolean; stepScale: number; gridVisible: boolean;
}

interface Level3dState {
  projectId: string; projectName: string; isDirty: boolean;
  objects: SceneObject3d[]; selectedObjectId: string | null;
  lights: SceneLight3d[]; selectedLightId: string | null;
  texts: SceneText3d[]; selectedTextId: string | null;
  fonts: FontAsset3d[]; fontRevision: number;
  terrainBrush: TerrainBrushState;
  environment: EnvironmentLightingState;
  textures: TextureAsset3d[]; customAssets: CustomAsset3d[];
  activeTool: TransformTool; snapEnabled: boolean; stepScale: number;
  cameraMode: CameraMode; previousEditorCameraMode: EditorCameraMode; walkSpawnPoint: Vec3 | null;
  gridVisible: boolean; cameraRequest: CameraRequest | null;
  isExport3dModalOpen: boolean; isExportMinimapModalOpen: boolean;
  canUndo: boolean; canRedo: boolean;

  initNewProject: (name: string, id?: string) => void;
  hydrateProject: (snapshot: HydrateLevel3dSnapshot) => void;
  markClean: (projectId?: string, projectName?: string) => void;
  setActiveTool: (tool: TransformTool) => void;
  setTerrainBrush: (patch: Partial<TerrainBrushState>) => void;
  toggleSnap: () => void; setStepScale: (value: number) => void;
  setCameraMode: (mode: EditorCameraMode) => void; toggleCameraMode: () => void;
  enterWalkMode: (spawnPoint: Vec3) => void; exitWalkMode: () => void;
  toggleGrid: () => void; selectObject: (id: string | null) => void;
  selectLight: (id: string | null) => void; selectText: (id: string | null) => void;
  openExport3dModal: () => void; closeExport3dModal: () => void;
  openExportMinimapModal: () => void; closeExportMinimapModal: () => void;
  addPrimitive: (kind: PrimitiveKind, labelPrefix: string) => SceneObject3d;
  addCustomAsset: (asset: CustomAsset3d) => void;
  addCustomObjectInstance: (assetId: string, spawnPos?: Vec3) => SceneObject3d | null;
  addLight: (kind: LightKind, labelPrefix: string) => SceneLight3d;
  addTextLabel: (labelPrefix: string) => SceneText3d;
  duplicateSelected: () => void; deleteSelected: () => void;
  updateObjectLive: (id: string, patch: Partial<SceneObject3d>) => void;
  commitObjectChange: (id: string, before: Partial<SceneObject3d>, after: Partial<SceneObject3d>) => void;
  resetSelectedMorph: () => void; resetSelectedTerrain: () => void;
  updateLightLive: (id: string, patch: Partial<SceneLight3d>) => void;
  commitLightChange: (id: string, before: Partial<SceneLight3d>, after: Partial<SceneLight3d>) => void;
  updateTextLive: (id: string, patch: Partial<SceneText3d>) => void;
  commitTextChange: (id: string, before: Partial<SceneText3d>, after: Partial<SceneText3d>) => void;
  setEnvironment: (patch: Partial<EnvironmentLightingState>, recordUndo?: boolean) => void;
  addCustomTexture: (asset: TextureAsset3d) => void; removeCustomTexture: (id: string) => void;
  addCustomFont: (asset: FontAsset3d) => void;
  applyTextureToSelected: (textureId: string) => void; removeTextureFromSelected: () => void;
  setSelectedTint: (colorHex: string) => void; setSelectedUvTileScale: (value: number) => void;
  setSelectedMinimapTag: (tag: MinimapTag) => void;
  requestCameraPreset: (preset: CameraViewPreset) => void; focusSelected: () => void;
  undo: () => void; redo: () => void;
}

let requestNonce = 0;
const makeId = (p: string) => `${p}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

export const useLevel3dStore = create<Level3dState>((set, get) => {
  const commitObjField = <K extends keyof SceneObject3d>(key: K, value: SceneObject3d[K]) => {
    const obj = get().objects.find((item) => item.id === get().selectedObjectId);
    if (!obj || obj[key] === value) return;
    get().commitObjectChange(obj.id, { [key]: obj[key] }, { [key]: value });
  };
  const pushAndAddObj = (obj: SceneObject3d) => {
    pushLevel3dCommand({ type: 'add-object', object: cloneSceneObject3d(obj), prevSelectedId: get().selectedObjectId });
    set((s) => ({
      objects: [...s.objects, obj], selectedObjectId: obj.id, selectedLightId: null, selectedTextId: null,
      isDirty: true, ...getLevel3dHistoryFlags(),
    }));
  };

  return {
    projectId: makeId('level3d'), projectName: 'Untitled Level', isDirty: false,
    objects: [], selectedObjectId: null, lights: [], selectedLightId: null, texts: [], selectedTextId: null,
    fonts: getBuiltIn3dFonts(), fontRevision: 0,
    terrainBrush: { ...DEFAULT_TERRAIN_BRUSH }, environment: { ...DEFAULT_ENVIRONMENT_LIGHTING },
    textures: getBuiltIn3dTextures(), customAssets: [], activeTool: 'move',
    snapEnabled: true, stepScale: 0.5, cameraMode: 'perspective', previousEditorCameraMode: 'perspective',
    walkSpawnPoint: null, gridVisible: true, cameraRequest: null,
    isExport3dModalOpen: false, isExportMinimapModalOpen: false, canUndo: false, canRedo: false,
    initNewProject: (projectName, id) => {
      disposeAllCustom3dTextures(); disposeAllCustom3dFonts(); disposeAllCustomAssets(); clearLevel3dHistory();
      set((s) => ({
        projectId: id ?? makeId('level3d'), projectName, isDirty: false, objects: [], selectedObjectId: null,
        lights: [], selectedLightId: null, texts: [], selectedTextId: null,
        fonts: getBuiltIn3dFonts(), fontRevision: s.fontRevision + 1,
        terrainBrush: { ...DEFAULT_TERRAIN_BRUSH }, environment: { ...DEFAULT_ENVIRONMENT_LIGHTING },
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
        objects: snapshot.objects, selectedObjectId: null, lights: snapshot.lights, selectedLightId: null,
        texts: snapshot.texts ?? [], selectedTextId: null,
        fonts: snapshot.fonts ?? getBuiltIn3dFonts(), fontRevision: s.fontRevision + 1,
        environment: { ...DEFAULT_ENVIRONMENT_LIGHTING, ...snapshot.environment },
        textures: snapshot.textures, customAssets: snapshot.customAssets, snapEnabled: snapshot.snapEnabled,
        stepScale: snapshot.stepScale, gridVisible: snapshot.gridVisible, cameraMode: 'perspective',
        previousEditorCameraMode: 'perspective', walkSpawnPoint: null, isExport3dModalOpen: false,
        isExportMinimapModalOpen: false, cameraRequest: { id: ++requestNonce, kind: 'preset', preset: 'iso' }, canUndo: false, canRedo: false,
      }));
    },

    markClean: (projectId, projectName) => set((s) => ({ isDirty: false, projectId: projectId ?? s.projectId, projectName: projectName ?? s.projectName })),
    setActiveTool: (activeTool) => set({ activeTool }),
    setTerrainBrush: (patch) => set((s) => ({ terrainBrush: { ...s.terrainBrush, ...patch } })),
    toggleSnap: () => set((s) => ({ snapEnabled: !s.snapEnabled, isDirty: true })),
    setStepScale: (v) => set({ stepScale: Math.max(0.05, Math.min(100, round3d(safeNumber3d(v, 0.5)))), isDirty: true }),
    setCameraMode: (mode) => set({ cameraMode: mode, previousEditorCameraMode: mode }),
    toggleCameraMode: () => set((s) => {
      const next: EditorCameraMode = s.cameraMode === 'perspective' ? 'orthographic' : 'perspective';
      return { cameraMode: next, previousEditorCameraMode: next };
    }),
    enterWalkMode: (spawnPoint) => set((s) => ({
      previousEditorCameraMode: s.cameraMode === 'walk' ? s.previousEditorCameraMode : s.cameraMode,
      cameraMode: 'walk', walkSpawnPoint: cloneVec3(spawnPoint),
    })),
    exitWalkMode: () => set((s) => ({ cameraMode: s.previousEditorCameraMode, walkSpawnPoint: null })),
    toggleGrid: () => set((s) => ({ gridVisible: !s.gridVisible, isDirty: true })),
    selectObject: (selectedObjectId) => set({ selectedObjectId, selectedLightId: null, selectedTextId: null }),
    selectLight: (selectedLightId) => set({ selectedLightId, selectedObjectId: null, selectedTextId: null }),
    selectText: (selectedTextId) => set({ selectedTextId, selectedObjectId: null, selectedLightId: null }),
    openExport3dModal: () => set({ isExport3dModalOpen: true }),
    closeExport3dModal: () => set({ isExport3dModalOpen: false }),
    openExportMinimapModal: () => set({ isExportMinimapModalOpen: true }),
    closeExportMinimapModal: () => set({ isExportMinimapModalOpen: false }),

    addPrimitive: (kind, labelPrefix) => {
      const s = get(); const d = getPrimitiveDefaults(kind);
      const count = s.objects.filter((item) => item.kind === kind).length;
      const isFlat = kind === 'floor' || kind === 'terrain';
      const sameSpot = s.objects.filter((i) => i.kind !== 'floor' && i.kind !== 'terrain' && Math.abs(i.position.x) < 0.2 && Math.abs(i.position.z) < 0.2).length;
      const spawnX = isFlat ? 0 : round3d(sameSpot > 0 ? sameSpot * (s.snapEnabled ? Math.max(s.stepScale, 1) : 1.5) : 0);
      const obj: SceneObject3d = {
        id: makeId('obj'), name: `${labelPrefix} ${count + 1}`, kind,
        position: { x: spawnX, y: d.baseY, z: 0 }, scale: cloneVec3(d.scale), rotation: { x: 0, y: 0, z: 0 },
        textureId: d.textureId ?? null, colorTint: '#ffffff', uvTileScale: kind === 'terrain' ? 4 : 2, minimapTag: d.minimapTag,
        ...(kind === 'terrain' ? { terrainResolution: DEFAULT_TERRAIN_RESOLUTION, terrainHeights: createFlatTerrainHeights(DEFAULT_TERRAIN_RESOLUTION) } : {}),
      };
      pushAndAddObj(obj); return obj;
    },

    addCustomAsset: (asset) => set((s) => ({ customAssets: [...s.customAssets, asset], isDirty: true })),
    addCustomObjectInstance: (assetId, spawnPos) => {
      const s = get(); const asset = s.customAssets.find((i) => i.id === assetId) ?? getCustomAssetMeta(assetId);
      if (!asset) return null;
      const count = s.objects.filter((i) => i.customAssetId === assetId).length;
      const sameSpot = s.objects.filter((i) => i.kind !== 'floor' && i.kind !== 'terrain' && Math.abs(i.position.x) < 0.4 && Math.abs(i.position.z) < 0.4).length;
      const off = Math.max(asset.baseSize.x * 0.65, s.snapEnabled ? Math.max(s.stepScale, 1) : 1.5);
      const obj: SceneObject3d = {
        id: makeId('obj'), name: `${asset.name} ${count + 1}`, kind: 'custom', customAssetId: assetId,
        position: spawnPos ? { x: round3d(spawnPos.x), y: 0, z: round3d(spawnPos.z) } : { x: round3d(sameSpot > 0 ? sameSpot * off : 0), y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 }, rotation: { x: 0, y: 0, z: 0 }, textureId: null, colorTint: '#ffffff', uvTileScale: 2, minimapTag: 'custom',
      };
      pushAndAddObj(obj); return obj;
    },

    addLight: (kind, labelPrefix) => {
      const s = get(); const count = s.lights.filter((l) => l.kind === kind).length;
      const light: SceneLight3d = {
        id: makeId('light'), name: `${labelPrefix} ${count + 1}`, kind,
        position: { x: round3d(count * 1.5), y: kind === 'spot' ? 4 : 2.6, z: 0 }, rotation: { x: 0, y: 0, z: 0 },
        color: kind === 'spot' ? '#fff4d6' : '#ffe4b5', intensity: kind === 'spot' ? 28 : 14,
        distance: kind === 'spot' ? 24 : 16, castShadow: true, angleDeg: 35, penumbra: 0.45,
      };
      pushLevel3dCommand({ type: 'add-light', light: cloneSceneLight3d(light), prevSelectedLightId: s.selectedLightId });
      set({ lights: [...s.lights, light], selectedLightId: light.id, selectedObjectId: null, selectedTextId: null, isDirty: true, ...getLevel3dHistoryFlags() });
      return light;
    },

    addTextLabel: (labelPrefix) => {
      const s = get(); const count = s.texts.length;
      const item = createDefaultTextLabel(makeId('txt'), `${labelPrefix} ${count + 1}`, count);
      pushLevel3dCommand({ type: 'add-text', text: cloneSceneText3d(item), prevSelectedTextId: s.selectedTextId });
      set({ texts: [...s.texts, item], selectedTextId: item.id, selectedObjectId: null, selectedLightId: null, isDirty: true, ...getLevel3dHistoryFlags() });
      return item;
    },

    duplicateSelected: () => {
      const s = get(); const off = s.snapEnabled ? Math.max(s.stepScale, 0.5) : 1;
      const srcObj = s.objects.find((i) => i.id === s.selectedObjectId);
      if (srcObj) { pushAndAddObj({ ...cloneSceneObject3d(srcObj), id: makeId('obj'), name: `${srcObj.name} Copy`, position: { x: round3d(srcObj.position.x + off), y: srcObj.position.y, z: srcObj.position.z } }); return; }
      const srcLight = s.lights.find((i) => i.id === s.selectedLightId);
      if (srcLight) {
        const clone: SceneLight3d = { ...cloneSceneLight3d(srcLight), id: makeId('light'), name: `${srcLight.name} Copy`, position: { x: round3d(srcLight.position.x + off), y: srcLight.position.y, z: srcLight.position.z } };
        pushLevel3dCommand({ type: 'add-light', light: cloneSceneLight3d(clone), prevSelectedLightId: s.selectedLightId });
        set({ lights: [...s.lights, clone], selectedLightId: clone.id, selectedObjectId: null, selectedTextId: null, isDirty: true, ...getLevel3dHistoryFlags() });
        return;
      }
      const srcText = s.texts.find((i) => i.id === s.selectedTextId);
      if (srcText) {
        const clone: SceneText3d = { ...cloneSceneText3d(srcText), id: makeId('txt'), name: `${srcText.name} Copy`, position: { x: round3d(srcText.position.x + off), y: srcText.position.y, z: srcText.position.z } };
        pushLevel3dCommand({ type: 'add-text', text: cloneSceneText3d(clone), prevSelectedTextId: s.selectedTextId });
        set({ texts: [...s.texts, clone], selectedTextId: clone.id, selectedObjectId: null, selectedLightId: null, isDirty: true, ...getLevel3dHistoryFlags() });
      }
    },

    deleteSelected: () => {
      const s = get();
      if (s.selectedObjectId) {
        const idx = s.objects.findIndex((i) => i.id === s.selectedObjectId); const t = s.objects[idx]; if (!t || idx < 0) return;
        pushLevel3dCommand({ type: 'remove-object', object: cloneSceneObject3d(t), index: idx, prevSelectedId: s.selectedObjectId });
        set({ objects: s.objects.filter((i) => i.id !== t.id), selectedObjectId: null, isDirty: true, ...getLevel3dHistoryFlags() });
      } else if (s.selectedLightId) {
        const idx = s.lights.findIndex((i) => i.id === s.selectedLightId); const l = s.lights[idx]; if (!l || idx < 0) return;
        pushLevel3dCommand({ type: 'remove-light', light: cloneSceneLight3d(l), index: idx, prevSelectedLightId: s.selectedLightId });
        set({ lights: s.lights.filter((i) => i.id !== l.id), selectedLightId: null, isDirty: true, ...getLevel3dHistoryFlags() });
      } else if (s.selectedTextId) {
        const idx = s.texts.findIndex((i) => i.id === s.selectedTextId); const tx = s.texts[idx]; if (!tx || idx < 0) return;
        pushLevel3dCommand({ type: 'remove-text', text: cloneSceneText3d(tx), index: idx, prevSelectedTextId: s.selectedTextId });
        set({ texts: s.texts.filter((i) => i.id !== tx.id), selectedTextId: null, isDirty: true, ...getLevel3dHistoryFlags() });
      }
    },

    updateObjectLive: (id, patch) => { const clean = normalizeObjectPatch(patch); set((s) => ({ objects: s.objects.map((o) => (o.id === id ? { ...o, ...clean } : o)), isDirty: true })); },
    commitObjectChange: (id, before, after) => {
      const cb = normalizeObjectPatch(before); const ca = normalizeObjectPatch(after); if (!patchHasChanges(cb, ca)) return;
      pushLevel3dCommand({ type: 'update-object', objectId: id, before: cb, after: ca });
      set((s) => ({ objects: s.objects.map((o) => (o.id === id ? { ...o, ...ca } : o)), isDirty: true, ...getLevel3dHistoryFlags() }));
    },
    resetSelectedMorph: () => {
      const obj = get().objects.find((i) => i.id === get().selectedObjectId); if (!obj || obj.kind === 'custom' || obj.kind === 'terrain') return;
      get().commitObjectChange(obj.id, { morph: obj.morph ?? { ...DEFAULT_OBJECT_MORPH } }, { morph: { ...DEFAULT_OBJECT_MORPH } });
    },
    resetSelectedTerrain: () => {
      const obj = get().objects.find((i) => i.id === get().selectedObjectId); if (!obj || obj.kind !== 'terrain') return;
      const res = obj.terrainResolution ?? DEFAULT_TERRAIN_RESOLUTION;
      get().commitObjectChange(obj.id, { terrainHeights: obj.terrainHeights ? [...obj.terrainHeights] : createFlatTerrainHeights(res) }, { terrainHeights: createFlatTerrainHeights(res) });
    },
    updateLightLive: (id, patch) => { const clean = normalizeLightPatch(patch); set((s) => ({ lights: s.lights.map((l) => (l.id === id ? { ...l, ...clean } : l)), isDirty: true })); },
    commitLightChange: (id, before, after) => {
      const cb = normalizeLightPatch(before); const ca = normalizeLightPatch(after); if (!patchHasChanges(cb, ca)) return;
      pushLevel3dCommand({ type: 'update-light', lightId: id, before: cb, after: ca });
      set((s) => ({ lights: s.lights.map((l) => (l.id === id ? { ...l, ...ca } : l)), isDirty: true, ...getLevel3dHistoryFlags() }));
    },
    updateTextLive: (id, patch) => { const clean = normalizeTextPatch(patch); set((s) => ({ texts: s.texts.map((tx) => (tx.id === id ? { ...tx, ...clean } : tx)), isDirty: true })); },
    commitTextChange: (id, before, after) => {
      const cb = normalizeTextPatch(before); const ca = normalizeTextPatch(after); if (!patchHasChanges(cb, ca)) return;
      pushLevel3dCommand({ type: 'update-text', textId: id, before: cb, after: ca });
      set((s) => ({ texts: s.texts.map((tx) => (tx.id === id ? { ...tx, ...ca } : tx)), isDirty: true, ...getLevel3dHistoryFlags() }));
    },
    setEnvironment: (patch, recordUndo = false) => {
      const before = { ...get().environment }; const after = { ...before, ...patch }; if (!patchHasChanges(before, after)) return;
      if (recordUndo) pushLevel3dCommand({ type: 'update-environment', before, after });
      set({ environment: after, isDirty: true, ...(recordUndo ? getLevel3dHistoryFlags() : {}) });
    },
    addCustomTexture: (asset) => { set((s) => ({ textures: [...s.textures, asset], isDirty: true })); if (get().selectedObjectId) get().applyTextureToSelected(asset.id); },
    addCustomFont: (asset) => set((s) => ({ fonts: [...s.fonts, asset], fontRevision: s.fontRevision + 1, isDirty: true })),
    removeCustomTexture: (id) => {
      disposeCustom3dTexture(id);
      set((s) => ({ textures: s.textures.filter((t) => t.id !== id || t.builtIn), objects: s.objects.map((o) => (o.textureId === id ? { ...o, textureId: null } : o)), isDirty: true }));
    },
    applyTextureToSelected: (textureId) => commitObjField('textureId', textureId),
    removeTextureFromSelected: () => commitObjField('textureId', null),
    setSelectedTint: (colorHex) => commitObjField('colorTint', colorHex),
    setSelectedUvTileScale: (v) => commitObjField('uvTileScale', Math.max(MIN_UV_TILE_SCALE, round3d(safeNumber3d(v, 2)))),
    setSelectedMinimapTag: (tag) => commitObjField('minimapTag', tag),
    requestCameraPreset: (preset) => set({ cameraRequest: { id: ++requestNonce, kind: 'preset', preset } }),
    focusSelected: () => {
      const s = get();
      const obj = s.objects.find((i) => i.id === s.selectedObjectId);
      if (obj) { set({ cameraRequest: { id: ++requestNonce, kind: 'focus', target: cloneVec3(obj.position), radius: computeObjectBoundingRadius(obj.kind, obj.scale, obj.kind === 'custom' ? getCustomAssetMeta(obj.customAssetId)?.baseSize : undefined) } }); return; }
      const light = s.lights.find((i) => i.id === s.selectedLightId);
      if (light) { set({ cameraRequest: { id: ++requestNonce, kind: 'focus', target: cloneVec3(light.position), radius: 1.5 } }); return; }
      const txt = s.texts.find((i) => i.id === s.selectedTextId);
      if (txt) { set({ cameraRequest: { id: ++requestNonce, kind: 'focus', target: cloneVec3(txt.position), radius: 1.8 } }); return; }
      set({ cameraRequest: { id: ++requestNonce, kind: 'preset', preset: 'iso' } });
    },
    undo: () => { const cmd = popLevel3dUndo(); if (!cmd) return; set((s) => ({ ...applyLevel3dCommand(s, cmd, 'undo'), isDirty: true, ...getLevel3dHistoryFlags() })); },
    redo: () => { const cmd = popLevel3dRedo(); if (!cmd) return; set((s) => ({ ...applyLevel3dCommand(s, cmd, 'redo'), isDirty: true, ...getLevel3dHistoryFlags() })); },
  };
});

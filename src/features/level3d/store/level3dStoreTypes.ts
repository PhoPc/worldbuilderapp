import type { Prefab3d } from '../prefabs/prefabStorage';
import type {
  CameraMode,
  CameraRequest,
  CameraViewPreset,
  CustomAsset3d,
  EditorCameraMode,
  EnvironmentLightingState,
  FontAsset3d,
  Level3dGroup,
  LightKind,
  MinimapTag,
  PrimitiveKind,
  SceneLight3d,
  SceneObject3d,
  SceneText3d,
  TerrainBrushState,
  TerrainPaintBrushState,
  TerrainToolTab,
  TextureAsset3d,
  TransformTool,
  Vec3,
} from '../types';
import type { BatchItemPatch } from './level3dHistory';

export interface HydrateLevel3dSnapshot {
  projectId: string;
  projectName: string;
  objects: SceneObject3d[];
  lights: SceneLight3d[];
  texts?: SceneText3d[];
  groups?: Level3dGroup[];
  environment: EnvironmentLightingState;
  textures: TextureAsset3d[];
  fonts?: FontAsset3d[];
  customAssets: CustomAsset3d[];
  snapEnabled: boolean;
  stepScale: number;
  gridVisible: boolean;
}

export interface Level3dState {
  projectId: string;
  projectName: string;
  isDirty: boolean;
  objects: SceneObject3d[];
  selectedObjectId: string | null;
  lights: SceneLight3d[];
  selectedLightId: string | null;
  texts: SceneText3d[];
  selectedTextId: string | null;
  groups: Level3dGroup[];
  selectedIds: string[];
  selectedId: string | null;
  fonts: FontAsset3d[];
  fontRevision: number;
  terrainToolTab: TerrainToolTab;
  terrainBrush: TerrainBrushState;
  terrainPaintBrush: TerrainPaintBrushState;
  environment: EnvironmentLightingState;
  textures: TextureAsset3d[];
  customAssets: CustomAsset3d[];
  activeTool: TransformTool;
  snapEnabled: boolean;
  stepScale: number;
  cameraMode: CameraMode;
  previousEditorCameraMode: EditorCameraMode;
  walkSpawnPoint: Vec3 | null;
  gridVisible: boolean;
  cameraRequest: CameraRequest | null;
  isExport3dModalOpen: boolean;
  isExportMinimapModalOpen: boolean;
  canUndo: boolean;
  canRedo: boolean;

  initNewProject: (name: string, id?: string) => void;
  hydrateProject: (snapshot: HydrateLevel3dSnapshot) => void;
  markClean: (projectId?: string, projectName?: string) => void;
  setActiveTool: (tool: TransformTool) => void;
  setTerrainToolTab: (tab: TerrainToolTab) => void;
  setTerrainBrush: (patch: Partial<TerrainBrushState>) => void;
  setTerrainPaintBrush: (patch: Partial<TerrainPaintBrushState>) => void;
  toggleSnap: () => void;
  setStepScale: (value: number) => void;
  setCameraMode: (mode: EditorCameraMode) => void;
  toggleCameraMode: () => void;
  enterWalkMode: (spawnPoint: Vec3) => void;
  exitWalkMode: () => void;
  toggleGrid: () => void;
  selectObject: (id: string | null) => void;
  selectLight: (id: string | null) => void;
  selectText: (id: string | null) => void;
  toggleSelectItem: (id: string, additive?: boolean) => void;
  selectGroup: (groupId: string, additive?: boolean) => void;
  clearSelection: () => void;
  toggleItemHidden: (id: string) => void;
  toggleItemLocked: (id: string) => void;
  setSelectionHidden: (hidden: boolean) => void;
  setSelectionLocked: (locked: boolean) => void;
  toggleGroupHidden: (groupId: string) => void;
  toggleGroupLocked: (groupId: string) => void;
  toggleGroupCollapsed: (groupId: string) => void;
  createGroupFromSelection: (defaultName?: string) => void;
  ungroupSelection: () => void;
  renameGroup: (groupId: string, name: string) => void;
  renameItem: (id: string, name: string) => void;
  openExport3dModal: () => void;
  closeExport3dModal: () => void;
  openExportMinimapModal: () => void;
  closeExportMinimapModal: () => void;
  addPrimitive: (kind: PrimitiveKind, labelPrefix: string, spawnPos?: Vec3) => SceneObject3d;
  addCustomAsset: (asset: CustomAsset3d) => void;
  addCustomObjectInstance: (assetId: string, spawnPos?: Vec3) => SceneObject3d | null;
  addLight: (kind: LightKind, labelPrefix: string, spawnPos?: Vec3) => SceneLight3d;
  addTextLabel: (labelPrefix: string, spawnPos?: Vec3) => SceneText3d;
  spawnPrefab: (prefab: Prefab3d, spawnPos?: Vec3) => { missingAssets: string[] };
  duplicateSelected: () => void;
  deleteSelected: () => void;
  updateObjectLive: (id: string, patch: Partial<SceneObject3d>) => void;
  commitObjectChange: (id: string, before: Partial<SceneObject3d>, after: Partial<SceneObject3d>) => void;
  updateMultiTransformLive: (patches: readonly BatchItemPatch[]) => void;
  commitMultiTransform: (patches: readonly BatchItemPatch[]) => void;
  resetSelectedMorph: () => void;
  resetSelectedTerrain: () => void;
  resetSelectedTerrainPaint: () => void;
  updateLightLive: (id: string, patch: Partial<SceneLight3d>) => void;
  commitLightChange: (id: string, before: Partial<SceneLight3d>, after: Partial<SceneLight3d>) => void;
  updateTextLive: (id: string, patch: Partial<SceneText3d>) => void;
  commitTextChange: (id: string, before: Partial<SceneText3d>, after: Partial<SceneText3d>) => void;
  setEnvironment: (patch: Partial<EnvironmentLightingState>, recordUndo?: boolean) => void;
  addCustomTexture: (asset: TextureAsset3d) => void;
  removeCustomTexture: (id: string) => void;
  addCustomFont: (asset: FontAsset3d) => void;
  applyTextureToSelected: (textureId: string) => void;
  removeTextureFromSelected: () => void;
  setSelectedTint: (colorHex: string) => void;
  setSelectedUvTileScale: (value: number) => void;
  setSelectedMinimapTag: (tag: MinimapTag) => void;
  requestCameraPreset: (preset: CameraViewPreset) => void;
  focusSelected: () => void;
  undo: () => void;
  redo: () => void;
}

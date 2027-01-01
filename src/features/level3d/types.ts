export type TransformTool = 'select' | 'move' | 'rotate' | 'scale' | 'morph' | 'spline' | 'scatter' | 'marker' | 'ruler';

export type EditorCameraMode = 'perspective' | 'orthographic' | 'free';

export type CameraMode = EditorCameraMode | 'walk';

export type CameraViewPreset = 'top' | 'bottom' | 'front' | 'back' | 'left' | 'right' | 'iso';

export type PrimitiveKind = 'cube' | 'cylinder' | 'sphere' | 'prism' | 'floor' | 'terrain';

export type SceneObjectKind = PrimitiveKind | 'custom';

export type SceneItemKind = 'object' | 'light' | 'text' | 'spline' | 'scatter' | 'marker';

export type CsgOperation = 'none' | 'subtract';

export type CutoutPresetKind = 'door' | 'window';

export type SplineMode = 'road' | 'wall' | 'fence';

export interface Level3dGroup {
  id: string;
  name: string;
  collapsed?: boolean;
  hidden?: boolean;
  locked?: boolean;
}

export type MinimapTag = 'wall' | 'cover' | 'floor' | 'door' | 'ceiling' | 'custom';

export type LightKind = 'point' | 'spot';

export type TerrainSculptMode = 'raise' | 'lower' | 'smooth' | 'flatten' | 'noise';

export type TerrainToolTab = 'sculpt' | 'paint';

export interface TerrainPaintBrushState {
  color: string;
  erase: boolean;
  radius: number; // meters
  strength: number; // 0..100
  falloff: number; // 0..100
}

export type LightFlickerMode = 'candle' | 'fluorescent' | 'pulse' | 'faulty';

export interface LightFlickerConfig {
  enabled: boolean;
  mode: LightFlickerMode;
  speed: number; // 0.2..10
  intensity: number; // 0..100 (%)
}

export type TextOrientationMode = 'world' | 'billboard';

export interface FontAsset3d {
  id: string;
  label: string;
  family: string;
  builtIn: boolean;
  fileName?: string;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface ObjectMorphParams {
  taper: number; // -100..100
  bend: number; // -180..180 deg
  bendAxis: 'x' | 'z';
  twist: number; // -180..180 deg
  shearX: number; // -100..100
  shearZ: number; // -100..100
  bulge: number; // -100..100
}

export interface TerrainBrushState {
  mode: TerrainSculptMode;
  radius: number; // meters
  strength: number; // 0..100
  falloff: number; // 0..100
}

export interface CustomAsset3d {
  id: string;
  name: string;
  format: 'glb' | 'gltf' | 'obj';
  previewUrl: string;
  baseSize: Vec3;
}

export interface SceneObject3d {
  id: string;
  name: string;
  kind: SceneObjectKind;
  customAssetId?: string | null;
  position: Vec3;
  scale: Vec3;
  rotation: Vec3;
  textureId: string | null;
  colorTint: string;
  uvTileScale: number;
  minimapTag: MinimapTag;
  morph?: ObjectMorphParams;
  terrainResolution?: number;
  terrainHeights?: number[];
  terrainPaintDataUrl?: string | null;
  csgOperation?: CsgOperation;
  hidden?: boolean;
  locked?: boolean;
  groupId?: string | null;
}

export interface SceneSpline3d {
  id: string;
  name: string;
  mode: SplineMode;
  points: Vec3[];
  closed: boolean;
  smooth: boolean;
  width: number;
  height: number;
  segmentsPerSpan: number;
  conformToTerrain: boolean;
  color: string;
  textureId: string | null;
  uvTile: [number, number];
  hidden?: boolean;
  locked?: boolean;
  groupId?: string | null;
}

export interface SceneLight3d {
  id: string;
  name: string;
  kind: LightKind;
  position: Vec3;
  rotation: Vec3;
  color: string;
  intensity: number;
  distance: number;
  castShadow: boolean;
  angleDeg: number;
  penumbra: number;
  flicker?: LightFlickerConfig;
  hidden?: boolean;
  locked?: boolean;
  groupId?: string | null;
}

export interface SceneText3d {
  id: string;
  name: string;
  text: string;
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
  fontSize: number;
  fontFamily?: string;
  fontWeight?: 'normal' | 'bold';
  color: string;
  bgColor: string;
  showBackground: boolean;
  outlineColor: string;
  showOutline?: boolean;
  orientation: TextOrientationMode;
  showOnMinimap: boolean;
  showInWalk: boolean;
  hidden?: boolean;
  locked?: boolean;
  groupId?: string | null;
}

export type FogMode = 'none' | 'linear' | 'exp2';

export interface EnvironmentLightingState {
  timeOfDay: number;
  sunAzimuthDeg: number;
  sunElevationDeg: number;
  useManualElevation: boolean;
  shadowsEnabled: boolean;
  fogMode?: FogMode;
  fogColor?: string;
  fogNear?: number;
  fogFar?: number;
  fogDensity?: number;
  exposure?: number;
  bloomEnabled?: boolean;
  bloomStrength?: number;
  bloomThreshold?: number;
  bloomRadius?: number;
}

export interface TextureAsset3d {
  id: string;
  name: string;
  previewUrl: string;
  builtIn: boolean;
}

export type CameraRequest =
  | { id: number; kind: 'preset'; preset: CameraViewPreset }
  | { id: number; kind: 'focus'; target: Vec3; radius: number };

export type {
  ScatterBrushMode,
  ScatterBrushState,
  ScatterInstance3d,
  ScatterPresetKind,
  ScatterSourceType,
  SceneScatter3d,
} from './scatter/scatterTypes';

export type {
  CoverHeight,
  CoverMarker3d,
  CoverSide,
  MarkerDrawMode,
  MarkerKind,
  PatrolMarker3d,
  RulerMetrics,
  SceneMarker3d,
  SpawnMarker3d,
  SpawnRole,
  TriggerMarker3d,
} from './markers/markerTypes';

export type { IsoPitchDeg, WalkCameraMode } from './walk/walkTypes';

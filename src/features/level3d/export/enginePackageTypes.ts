export type TargetGameEngine = 'godot4' | 'unity' | 'generic';

export type EnginePackageMinimapStyle = 'shaded' | 'tactical';

export interface GlbExportOptions {
  addGodotCollisionSuffixes?: boolean;
}

export interface EnginePackageOptions {
  targetEngine: TargetGameEngine;
  baseName: string;
  addGodotCollisionSuffixes: boolean;
  includeMinimap: boolean;
  minimapStyle: EnginePackageMinimapStyle;
  includeLoaderScript: boolean;
}

/**
 * All 3D vectors are serialized as { x, y, z } objects so Unity's built-in
 * JsonUtility.FromJson works cleanly without external packages (e.g. Newtonsoft).
 */
export interface MetadataVec3 {
  x: number;
  y: number;
  z: number;
}

export interface MetadataFog {
  mode: 'none' | 'linear' | 'exp2';
  color: string;
  near: number;
  far: number;
  density: number;
}

export interface MetadataBloom {
  enabled: boolean;
  strength: number;
  threshold: number;
  radius: number;
}

export interface MetadataEnvironment {
  timeOfDay: number;
  sunAzimuthDeg: number;
  sunElevationDeg: number;
  shadowsEnabled: boolean;
  skyColor: string;
  sunColor: string;
  sunIntensity: number;
  sunPosition: MetadataVec3;
  sunDirection: MetadataVec3;
  fog: MetadataFog;
  exposure: number;
  bloom: MetadataBloom;
}

export interface MetadataFlicker {
  enabled: boolean;
  mode: 'candle' | 'fluorescent' | 'pulse' | 'faulty';
  speed: number;
  intensity: number;
}

export interface MetadataLight {
  id: string;
  name: string;
  kind: 'point' | 'spot';
  position: MetadataVec3;
  rotation: MetadataVec3;
  direction: MetadataVec3;
  color: string;
  intensity: number;
  distance: number;
  castShadow: boolean;
  angleDeg: number;
  penumbra: number;
  flicker: MetadataFlicker;
}

/**
 * Flat [Serializable] marker record covering spawn, trigger, cover, and patrol.
 */
export interface MetadataMarker {
  id: string;
  name: string;
  kind: 'spawn' | 'trigger' | 'cover' | 'patrol';
  tag: string;
  color: string;
  notes: string;
  position: MetadataVec3;
  rotation: MetadataVec3;
  scale: MetadataVec3;
  rotationY: number;
  role: string;
  eventTag: string;
  triggerOnce: boolean;
  points: MetadataVec3[];
  coverHeight: string;
  coverHeightMeters: number;
  side: string;
  closed: boolean;
  waitSeconds: number;
  moveSpeed: number;
}

export interface MetadataText {
  id: string;
  name: string;
  text: string;
  position: MetadataVec3;
  rotation: MetadataVec3;
  scale: MetadataVec3;
  fontSize: number;
  color: string;
  orientation: 'world' | 'billboard';
}

export interface MetadataObject {
  id: string;
  name: string;
  kind: string;
  position: MetadataVec3;
  rotation: MetadataVec3;
  scale: MetadataVec3;
  minimapTag: string;
}

export interface MetadataMinimap {
  enabled: boolean;
  fileName: string;
  projection: 'top-down-ortho';
  worldMinX: number;
  worldMaxX: number;
  worldMinZ: number;
  worldMaxZ: number;
  imageWidth: number;
  imageHeight: number;
  pixelsPerMeterX: number;
  pixelsPerMeterZ: number;
}

export interface LevelMetadataV2 {
  schemaVersion: 2;
  exporter: 'WorldBuilder Studio';
  targetEngine: TargetGameEngine;
  projectName: string;
  exportedAt: string;
  coordinateSystem: {
    rightHanded: true;
    upAxis: 'Y';
    metersPerUnit: 1;
  };
  environment: MetadataEnvironment;
  lights: MetadataLight[];
  markers: MetadataMarker[];
  texts: MetadataText[];
  objects: MetadataObject[];
  minimap: MetadataMinimap;
}

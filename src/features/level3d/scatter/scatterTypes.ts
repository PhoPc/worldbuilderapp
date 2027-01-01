import type { Vec3 } from '../types';

export const MAX_SCATTER_INSTANCES = 2000;

export type ScatterPresetKind = 'pine' | 'tree' | 'rock' | 'bush' | 'grass';
export type ScatterSourceType = 'preset' | 'custom';
export type ScatterBrushMode = 'paint' | 'erase';

export interface ScatterInstance3d {
  id: string;
  position: Vec3;
  rotationY: number;
  scale: number;
  tiltX: number;
  tiltZ: number;
}

export interface SceneScatter3d {
  id: string;
  name: string;
  sourceType: ScatterSourceType;
  presetKind?: ScatterPresetKind;
  customAssetId?: string | null;
  instances: ScatterInstance3d[];
  colorTint: string;
  enableCollision: boolean;
  hidden?: boolean;
  locked?: boolean;
  groupId?: string | null;
}

export interface ScatterBrushState {
  mode: ScatterBrushMode;
  sourceType: ScatterSourceType;
  presetKind: ScatterPresetKind;
  customAssetId: string | null;
  radius: number;
  density: number;
  minSpacing: number;
  minScale: number;
  maxScale: number;
  randomRotationY: boolean;
  alignNormal: boolean;
  maxSlopeDeg: number;
  colorTint: string;
  enableCollision: boolean;
}

export const DEFAULT_SCATTER_BRUSH: ScatterBrushState = {
  mode: 'paint',
  sourceType: 'preset',
  presetKind: 'pine',
  customAssetId: null,
  radius: 4.0,
  density: 4,
  minSpacing: 1.6,
  minScale: 0.85,
  maxScale: 1.25,
  randomRotationY: true,
  alignNormal: false,
  maxSlopeDeg: 40,
  colorTint: '#ffffff',
  enableCollision: true,
};

export function getDefaultCollisionForSource(
  sourceType: ScatterSourceType,
  presetKind?: ScatterPresetKind,
): boolean {
  if (sourceType === 'custom') return true;
  return presetKind !== 'bush' && presetKind !== 'grass';
}

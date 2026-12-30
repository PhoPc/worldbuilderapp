import { DEFAULT_OBJECT_MORPH } from '../primitives/meshMorphEngine';
import { DEFAULT_3D_FONT_FAMILY } from '../scene/text3dFontRegistry';
import type { ObjectMorphParams, SceneText3d } from '../types';
import { cloneVec3, round3d, safeNumber3d } from './level3dStoreHelpers';

export function createDefaultTextLabel(id: string, name: string, index: number): SceneText3d {
  return {
    id,
    name,
    text: name,
    position: { x: round3d(index * 0.8), y: 2.5, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
    scale: { x: 1, y: 1, z: 1 },
    fontSize: 28,
    fontFamily: DEFAULT_3D_FONT_FAMILY,
    fontWeight: 'bold',
    color: '#ffffff',
    bgColor: '#0f172a',
    showBackground: true,
    outlineColor: '#38bdf8',
    showOutline: true,
    orientation: 'billboard',
    showOnMinimap: true,
    showInWalk: true,
  };
}

export function cloneSceneText3d(item: SceneText3d): SceneText3d {
  return {
    ...item,
    position: cloneVec3(item.position),
    rotation: cloneVec3(item.rotation),
    scale: cloneVec3(item.scale),
  };
}

export function normalizeTextPatch(patch: Partial<SceneText3d>): Partial<SceneText3d> {
  const next: Partial<SceneText3d> = { ...patch };
  if (patch.position) {
    next.position = {
      x: round3d(safeNumber3d(patch.position.x, 0)),
      y: round3d(safeNumber3d(patch.position.y, 2)),
      z: round3d(safeNumber3d(patch.position.z, 0)),
    };
  }
  if (patch.rotation) {
    next.rotation = {
      x: round3d(safeNumber3d(patch.rotation.x, 0)),
      y: round3d(safeNumber3d(patch.rotation.y, 0)),
      z: round3d(safeNumber3d(patch.rotation.z, 0)),
    };
  }
  if (patch.scale) {
    next.scale = {
      x: Math.max(0.05, round3d(safeNumber3d(patch.scale.x, 1))),
      y: Math.max(0.05, round3d(safeNumber3d(patch.scale.y, 1))),
      z: Math.max(0.05, round3d(safeNumber3d(patch.scale.z, 1))),
    };
  }
  if (patch.fontSize !== undefined) {
    next.fontSize = Math.max(12, Math.min(64, Math.round(safeNumber3d(patch.fontSize, 28))));
  }
  return next;
}

export function cloneMorphParams(morph?: ObjectMorphParams): ObjectMorphParams | undefined {
  if (!morph) return undefined;
  return { ...DEFAULT_OBJECT_MORPH, ...morph };
}

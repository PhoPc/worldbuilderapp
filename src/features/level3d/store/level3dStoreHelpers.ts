import { clampVec3Scale, MIN_UV_TILE_SCALE } from '../primitives/primitiveGeometry';
import type { EnvironmentLightingState, SceneLight3d, SceneObject3d, SceneText3d, Vec3 } from '../types';
import type { Level3dCommand } from './level3dHistory';
import { cloneMorphParams, cloneSceneText3d, normalizeTextPatch } from './level3dTextHelpers';

export function safeNumber3d(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

export function round3d(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function cloneVec3(v: Vec3): Vec3 {
  return { x: v.x, y: v.y, z: v.z };
}

export function cloneSceneObject3d(obj: SceneObject3d): SceneObject3d {
  return {
    ...obj,
    position: cloneVec3(obj.position),
    scale: cloneVec3(obj.scale),
    rotation: cloneVec3(obj.rotation),
    morph: cloneMorphParams(obj.morph),
    terrainHeights: obj.terrainHeights ? [...obj.terrainHeights] : undefined,
    ...(obj.terrainPaintDataUrl !== undefined ? { terrainPaintDataUrl: obj.terrainPaintDataUrl } : {}),
  };
}

export function cloneSceneLight3d(light: SceneLight3d): SceneLight3d {
  return {
    ...light,
    position: cloneVec3(light.position),
    rotation: cloneVec3(light.rotation),
    flicker: light.flicker ? { ...light.flicker } : undefined,
  };
}

export function normalizeObjectPatch(patch: Partial<SceneObject3d>): Partial<SceneObject3d> {
  const next: Partial<SceneObject3d> = { ...patch };
  if (patch.position) {
    next.position = {
      x: round3d(safeNumber3d(patch.position.x, 0)),
      y: round3d(safeNumber3d(patch.position.y, 0)),
      z: round3d(safeNumber3d(patch.position.z, 0)),
    };
  }
  if (patch.scale) next.scale = clampVec3Scale(patch.scale);
  if (patch.rotation) {
    next.rotation = {
      x: round3d(safeNumber3d(patch.rotation.x, 0)),
      y: round3d(safeNumber3d(patch.rotation.y, 0)),
      z: round3d(safeNumber3d(patch.rotation.z, 0)),
    };
  }
  if (patch.uvTileScale !== undefined) {
    next.uvTileScale = Math.max(MIN_UV_TILE_SCALE, round3d(safeNumber3d(patch.uvTileScale, 2)));
  }
  return next;
}

export function normalizeLightPatch(patch: Partial<SceneLight3d>): Partial<SceneLight3d> {
  const next: Partial<SceneLight3d> = { ...patch };
  if (patch.position) {
    next.position = {
      x: round3d(safeNumber3d(patch.position.x, 0)),
      y: round3d(safeNumber3d(patch.position.y, 0)),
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
  if (patch.intensity !== undefined) {
    next.intensity = Math.max(0, Math.min(80, round3d(safeNumber3d(patch.intensity, 12))));
  }
  if (patch.distance !== undefined) {
    next.distance = Math.max(0, Math.min(120, round3d(safeNumber3d(patch.distance, 18))));
  }
  if (patch.angleDeg !== undefined) {
    next.angleDeg = Math.max(5, Math.min(80, round3d(safeNumber3d(patch.angleDeg, 35))));
  }
  if (patch.penumbra !== undefined) {
    next.penumbra = Math.max(0, Math.min(1, round3d(safeNumber3d(patch.penumbra, 0.4))));
  }
  if (patch.flicker) {
    next.flicker = {
      enabled: Boolean(patch.flicker.enabled),
      mode: patch.flicker.mode,
      speed: Math.max(0.2, Math.min(10, round3d(safeNumber3d(patch.flicker.speed, 2.0)))),
      intensity: Math.max(0, Math.min(100, Math.round(safeNumber3d(patch.flicker.intensity, 45)))),
    };
  }
  return next;
}

export function patchHasChanges(before: unknown, after: unknown): boolean {
  return JSON.stringify(before) !== JSON.stringify(after);
}

export interface Level3dHistorySlice {
  objects: SceneObject3d[];
  selectedObjectId: string | null;
  lights: SceneLight3d[];
  selectedLightId: string | null;
  texts: SceneText3d[];
  selectedTextId: string | null;
  environment: EnvironmentLightingState;
}

export function applyLevel3dCommand(
  slice: Level3dHistorySlice,
  command: Level3dCommand,
  direction: 'undo' | 'redo',
): Partial<Level3dHistorySlice> {
  if (command.type === 'add-object') {
    return direction === 'undo'
      ? { objects: slice.objects.filter((o) => o.id !== command.object.id), selectedObjectId: command.prevSelectedId }
      : { objects: [...slice.objects, cloneSceneObject3d(command.object)], selectedObjectId: command.object.id, selectedLightId: null };
  }
  if (command.type === 'remove-object') {
    if (direction === 'undo') {
      const next = [...slice.objects];
      next.splice(Math.min(command.index, next.length), 0, cloneSceneObject3d(command.object));
      return { objects: next, selectedObjectId: command.prevSelectedId, selectedLightId: null };
    }
    return {
      objects: slice.objects.filter((o) => o.id !== command.object.id),
      selectedObjectId: slice.selectedObjectId === command.object.id ? null : slice.selectedObjectId,
    };
  }
  if (command.type === 'update-object') {
    const patch = direction === 'undo' ? command.before : command.after;
    return { objects: slice.objects.map((o) => (o.id === command.objectId ? { ...o, ...normalizeObjectPatch(patch) } : o)) };
  }
  if (command.type === 'add-light') {
    return direction === 'undo'
      ? { lights: slice.lights.filter((l) => l.id !== command.light.id), selectedLightId: command.prevSelectedLightId }
      : { lights: [...slice.lights, cloneSceneLight3d(command.light)], selectedLightId: command.light.id, selectedObjectId: null };
  }
  if (command.type === 'remove-light') {
    if (direction === 'undo') {
      const next = [...slice.lights];
      next.splice(Math.min(command.index, next.length), 0, cloneSceneLight3d(command.light));
      return { lights: next, selectedLightId: command.prevSelectedLightId, selectedObjectId: null };
    }
    return {
      lights: slice.lights.filter((l) => l.id !== command.light.id),
      selectedLightId: slice.selectedLightId === command.light.id ? null : slice.selectedLightId,
    };
  }
  if (command.type === 'update-light') {
    const patch = direction === 'undo' ? command.before : command.after;
    return { lights: slice.lights.map((l) => (l.id === command.lightId ? { ...l, ...normalizeLightPatch(patch) } : l)) };
  }
  if (command.type === 'add-text') {
    return direction === 'undo'
      ? { texts: slice.texts.filter((t) => t.id !== command.text.id), selectedTextId: command.prevSelectedTextId }
      : { texts: [...slice.texts, cloneSceneText3d(command.text)], selectedTextId: command.text.id, selectedObjectId: null, selectedLightId: null };
  }
  if (command.type === 'remove-text') {
    if (direction === 'undo') {
      const next = [...slice.texts];
      next.splice(Math.min(command.index, next.length), 0, cloneSceneText3d(command.text));
      return { texts: next, selectedTextId: command.prevSelectedTextId, selectedObjectId: null, selectedLightId: null };
    }
    return {
      texts: slice.texts.filter((t) => t.id !== command.text.id),
      selectedTextId: slice.selectedTextId === command.text.id ? null : slice.selectedTextId,
    };
  }
  if (command.type === 'update-text') {
    const patch = direction === 'undo' ? command.before : command.after;
    return { texts: slice.texts.map((t) => (t.id === command.textId ? { ...t, ...normalizeTextPatch(patch) } : t)) };
  }
  return { environment: { ...(direction === 'undo' ? command.before : command.after) } };
}

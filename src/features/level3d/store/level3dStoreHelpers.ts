import { applyMarkerCommand } from '../markers/markerStoreHelpers';
import { clampVec3Scale, MIN_UV_TILE_SCALE } from '../primitives/primitiveGeometry';
import type {
  EnvironmentLightingState,
  Level3dGroup,
  SceneLight3d,
  SceneMarker3d,
  SceneObject3d,
  SceneScatter3d,
  SceneSpline3d,
  SceneText3d,
  Vec3,
} from '../types';
import { applyBatchLevel3dCommand } from './level3dBatchActions';
import { syncPrimarySelection } from './level3dGroupHelpers';
import type { Level3dCommand } from './level3dHistory';
import { cloneSceneScatter3d, normalizeScatterPatch } from './level3dScatterHelpers';
import { cloneSceneSpline3d, normalizeSplinePatch } from './level3dSplineHelpers';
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
  splines: SceneSpline3d[];
  selectedSplineId: string | null;
  scatters: SceneScatter3d[];
  selectedScatterId: string | null;
  markers: SceneMarker3d[];
  selectedMarkerId: string | null;
  selectedIds: string[];
  selectedId: string | null;
  groups: Level3dGroup[];
  environment: EnvironmentLightingState;
}

export function applyLevel3dCommand(
  slice: Level3dHistorySlice,
  command: Level3dCommand,
  direction: 'undo' | 'redo',
): Partial<Level3dHistorySlice> {
  if (
    command.type === 'update-groups' ||
    command.type === 'batch-update' ||
    command.type === 'batch-add' ||
    command.type === 'batch-remove'
  ) {
    return applyBatchLevel3dCommand(slice, command, direction);
  }
  if (command.type === 'add-object') {
    const objects =
      direction === 'undo'
        ? slice.objects.filter((o) => o.id !== command.object.id)
        : [...slice.objects, cloneSceneObject3d(command.object)];
    const rawIds =
      direction === 'undo' ? (command.prevSelectedId ? [command.prevSelectedId] : []) : [command.object.id];
    return { objects, ...syncPrimarySelection(rawIds, objects, slice.lights, slice.texts, slice.splines, slice.scatters, slice.markers) };
  }
  if (command.type === 'remove-object') {
    if (direction === 'undo') {
      const objects = [...slice.objects];
      objects.splice(Math.min(command.index, objects.length), 0, cloneSceneObject3d(command.object));
      const rawIds = command.prevSelectedId ? [command.prevSelectedId] : [];
      return { objects, ...syncPrimarySelection(rawIds, objects, slice.lights, slice.texts, slice.splines, slice.scatters, slice.markers) };
    }
    const objects = slice.objects.filter((o) => o.id !== command.object.id);
    const rawIds = slice.selectedIds.filter((id) => id !== command.object.id);
    return { objects, ...syncPrimarySelection(rawIds, objects, slice.lights, slice.texts, slice.splines, slice.scatters, slice.markers) };
  }
  if (command.type === 'update-object') {
    const patch = direction === 'undo' ? command.before : command.after;
    return { objects: slice.objects.map((o) => (o.id === command.objectId ? { ...o, ...normalizeObjectPatch(patch) } : o)) };
  }
  if (command.type === 'add-light') {
    const lights =
      direction === 'undo'
        ? slice.lights.filter((l) => l.id !== command.light.id)
        : [...slice.lights, cloneSceneLight3d(command.light)];
    const rawIds =
      direction === 'undo' ? (command.prevSelectedLightId ? [command.prevSelectedLightId] : []) : [command.light.id];
    return { lights, ...syncPrimarySelection(rawIds, slice.objects, lights, slice.texts, slice.splines, slice.scatters, slice.markers) };
  }
  if (command.type === 'remove-light') {
    if (direction === 'undo') {
      const lights = [...slice.lights];
      lights.splice(Math.min(command.index, lights.length), 0, cloneSceneLight3d(command.light));
      const rawIds = command.prevSelectedLightId ? [command.prevSelectedLightId] : [];
      return { lights, ...syncPrimarySelection(rawIds, slice.objects, lights, slice.texts, slice.splines, slice.scatters, slice.markers) };
    }
    const lights = slice.lights.filter((l) => l.id !== command.light.id);
    const rawIds = slice.selectedIds.filter((id) => id !== command.light.id);
    return { lights, ...syncPrimarySelection(rawIds, slice.objects, lights, slice.texts, slice.splines, slice.scatters, slice.markers) };
  }
  if (command.type === 'update-light') {
    const patch = direction === 'undo' ? command.before : command.after;
    return { lights: slice.lights.map((l) => (l.id === command.lightId ? { ...l, ...normalizeLightPatch(patch) } : l)) };
  }
  if (command.type === 'add-text') {
    const texts =
      direction === 'undo'
        ? slice.texts.filter((t) => t.id !== command.text.id)
        : [...slice.texts, cloneSceneText3d(command.text)];
    const rawIds =
      direction === 'undo' ? (command.prevSelectedTextId ? [command.prevSelectedTextId] : []) : [command.text.id];
    return { texts, ...syncPrimarySelection(rawIds, slice.objects, slice.lights, texts, slice.splines, slice.scatters, slice.markers) };
  }
  if (command.type === 'remove-text') {
    if (direction === 'undo') {
      const texts = [...slice.texts];
      texts.splice(Math.min(command.index, texts.length), 0, cloneSceneText3d(command.text));
      const rawIds = command.prevSelectedTextId ? [command.prevSelectedTextId] : [];
      return { texts, ...syncPrimarySelection(rawIds, slice.objects, slice.lights, texts, slice.splines, slice.scatters, slice.markers) };
    }
    const texts = slice.texts.filter((t) => t.id !== command.text.id);
    const rawIds = slice.selectedIds.filter((id) => id !== command.text.id);
    return { texts, ...syncPrimarySelection(rawIds, slice.objects, slice.lights, texts, slice.splines, slice.scatters, slice.markers) };
  }
  if (command.type === 'update-text') {
    const patch = direction === 'undo' ? command.before : command.after;
    return { texts: slice.texts.map((t) => (t.id === command.textId ? { ...t, ...normalizeTextPatch(patch) } : t)) };
  }
  if (command.type === 'add-spline') {
    const splines = direction === 'undo'
      ? slice.splines.filter((s) => s.id !== command.spline.id)
      : [...slice.splines, cloneSceneSpline3d(command.spline)];
    const rawIds = direction === 'undo' ? (command.prevSelectedId ? [command.prevSelectedId] : []) : [command.spline.id];
    return { splines, ...syncPrimarySelection(rawIds, slice.objects, slice.lights, slice.texts, splines, slice.scatters, slice.markers) };
  }
  if (command.type === 'remove-spline') {
    if (direction === 'undo') {
      const splines = [...slice.splines];
      splines.splice(Math.min(command.index, splines.length), 0, cloneSceneSpline3d(command.spline));
      const rawIds = command.prevSelectedId ? [command.prevSelectedId] : [];
      return { splines, ...syncPrimarySelection(rawIds, slice.objects, slice.lights, slice.texts, splines, slice.scatters, slice.markers) };
    }
    const splines = slice.splines.filter((s) => s.id !== command.spline.id);
    const rawIds = slice.selectedIds.filter((id) => id !== command.spline.id);
    return { splines, ...syncPrimarySelection(rawIds, slice.objects, slice.lights, slice.texts, splines, slice.scatters, slice.markers) };
  }
  if (command.type === 'update-spline') {
    const patch = direction === 'undo' ? command.before : command.after;
    return { splines: slice.splines.map((s) => (s.id === command.splineId ? { ...s, ...normalizeSplinePatch(patch) } : s)) };
  }
  if (command.type === 'add-scatter') {
    const scatters = direction === 'undo'
      ? slice.scatters.filter((s) => s.id !== command.scatter.id)
      : [...slice.scatters, cloneSceneScatter3d(command.scatter)];
    const rawIds = direction === 'undo' ? (command.prevSelectedId ? [command.prevSelectedId] : []) : [command.scatter.id];
    return { scatters, ...syncPrimarySelection(rawIds, slice.objects, slice.lights, slice.texts, slice.splines, scatters, slice.markers) };
  }
  if (command.type === 'remove-scatter') {
    if (direction === 'undo') {
      const scatters = [...slice.scatters];
      scatters.splice(Math.min(command.index, scatters.length), 0, cloneSceneScatter3d(command.scatter));
      const rawIds = command.prevSelectedId ? [command.prevSelectedId] : [];
      return { scatters, ...syncPrimarySelection(rawIds, slice.objects, slice.lights, slice.texts, slice.splines, scatters, slice.markers) };
    }
    const scatters = slice.scatters.filter((s) => s.id !== command.scatter.id);
    const rawIds = slice.selectedIds.filter((id) => id !== command.scatter.id);
    return { scatters, ...syncPrimarySelection(rawIds, slice.objects, slice.lights, slice.texts, slice.splines, scatters, slice.markers) };
  }
  if (command.type === 'update-scatter') {
    const patch = direction === 'undo' ? command.before : command.after;
    return { scatters: slice.scatters.map((s) => (s.id === command.scatterId ? { ...s, ...normalizeScatterPatch(patch) } : s)) };
  }
  if (command.type === 'add-marker' || command.type === 'remove-marker' || command.type === 'update-marker') {
    const res = applyMarkerCommand(slice.markers, slice.selectedIds, command, direction);
    return { markers: res.markers, ...syncPrimarySelection(res.rawIds, slice.objects, slice.lights, slice.texts, slice.splines, slice.scatters, res.markers) };
  }
  return { environment: { ...(direction === 'undo' ? command.before : command.after) } };
}

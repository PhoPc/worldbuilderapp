import type { SceneLight3d, SceneObject3d, SceneSpline3d, SceneText3d } from '../types';
import { cloneLevel3dGroups, syncPrimarySelection } from './level3dGroupHelpers';
import type { BatchItemPatch, Level3dCommand } from './level3dHistory';
import { cloneSceneSpline3d, normalizeSplinePatch } from './level3dSplineHelpers';
import {
  cloneSceneLight3d,
  cloneSceneObject3d,
  normalizeLightPatch,
  normalizeObjectPatch,
  type Level3dHistorySlice,
} from './level3dStoreHelpers';
import { cloneSceneText3d, normalizeTextPatch } from './level3dTextHelpers';

export function applyBatchItemPatches(
  slice: Pick<Level3dHistorySlice, 'objects' | 'lights' | 'texts' | 'splines'>,
  patches: readonly BatchItemPatch[],
  side: 'before' | 'after',
): { objects: SceneObject3d[]; lights: SceneLight3d[]; texts: SceneText3d[]; splines: SceneSpline3d[] } {
  const objMap = new Map<string, Partial<SceneObject3d>>();
  const lightMap = new Map<string, Partial<SceneLight3d>>();
  const textMap = new Map<string, Partial<SceneText3d>>();
  const splineMap = new Map<string, Partial<SceneSpline3d>>();
  for (const patch of patches) {
    const raw = side === 'before' ? patch.before : patch.after;
    if (patch.kind === 'object') objMap.set(patch.id, normalizeObjectPatch(raw as Partial<SceneObject3d>));
    else if (patch.kind === 'light') lightMap.set(patch.id, normalizeLightPatch(raw as Partial<SceneLight3d>));
    else if (patch.kind === 'text') textMap.set(patch.id, normalizeTextPatch(raw as Partial<SceneText3d>));
    else splineMap.set(patch.id, normalizeSplinePatch(raw as Partial<SceneSpline3d>));
  }
  return {
    objects: objMap.size > 0 ? slice.objects.map((o) => (objMap.has(o.id) ? { ...o, ...objMap.get(o.id)! } : o)) : slice.objects,
    lights: lightMap.size > 0 ? slice.lights.map((l) => (lightMap.has(l.id) ? { ...l, ...lightMap.get(l.id)! } : l)) : slice.lights,
    texts: textMap.size > 0 ? slice.texts.map((t) => (textMap.has(t.id) ? { ...t, ...textMap.get(t.id)! } : t)) : slice.texts,
    splines: splineMap.size > 0 ? slice.splines.map((s) => (splineMap.has(s.id) ? { ...s, ...splineMap.get(s.id)! } : s)) : slice.splines,
  };
}

export function applyBatchLevel3dCommand(
  slice: Level3dHistorySlice,
  command: Extract<Level3dCommand, { type: 'update-groups' | 'batch-update' | 'batch-add' | 'batch-remove' }>,
  direction: 'undo' | 'redo',
): Partial<Level3dHistorySlice> {
  if (command.type === 'update-groups') {
    return { groups: cloneLevel3dGroups(direction === 'undo' ? command.before : command.after) };
  }
  if (command.type === 'batch-update') {
    const updated = applyBatchItemPatches(slice, command.patches, direction === 'undo' ? 'before' : 'after');
    const groups =
      direction === 'undo'
        ? command.groupsBefore ? cloneLevel3dGroups(command.groupsBefore) : slice.groups
        : command.groupsAfter ? cloneLevel3dGroups(command.groupsAfter) : slice.groups;
    const rawIds =
      direction === 'undo' ? command.prevSelectedIds ?? slice.selectedIds : command.nextSelectedIds ?? slice.selectedIds;
    return { ...updated, groups, ...syncPrimarySelection(rawIds, updated.objects, updated.lights, updated.texts, updated.splines) };
  }
  if (command.type === 'batch-add') {
    const cmdSplines = command.splines ?? [];
    if (direction === 'undo') {
      const objIds = new Set(command.objects.map((o) => o.id));
      const lightIds = new Set(command.lights.map((l) => l.id));
      const textIds = new Set(command.texts.map((t) => t.id));
      const splineIds = new Set(cmdSplines.map((s) => s.id));
      const objects = slice.objects.filter((o) => !objIds.has(o.id));
      const lights = slice.lights.filter((l) => !lightIds.has(l.id));
      const texts = slice.texts.filter((t) => !textIds.has(t.id));
      const splines = slice.splines.filter((s) => !splineIds.has(s.id));
      return {
        objects, lights, texts, splines, groups: cloneLevel3dGroups(command.groupsBefore),
        ...syncPrimarySelection(command.prevSelectedIds, objects, lights, texts, splines),
      };
    }
    const objects = [...slice.objects, ...command.objects.map(cloneSceneObject3d)];
    const lights = [...slice.lights, ...command.lights.map(cloneSceneLight3d)];
    const texts = [...slice.texts, ...command.texts.map(cloneSceneText3d)];
    const splines = [...slice.splines, ...cmdSplines.map(cloneSceneSpline3d)];
    return {
      objects, lights, texts, splines, groups: cloneLevel3dGroups(command.groupsAfter),
      ...syncPrimarySelection(command.nextSelectedIds, objects, lights, texts, splines),
    };
  }
  const cmdSplines = command.splines ?? [];
  if (direction === 'undo') {
    const objects = [...slice.objects];
    for (const rec of [...command.objects].sort((a, b) => a.index - b.index)) objects.splice(Math.min(rec.index, objects.length), 0, cloneSceneObject3d(rec.item));
    const lights = [...slice.lights];
    for (const rec of [...command.lights].sort((a, b) => a.index - b.index)) lights.splice(Math.min(rec.index, lights.length), 0, cloneSceneLight3d(rec.item));
    const texts = [...slice.texts];
    for (const rec of [...command.texts].sort((a, b) => a.index - b.index)) texts.splice(Math.min(rec.index, texts.length), 0, cloneSceneText3d(rec.item));
    const splines = [...slice.splines];
    for (const rec of [...cmdSplines].sort((a, b) => a.index - b.index)) splines.splice(Math.min(rec.index, splines.length), 0, cloneSceneSpline3d(rec.item));
    return {
      objects, lights, texts, splines, groups: cloneLevel3dGroups(command.groupsBefore),
      ...syncPrimarySelection(command.prevSelectedIds, objects, lights, texts, splines),
    };
  }
  const objIds = new Set(command.objects.map((r) => r.item.id));
  const lightIds = new Set(command.lights.map((r) => r.item.id));
  const textIds = new Set(command.texts.map((r) => r.item.id));
  const splineIds = new Set(cmdSplines.map((r) => r.item.id));
  const objects = slice.objects.filter((o) => !objIds.has(o.id));
  const lights = slice.lights.filter((l) => !lightIds.has(l.id));
  const texts = slice.texts.filter((t) => !textIds.has(t.id));
  const splines = slice.splines.filter((s) => !splineIds.has(s.id));
  return {
    objects, lights, texts, splines, groups: cloneLevel3dGroups(command.groupsAfter),
    ...syncPrimarySelection(command.nextSelectedIds, objects, lights, texts, splines),
  };
}

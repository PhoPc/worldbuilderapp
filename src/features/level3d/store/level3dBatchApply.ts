import { applyMarkerPatch, cloneSceneMarker3d, normalizeMarkerPatch } from '../markers/markerStoreHelpers';
import type { SceneLight3d, SceneMarker3d, SceneObject3d, SceneScatter3d, SceneSpline3d, SceneText3d } from '../types';
import { cloneLevel3dGroups, syncPrimarySelection } from './level3dGroupHelpers';
import type { BatchItemPatch, Level3dCommand } from './level3dHistory';
import { cloneSceneScatter3d, normalizeScatterPatch } from './level3dScatterHelpers';
import { cloneSceneSpline3d, normalizeSplinePatch } from './level3dSplineHelpers';
import { cloneSceneLight3d, cloneSceneObject3d, normalizeLightPatch, normalizeObjectPatch, type Level3dHistorySlice } from './level3dStoreHelpers';
import { cloneSceneText3d, normalizeTextPatch } from './level3dTextHelpers';

export function applyBatchItemPatches(
  slice: Pick<Level3dHistorySlice, 'objects' | 'lights' | 'texts' | 'splines' | 'scatters' | 'markers'>,
  patches: readonly BatchItemPatch[],
  side: 'before' | 'after',
): { objects: SceneObject3d[]; lights: SceneLight3d[]; texts: SceneText3d[]; splines: SceneSpline3d[]; scatters: SceneScatter3d[]; markers: SceneMarker3d[] } {
  const objMap = new Map<string, Partial<SceneObject3d>>();
  const lightMap = new Map<string, Partial<SceneLight3d>>();
  const textMap = new Map<string, Partial<SceneText3d>>();
  const splineMap = new Map<string, Partial<SceneSpline3d>>();
  const scatterMap = new Map<string, Partial<SceneScatter3d>>();
  const markerMap = new Map<string, Partial<SceneMarker3d>>();
  for (const patch of patches) {
    const raw = side === 'before' ? patch.before : patch.after;
    if (patch.kind === 'object') objMap.set(patch.id, normalizeObjectPatch(raw as Partial<SceneObject3d>));
    else if (patch.kind === 'light') lightMap.set(patch.id, normalizeLightPatch(raw as Partial<SceneLight3d>));
    else if (patch.kind === 'text') textMap.set(patch.id, normalizeTextPatch(raw as Partial<SceneText3d>));
    else if (patch.kind === 'spline') splineMap.set(patch.id, normalizeSplinePatch(raw as Partial<SceneSpline3d>));
    else if (patch.kind === 'scatter') scatterMap.set(patch.id, normalizeScatterPatch(raw as Partial<SceneScatter3d>));
    else markerMap.set(patch.id, normalizeMarkerPatch(raw as Partial<SceneMarker3d>));
  }
  return {
    objects: objMap.size > 0 ? slice.objects.map((o) => (objMap.has(o.id) ? { ...o, ...objMap.get(o.id)! } : o)) : slice.objects,
    lights: lightMap.size > 0 ? slice.lights.map((l) => (lightMap.has(l.id) ? { ...l, ...lightMap.get(l.id)! } : l)) : slice.lights,
    texts: textMap.size > 0 ? slice.texts.map((t) => (textMap.has(t.id) ? { ...t, ...textMap.get(t.id)! } : t)) : slice.texts,
    splines: splineMap.size > 0 ? slice.splines.map((s) => (splineMap.has(s.id) ? { ...s, ...splineMap.get(s.id)! } : s)) : slice.splines,
    scatters: scatterMap.size > 0 ? slice.scatters.map((s) => (scatterMap.has(s.id) ? { ...s, ...scatterMap.get(s.id)! } : s)) : slice.scatters,
    markers: markerMap.size > 0 ? slice.markers.map((m) => (markerMap.has(m.id) ? applyMarkerPatch(m, markerMap.get(m.id)!) : m)) : slice.markers,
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
    const groups = direction === 'undo'
      ? command.groupsBefore ? cloneLevel3dGroups(command.groupsBefore) : slice.groups
      : command.groupsAfter ? cloneLevel3dGroups(command.groupsAfter) : slice.groups;
    const rawIds = direction === 'undo' ? command.prevSelectedIds ?? slice.selectedIds : command.nextSelectedIds ?? slice.selectedIds;
    return { ...updated, groups, ...syncPrimarySelection(rawIds, updated.objects, updated.lights, updated.texts, updated.splines, updated.scatters, updated.markers) };
  }
  if (command.type === 'batch-add') {
    const cmdSplines = command.splines ?? [];
    const cmdScatters = command.scatters ?? [];
    const cmdMarkers = command.markers ?? [];
    if (direction === 'undo') {
      const objects = slice.objects.filter((o) => !command.objects.some((x) => x.id === o.id));
      const lights = slice.lights.filter((l) => !command.lights.some((x) => x.id === l.id));
      const texts = slice.texts.filter((t) => !command.texts.some((x) => x.id === t.id));
      const splines = slice.splines.filter((s) => !cmdSplines.some((x) => x.id === s.id));
      const scatters = slice.scatters.filter((s) => !cmdScatters.some((x) => x.id === s.id));
      const markers = slice.markers.filter((m) => !cmdMarkers.some((x) => x.id === m.id));
      return { objects, lights, texts, splines, scatters, markers, groups: cloneLevel3dGroups(command.groupsBefore), ...syncPrimarySelection(command.prevSelectedIds, objects, lights, texts, splines, scatters, markers) };
    }
    const objects = [...slice.objects, ...command.objects.map(cloneSceneObject3d)];
    const lights = [...slice.lights, ...command.lights.map(cloneSceneLight3d)];
    const texts = [...slice.texts, ...command.texts.map(cloneSceneText3d)];
    const splines = [...slice.splines, ...cmdSplines.map(cloneSceneSpline3d)];
    const scatters = [...slice.scatters, ...cmdScatters.map(cloneSceneScatter3d)];
    const markers = [...slice.markers, ...cmdMarkers.map(cloneSceneMarker3d)];
    return { objects, lights, texts, splines, scatters, markers, groups: cloneLevel3dGroups(command.groupsAfter), ...syncPrimarySelection(command.nextSelectedIds, objects, lights, texts, splines, scatters, markers) };
  }
  const cmdSplines = command.splines ?? [];
  const cmdScatters = command.scatters ?? [];
  const cmdMarkers = command.markers ?? [];
  if (direction === 'undo') {
    const objects = [...slice.objects]; for (const r of [...command.objects].sort((a, b) => a.index - b.index)) objects.splice(Math.min(r.index, objects.length), 0, cloneSceneObject3d(r.item));
    const lights = [...slice.lights]; for (const r of [...command.lights].sort((a, b) => a.index - b.index)) lights.splice(Math.min(r.index, lights.length), 0, cloneSceneLight3d(r.item));
    const texts = [...slice.texts]; for (const r of [...command.texts].sort((a, b) => a.index - b.index)) texts.splice(Math.min(r.index, texts.length), 0, cloneSceneText3d(r.item));
    const splines = [...slice.splines]; for (const r of [...cmdSplines].sort((a, b) => a.index - b.index)) splines.splice(Math.min(r.index, splines.length), 0, cloneSceneSpline3d(r.item));
    const scatters = [...slice.scatters]; for (const r of [...cmdScatters].sort((a, b) => a.index - b.index)) scatters.splice(Math.min(r.index, scatters.length), 0, cloneSceneScatter3d(r.item));
    const markers = [...slice.markers]; for (const r of [...cmdMarkers].sort((a, b) => a.index - b.index)) markers.splice(Math.min(r.index, markers.length), 0, cloneSceneMarker3d(r.item));
    return { objects, lights, texts, splines, scatters, markers, groups: cloneLevel3dGroups(command.groupsBefore), ...syncPrimarySelection(command.prevSelectedIds, objects, lights, texts, splines, scatters, markers) };
  }
  const objects = slice.objects.filter((o) => !command.objects.some((r) => r.item.id === o.id));
  const lights = slice.lights.filter((l) => !command.lights.some((r) => r.item.id === l.id));
  const texts = slice.texts.filter((t) => !command.texts.some((r) => r.item.id === t.id));
  const splines = slice.splines.filter((s) => !cmdSplines.some((r) => r.item.id === s.id));
  const scatters = slice.scatters.filter((s) => !cmdScatters.some((r) => r.item.id === s.id));
  const markers = slice.markers.filter((m) => !cmdMarkers.some((r) => r.item.id === m.id));
  return { objects, lights, texts, splines, scatters, markers, groups: cloneLevel3dGroups(command.groupsAfter), ...syncPrimarySelection(command.nextSelectedIds, objects, lights, texts, splines, scatters, markers) };
}

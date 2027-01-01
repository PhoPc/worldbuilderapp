import { cloneSceneMarker3d, translateMarkerPoints } from '../markers/markerStoreHelpers';
import type { Level3dGroup, SceneLight3d, SceneMarker3d, SceneObject3d, SceneScatter3d, SceneSpline3d, SceneText3d } from '../types';
import { applyBatchItemPatches, applyBatchLevel3dCommand } from './level3dBatchApply';
import { cloneLevel3dGroups, isItemEffectivelyLocked, pruneEmptyGroups, syncPrimarySelection } from './level3dGroupHelpers';
import type { BatchItemPatch, Level3dCommand } from './level3dHistory';
import { cloneSceneScatter3d } from './level3dScatterHelpers';
import { makeLevel3dId } from './level3dSpawnHelpers';
import { cloneSceneSpline3d, translateSplinePoints } from './level3dSplineHelpers';
import { cloneSceneLight3d, cloneSceneObject3d, round3d, type Level3dHistorySlice } from './level3dStoreHelpers';
import { cloneSceneText3d } from './level3dTextHelpers';

export { applyBatchItemPatches, applyBatchLevel3dCommand };

export interface BatchActionSlice {
  objects: SceneObject3d[]; lights: SceneLight3d[]; texts: SceneText3d[]; splines: SceneSpline3d[]; scatters: SceneScatter3d[]; markers: SceneMarker3d[];
  groups: Level3dGroup[]; selectedIds: string[]; snapEnabled: boolean; stepScale: number;
}

export interface BatchActionResult { command: Level3dCommand; nextState: Partial<Level3dHistorySlice>; }

export function buildCreateGroupAction(state: BatchActionSlice, defaultName?: string): BatchActionResult | null {
  const idSet = new Set(state.selectedIds);
  const patches: BatchItemPatch[] = [];
  const newGroupId = makeLevel3dId('grp');
  for (const o of state.objects) if (idSet.has(o.id) && !isItemEffectivelyLocked(o, state.groups)) patches.push({ kind: 'object', id: o.id, before: { groupId: o.groupId ?? null }, after: { groupId: newGroupId } });
  for (const l of state.lights) if (idSet.has(l.id) && !isItemEffectivelyLocked(l, state.groups)) patches.push({ kind: 'light', id: l.id, before: { groupId: l.groupId ?? null }, after: { groupId: newGroupId } });
  for (const t of state.texts) if (idSet.has(t.id) && !isItemEffectivelyLocked(t, state.groups)) patches.push({ kind: 'text', id: t.id, before: { groupId: t.groupId ?? null }, after: { groupId: newGroupId } });
  for (const sp of state.splines) if (idSet.has(sp.id) && !isItemEffectivelyLocked(sp, state.groups)) patches.push({ kind: 'spline', id: sp.id, before: { groupId: sp.groupId ?? null }, after: { groupId: newGroupId } });
  for (const sc of state.scatters) if (idSet.has(sc.id) && !isItemEffectivelyLocked(sc, state.groups)) patches.push({ kind: 'scatter', id: sc.id, before: { groupId: sc.groupId ?? null }, after: { groupId: newGroupId } });
  for (const m of state.markers) if (idSet.has(m.id) && !isItemEffectivelyLocked(m, state.groups)) patches.push({ kind: 'marker', id: m.id, before: { groupId: m.groupId ?? null }, after: { groupId: newGroupId } });
  if (patches.length === 0) return null;

  const groupsBefore = cloneLevel3dGroups(state.groups);
  const newGroup: Level3dGroup = { id: newGroupId, name: defaultName?.trim() || `Group ${state.groups.length + 1}`, collapsed: false, hidden: false, locked: false };
  const updated = applyBatchItemPatches(state, patches, 'after');
  const groupsAfter = pruneEmptyGroups([...groupsBefore, newGroup], updated.objects, updated.lights, updated.texts, updated.splines, updated.scatters, updated.markers);
  const nextSelectedIds = patches.map((p) => p.id);
  return {
    command: { type: 'batch-update', patches, groupsBefore, groupsAfter, prevSelectedIds: [...state.selectedIds], nextSelectedIds },
    nextState: { ...updated, groups: groupsAfter, ...syncPrimarySelection(nextSelectedIds, updated.objects, updated.lights, updated.texts, updated.splines, updated.scatters, updated.markers) },
  };
}

export function buildUngroupAction(state: BatchActionSlice): BatchActionResult | null {
  const idSet = new Set(state.selectedIds);
  const patches: BatchItemPatch[] = [];
  for (const o of state.objects) if (idSet.has(o.id) && o.groupId && !isItemEffectivelyLocked(o, state.groups)) patches.push({ kind: 'object', id: o.id, before: { groupId: o.groupId }, after: { groupId: null } });
  for (const l of state.lights) if (idSet.has(l.id) && l.groupId && !isItemEffectivelyLocked(l, state.groups)) patches.push({ kind: 'light', id: l.id, before: { groupId: l.groupId }, after: { groupId: null } });
  for (const t of state.texts) if (idSet.has(t.id) && t.groupId && !isItemEffectivelyLocked(t, state.groups)) patches.push({ kind: 'text', id: t.id, before: { groupId: t.groupId }, after: { groupId: null } });
  for (const sp of state.splines) if (idSet.has(sp.id) && sp.groupId && !isItemEffectivelyLocked(sp, state.groups)) patches.push({ kind: 'spline', id: sp.id, before: { groupId: sp.groupId }, after: { groupId: null } });
  for (const sc of state.scatters) if (idSet.has(sc.id) && sc.groupId && !isItemEffectivelyLocked(sc, state.groups)) patches.push({ kind: 'scatter', id: sc.id, before: { groupId: sc.groupId }, after: { groupId: null } });
  for (const m of state.markers) if (idSet.has(m.id) && m.groupId && !isItemEffectivelyLocked(m, state.groups)) patches.push({ kind: 'marker', id: m.id, before: { groupId: m.groupId }, after: { groupId: null } });
  if (patches.length === 0) return null;

  const groupsBefore = cloneLevel3dGroups(state.groups);
  const updated = applyBatchItemPatches(state, patches, 'after');
  const groupsAfter = pruneEmptyGroups(groupsBefore, updated.objects, updated.lights, updated.texts, updated.splines, updated.scatters, updated.markers);
  return { command: { type: 'batch-update', patches, groupsBefore, groupsAfter }, nextState: { ...updated, groups: groupsAfter } };
}

export function buildDuplicateSelectedAction(state: BatchActionSlice): BatchActionResult | null {
  const idSet = new Set(state.selectedIds);
  if (idSet.size === 0) return null;
  const off = state.snapEnabled ? Math.max(state.stepScale, 0.5) : 1;
  const groupIdRemap = new Map<string, string>();
  const newGroups: Level3dGroup[] = [];
  const mapGroupId = (gid: string | null | undefined): string | null => {
    if (!gid) return null;
    if (groupIdRemap.has(gid)) return groupIdRemap.get(gid)!;
    const srcGroup = state.groups.find((g) => g.id === gid);
    if (!srcGroup) return null;
    const nextId = makeLevel3dId('grp');
    groupIdRemap.set(gid, nextId);
    newGroups.push({ id: nextId, name: `${srcGroup.name} Copy`, collapsed: false, hidden: false, locked: false });
    return nextId;
  };

  const newObjects: SceneObject3d[] = []; const newLights: SceneLight3d[] = [];
  const newTexts: SceneText3d[] = []; const newSplines: SceneSpline3d[] = []; const newScatters: SceneScatter3d[] = []; const newMarkers: SceneMarker3d[] = [];
  for (const o of state.objects) if (idSet.has(o.id)) newObjects.push({ ...cloneSceneObject3d(o), id: makeLevel3dId('obj'), name: `${o.name} Copy`, groupId: mapGroupId(o.groupId), locked: false, position: { ...o.position, x: round3d(o.position.x + off) } });
  for (const l of state.lights) if (idSet.has(l.id)) newLights.push({ ...cloneSceneLight3d(l), id: makeLevel3dId('light'), name: `${l.name} Copy`, groupId: mapGroupId(l.groupId), locked: false, position: { ...l.position, x: round3d(l.position.x + off) } });
  for (const t of state.texts) if (idSet.has(t.id)) newTexts.push({ ...cloneSceneText3d(t), id: makeLevel3dId('txt'), name: `${t.name} Copy`, groupId: mapGroupId(t.groupId), locked: false, position: { ...t.position, x: round3d(t.position.x + off) } });
  for (const sp of state.splines) if (idSet.has(sp.id)) newSplines.push({ ...cloneSceneSpline3d(sp), id: makeLevel3dId('spline'), name: `${sp.name} Copy`, groupId: mapGroupId(sp.groupId), locked: false, points: translateSplinePoints(sp.points, off, 0, 0) });
  for (const sc of state.scatters) if (idSet.has(sc.id)) newScatters.push({ ...cloneSceneScatter3d(sc), id: makeLevel3dId('scatter'), name: `${sc.name} Copy`, groupId: mapGroupId(sc.groupId), locked: false });
  for (const m of state.markers) if (idSet.has(m.id)) {
    const cloned = cloneSceneMarker3d(m);
    const base = { id: makeLevel3dId('mrk'), name: `${m.name} Copy`, groupId: mapGroupId(m.groupId), locked: false };
    if (cloned.kind === 'spawn' || cloned.kind === 'trigger') newMarkers.push({ ...cloned, ...base, position: { ...cloned.position, x: round3d(cloned.position.x + off) } });
    else newMarkers.push({ ...cloned, ...base, points: translateMarkerPoints(cloned.points, off, 0, 0) });
  }

  const nextSelectedIds = [...newObjects.map((o) => o.id), ...newLights.map((l) => l.id), ...newTexts.map((t) => t.id), ...newSplines.map((s) => s.id), ...newScatters.map((s) => s.id), ...newMarkers.map((m) => m.id)];
  if (nextSelectedIds.length === 0) return null;
  const groupsBefore = cloneLevel3dGroups(state.groups); const groupsAfter = [...groupsBefore, ...newGroups];
  const objects = [...state.objects, ...newObjects]; const lights = [...state.lights, ...newLights];
  const texts = [...state.texts, ...newTexts]; const splines = [...state.splines, ...newSplines]; const scatters = [...state.scatters, ...newScatters]; const markers = [...state.markers, ...newMarkers];
  return {
    command: { type: 'batch-add', objects: newObjects.map(cloneSceneObject3d), lights: newLights.map(cloneSceneLight3d), texts: newTexts.map(cloneSceneText3d), splines: newSplines.map(cloneSceneSpline3d), scatters: newScatters.map(cloneSceneScatter3d), markers: newMarkers.map(cloneSceneMarker3d), groupsBefore, groupsAfter, prevSelectedIds: [...state.selectedIds], nextSelectedIds },
    nextState: { objects, lights, texts, splines, scatters, markers, groups: groupsAfter, ...syncPrimarySelection(nextSelectedIds, objects, lights, texts, splines, scatters, markers) },
  };
}

export function buildDeleteSelectedAction(state: BatchActionSlice): BatchActionResult | null {
  const idSet = new Set(state.selectedIds);
  const rmObjects: Array<{ item: SceneObject3d; index: number }> = [];
  const rmLights: Array<{ item: SceneLight3d; index: number }> = [];
  const rmTexts: Array<{ item: SceneText3d; index: number }> = [];
  const rmSplines: Array<{ item: SceneSpline3d; index: number }> = [];
  const rmScatters: Array<{ item: SceneScatter3d; index: number }> = [];
  const rmMarkers: Array<{ item: SceneMarker3d; index: number }> = [];
  state.objects.forEach((item, index) => { if (idSet.has(item.id) && !isItemEffectivelyLocked(item, state.groups)) rmObjects.push({ item: cloneSceneObject3d(item), index }); });
  state.lights.forEach((item, index) => { if (idSet.has(item.id) && !isItemEffectivelyLocked(item, state.groups)) rmLights.push({ item: cloneSceneLight3d(item), index }); });
  state.texts.forEach((item, index) => { if (idSet.has(item.id) && !isItemEffectivelyLocked(item, state.groups)) rmTexts.push({ item: cloneSceneText3d(item), index }); });
  state.splines.forEach((item, index) => { if (idSet.has(item.id) && !isItemEffectivelyLocked(item, state.groups)) rmSplines.push({ item: cloneSceneSpline3d(item), index }); });
  state.scatters.forEach((item, index) => { if (idSet.has(item.id) && !isItemEffectivelyLocked(item, state.groups)) rmScatters.push({ item: cloneSceneScatter3d(item), index }); });
  state.markers.forEach((item, index) => { if (idSet.has(item.id) && !isItemEffectivelyLocked(item, state.groups)) rmMarkers.push({ item: cloneSceneMarker3d(item), index }); });
  if (rmObjects.length + rmLights.length + rmTexts.length + rmSplines.length + rmScatters.length + rmMarkers.length === 0) return null;

  const delIds = new Set([...rmObjects, ...rmLights, ...rmTexts, ...rmSplines, ...rmScatters, ...rmMarkers].map((r) => r.item.id));
  const objects = state.objects.filter((o) => !delIds.has(o.id));
  const lights = state.lights.filter((l) => !delIds.has(l.id));
  const texts = state.texts.filter((t) => !delIds.has(t.id));
  const splines = state.splines.filter((s) => !delIds.has(s.id));
  const scatters = state.scatters.filter((s) => !delIds.has(s.id));
  const markers = state.markers.filter((m) => !delIds.has(m.id));
  const groupsBefore = cloneLevel3dGroups(state.groups);
  const groupsAfter = pruneEmptyGroups(groupsBefore, objects, lights, texts, splines, scatters, markers);
  const nextSelectedIds = state.selectedIds.filter((id) => !delIds.has(id));
  return {
    command: { type: 'batch-remove', objects: rmObjects, lights: rmLights, texts: rmTexts, splines: rmSplines, scatters: rmScatters, markers: rmMarkers, groupsBefore, groupsAfter, prevSelectedIds: [...state.selectedIds], nextSelectedIds },
    nextState: { objects, lights, texts, splines, scatters, markers, groups: groupsAfter, ...syncPrimarySelection(nextSelectedIds, objects, lights, texts, splines, scatters, markers) },
  };
}

export function buildToggleItemFieldAction(state: BatchActionSlice, id: string, field: 'hidden' | 'locked'): BatchActionResult | null {
  const o = state.objects.find((x) => x.id === id); if (o) { const p: BatchItemPatch = { kind: 'object', id, before: { [field]: Boolean(o[field]) }, after: { [field]: !o[field] } }; return { command: { type: 'batch-update', patches: [p] }, nextState: applyBatchItemPatches(state, [p], 'after') }; }
  const l = state.lights.find((x) => x.id === id); if (l) { const p: BatchItemPatch = { kind: 'light', id, before: { [field]: Boolean(l[field]) }, after: { [field]: !l[field] } }; return { command: { type: 'batch-update', patches: [p] }, nextState: applyBatchItemPatches(state, [p], 'after') }; }
  const t = state.texts.find((x) => x.id === id); if (t) { const p: BatchItemPatch = { kind: 'text', id, before: { [field]: Boolean(t[field]) }, after: { [field]: !t[field] } }; return { command: { type: 'batch-update', patches: [p] }, nextState: applyBatchItemPatches(state, [p], 'after') }; }
  const sp = state.splines.find((x) => x.id === id); if (sp) { const p: BatchItemPatch = { kind: 'spline', id, before: { [field]: Boolean(sp[field]) }, after: { [field]: !sp[field] } }; return { command: { type: 'batch-update', patches: [p] }, nextState: applyBatchItemPatches(state, [p], 'after') }; }
  const sc = state.scatters.find((x) => x.id === id); if (sc) { const p: BatchItemPatch = { kind: 'scatter', id, before: { [field]: Boolean(sc[field]) }, after: { [field]: !sc[field] } }; return { command: { type: 'batch-update', patches: [p] }, nextState: applyBatchItemPatches(state, [p], 'after') }; }
  const m = state.markers.find((x) => x.id === id); if (m) { const p: BatchItemPatch = { kind: 'marker', id, before: { [field]: Boolean(m[field]) }, after: { [field]: !m[field] } }; return { command: { type: 'batch-update', patches: [p] }, nextState: applyBatchItemPatches(state, [p], 'after') }; }
  return null;
}

export function buildSetSelectionFieldAction(state: BatchActionSlice, field: 'hidden' | 'locked', value: boolean): BatchActionResult | null {
  const idSet = new Set(state.selectedIds); const patches: BatchItemPatch[] = [];
  for (const o of state.objects) if (idSet.has(o.id) && Boolean(o[field]) !== value) patches.push({ kind: 'object', id: o.id, before: { [field]: Boolean(o[field]) }, after: { [field]: value } });
  for (const l of state.lights) if (idSet.has(l.id) && Boolean(l[field]) !== value) patches.push({ kind: 'light', id: l.id, before: { [field]: Boolean(l[field]) }, after: { [field]: value } });
  for (const t of state.texts) if (idSet.has(t.id) && Boolean(t[field]) !== value) patches.push({ kind: 'text', id: t.id, before: { [field]: Boolean(t[field]) }, after: { [field]: value } });
  for (const sp of state.splines) if (idSet.has(sp.id) && Boolean(sp[field]) !== value) patches.push({ kind: 'spline', id: sp.id, before: { [field]: Boolean(sp[field]) }, after: { [field]: value } });
  for (const sc of state.scatters) if (idSet.has(sc.id) && Boolean(sc[field]) !== value) patches.push({ kind: 'scatter', id: sc.id, before: { [field]: Boolean(sc[field]) }, after: { [field]: value } });
  for (const m of state.markers) if (idSet.has(m.id) && Boolean(m[field]) !== value) patches.push({ kind: 'marker', id: m.id, before: { [field]: Boolean(m[field]) }, after: { [field]: value } });
  return patches.length > 0 ? { command: { type: 'batch-update', patches }, nextState: applyBatchItemPatches(state, patches, 'after') } : null;
}

export function buildToggleGroupFieldAction(state: BatchActionSlice, groupId: string, field: 'hidden' | 'locked'): BatchActionResult | null {
  const idx = state.groups.findIndex((g) => g.id === groupId); if (idx < 0) return null;
  const before = cloneLevel3dGroups(state.groups); const after = cloneLevel3dGroups(state.groups);
  after[idx] = { ...after[idx]!, [field]: !Boolean(after[idx]![field]) };
  return { command: { type: 'update-groups', before, after }, nextState: { groups: after } };
}

export function buildRenameGroupAction(state: BatchActionSlice, groupId: string, name: string): BatchActionResult | null {
  const clean = name.trim(); const idx = state.groups.findIndex((g) => g.id === groupId);
  if (!clean || idx < 0 || state.groups[idx]!.name === clean) return null;
  const before = cloneLevel3dGroups(state.groups); const after = cloneLevel3dGroups(state.groups);
  after[idx] = { ...after[idx]!, name: clean };
  return { command: { type: 'update-groups', before, after }, nextState: { groups: after } };
}

export function buildRenameItemAction(state: BatchActionSlice, id: string, name: string): BatchActionResult | null {
  const clean = name.trim(); if (!clean) return null;
  const o = state.objects.find((x) => x.id === id); if (o && o.name !== clean) { const p: BatchItemPatch = { kind: 'object', id, before: { name: o.name }, after: { name: clean } }; return { command: { type: 'batch-update', patches: [p] }, nextState: applyBatchItemPatches(state, [p], 'after') }; }
  const l = state.lights.find((x) => x.id === id); if (l && l.name !== clean) { const p: BatchItemPatch = { kind: 'light', id, before: { name: l.name }, after: { name: clean } }; return { command: { type: 'batch-update', patches: [p] }, nextState: applyBatchItemPatches(state, [p], 'after') }; }
  const t = state.texts.find((x) => x.id === id); if (t && t.name !== clean) { const p: BatchItemPatch = { kind: 'text', id, before: { name: t.name }, after: { name: clean } }; return { command: { type: 'batch-update', patches: [p] }, nextState: applyBatchItemPatches(state, [p], 'after') }; }
  const sp = state.splines.find((x) => x.id === id); if (sp && sp.name !== clean) { const p: BatchItemPatch = { kind: 'spline', id, before: { name: sp.name }, after: { name: clean } }; return { command: { type: 'batch-update', patches: [p] }, nextState: applyBatchItemPatches(state, [p], 'after') }; }
  const sc = state.scatters.find((x) => x.id === id); if (sc && sc.name !== clean) { const p: BatchItemPatch = { kind: 'scatter', id, before: { name: sc.name }, after: { name: clean } }; return { command: { type: 'batch-update', patches: [p] }, nextState: applyBatchItemPatches(state, [p], 'after') }; }
  const m = state.markers.find((x) => x.id === id); if (m && m.name !== clean) { const p: BatchItemPatch = { kind: 'marker', id, before: { name: m.name }, after: { name: clean } }; return { command: { type: 'batch-update', patches: [p] }, nextState: applyBatchItemPatches(state, [p], 'after') }; }
  return null;
}

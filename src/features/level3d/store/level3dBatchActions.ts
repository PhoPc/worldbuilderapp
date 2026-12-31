import type { Level3dGroup, SceneLight3d, SceneObject3d, SceneSpline3d, SceneText3d } from '../types';
import { applyBatchItemPatches, applyBatchLevel3dCommand } from './level3dBatchApply';
import {
  cloneLevel3dGroups, isItemEffectivelyLocked, pruneEmptyGroups, syncPrimarySelection,
} from './level3dGroupHelpers';
import type { BatchItemPatch, Level3dCommand } from './level3dHistory';
import { makeLevel3dId } from './level3dSpawnHelpers';
import { cloneSceneSpline3d, translateSplinePoints } from './level3dSplineHelpers';
import { cloneSceneLight3d, cloneSceneObject3d, round3d, type Level3dHistorySlice } from './level3dStoreHelpers';
import { cloneSceneText3d } from './level3dTextHelpers';

export { applyBatchItemPatches, applyBatchLevel3dCommand };

export interface BatchActionSlice {
  objects: SceneObject3d[];
  lights: SceneLight3d[];
  texts: SceneText3d[];
  splines: SceneSpline3d[];
  groups: Level3dGroup[];
  selectedIds: string[];
  snapEnabled: boolean;
  stepScale: number;
}

export interface BatchActionResult {
  command: Level3dCommand;
  nextState: Partial<Level3dHistorySlice>;
}

export function buildCreateGroupAction(state: BatchActionSlice, defaultName?: string): BatchActionResult | null {
  const idSet = new Set(state.selectedIds);
  const patches: BatchItemPatch[] = [];
  const newGroupId = makeLevel3dId('grp');
  const baseName = defaultName?.trim() || `Group ${state.groups.length + 1}`;

  for (const obj of state.objects) if (idSet.has(obj.id) && !isItemEffectivelyLocked(obj, state.groups)) patches.push({ kind: 'object', id: obj.id, before: { groupId: obj.groupId ?? null }, after: { groupId: newGroupId } });
  for (const light of state.lights) if (idSet.has(light.id) && !isItemEffectivelyLocked(light, state.groups)) patches.push({ kind: 'light', id: light.id, before: { groupId: light.groupId ?? null }, after: { groupId: newGroupId } });
  for (const text of state.texts) if (idSet.has(text.id) && !isItemEffectivelyLocked(text, state.groups)) patches.push({ kind: 'text', id: text.id, before: { groupId: text.groupId ?? null }, after: { groupId: newGroupId } });
  for (const spline of state.splines) if (idSet.has(spline.id) && !isItemEffectivelyLocked(spline, state.groups)) patches.push({ kind: 'spline', id: spline.id, before: { groupId: spline.groupId ?? null }, after: { groupId: newGroupId } });
  if (patches.length === 0) return null;

  const groupsBefore = cloneLevel3dGroups(state.groups);
  const newGroup: Level3dGroup = { id: newGroupId, name: baseName, collapsed: false, hidden: false, locked: false };
  const updated = applyBatchItemPatches(state, patches, 'after');
  const groupsAfter = pruneEmptyGroups([...groupsBefore, newGroup], updated.objects, updated.lights, updated.texts, updated.splines);
  const nextSelectedIds = patches.map((p) => p.id);
  const command: Level3dCommand = { type: 'batch-update', patches, groupsBefore, groupsAfter, prevSelectedIds: [...state.selectedIds], nextSelectedIds };
  return { command, nextState: { ...updated, groups: groupsAfter, ...syncPrimarySelection(nextSelectedIds, updated.objects, updated.lights, updated.texts, updated.splines) } };
}

export function buildUngroupAction(state: BatchActionSlice): BatchActionResult | null {
  const idSet = new Set(state.selectedIds);
  const patches: BatchItemPatch[] = [];
  for (const obj of state.objects) if (idSet.has(obj.id) && obj.groupId && !isItemEffectivelyLocked(obj, state.groups)) patches.push({ kind: 'object', id: obj.id, before: { groupId: obj.groupId }, after: { groupId: null } });
  for (const light of state.lights) if (idSet.has(light.id) && light.groupId && !isItemEffectivelyLocked(light, state.groups)) patches.push({ kind: 'light', id: light.id, before: { groupId: light.groupId }, after: { groupId: null } });
  for (const text of state.texts) if (idSet.has(text.id) && text.groupId && !isItemEffectivelyLocked(text, state.groups)) patches.push({ kind: 'text', id: text.id, before: { groupId: text.groupId }, after: { groupId: null } });
  for (const spline of state.splines) if (idSet.has(spline.id) && spline.groupId && !isItemEffectivelyLocked(spline, state.groups)) patches.push({ kind: 'spline', id: spline.id, before: { groupId: spline.groupId }, after: { groupId: null } });
  if (patches.length === 0) return null;

  const groupsBefore = cloneLevel3dGroups(state.groups);
  const updated = applyBatchItemPatches(state, patches, 'after');
  const groupsAfter = pruneEmptyGroups(groupsBefore, updated.objects, updated.lights, updated.texts, updated.splines);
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
    const existing = groupIdRemap.get(gid);
    if (existing) return existing;
    const srcGroup = state.groups.find((g) => g.id === gid);
    if (!srcGroup) return null;
    const nextId = makeLevel3dId('grp');
    groupIdRemap.set(gid, nextId);
    newGroups.push({ id: nextId, name: `${srcGroup.name} Copy`, collapsed: false, hidden: false, locked: false });
    return nextId;
  };

  const newObjects: SceneObject3d[] = [];
  const newLights: SceneLight3d[] = [];
  const newTexts: SceneText3d[] = [];
  const newSplines: SceneSpline3d[] = [];
  for (const obj of state.objects) if (idSet.has(obj.id)) newObjects.push({ ...cloneSceneObject3d(obj), id: makeLevel3dId('obj'), name: `${obj.name} Copy`, groupId: mapGroupId(obj.groupId), locked: false, position: { ...obj.position, x: round3d(obj.position.x + off) } });
  for (const light of state.lights) if (idSet.has(light.id)) newLights.push({ ...cloneSceneLight3d(light), id: makeLevel3dId('light'), name: `${light.name} Copy`, groupId: mapGroupId(light.groupId), locked: false, position: { ...light.position, x: round3d(light.position.x + off) } });
  for (const text of state.texts) if (idSet.has(text.id)) newTexts.push({ ...cloneSceneText3d(text), id: makeLevel3dId('txt'), name: `${text.name} Copy`, groupId: mapGroupId(text.groupId), locked: false, position: { ...text.position, x: round3d(text.position.x + off) } });
  for (const spline of state.splines) if (idSet.has(spline.id)) newSplines.push({ ...cloneSceneSpline3d(spline), id: makeLevel3dId('spline'), name: `${spline.name} Copy`, groupId: mapGroupId(spline.groupId), locked: false, points: translateSplinePoints(spline.points, off, 0, 0) });

  const nextSelectedIds = [...newObjects.map((o) => o.id), ...newLights.map((l) => l.id), ...newTexts.map((t) => t.id), ...newSplines.map((s) => s.id)];
  if (nextSelectedIds.length === 0) return null;

  const groupsBefore = cloneLevel3dGroups(state.groups);
  const groupsAfter = [...groupsBefore, ...newGroups];
  const objects = [...state.objects, ...newObjects];
  const lights = [...state.lights, ...newLights];
  const texts = [...state.texts, ...newTexts];
  const splines = [...state.splines, ...newSplines];
  const command: Level3dCommand = {
    type: 'batch-add',
    objects: newObjects.map(cloneSceneObject3d), lights: newLights.map(cloneSceneLight3d),
    texts: newTexts.map(cloneSceneText3d), splines: newSplines.map(cloneSceneSpline3d),
    groupsBefore, groupsAfter, prevSelectedIds: [...state.selectedIds], nextSelectedIds,
  };
  return { command, nextState: { objects, lights, texts, splines, groups: groupsAfter, ...syncPrimarySelection(nextSelectedIds, objects, lights, texts, splines) } };
}

export function buildDeleteSelectedAction(state: BatchActionSlice): BatchActionResult | null {
  const idSet = new Set(state.selectedIds);
  const rmObjects: Array<{ item: SceneObject3d; index: number }> = [];
  const rmLights: Array<{ item: SceneLight3d; index: number }> = [];
  const rmTexts: Array<{ item: SceneText3d; index: number }> = [];
  const rmSplines: Array<{ item: SceneSpline3d; index: number }> = [];

  state.objects.forEach((item, index) => { if (idSet.has(item.id) && !isItemEffectivelyLocked(item, state.groups)) rmObjects.push({ item: cloneSceneObject3d(item), index }); });
  state.lights.forEach((item, index) => { if (idSet.has(item.id) && !isItemEffectivelyLocked(item, state.groups)) rmLights.push({ item: cloneSceneLight3d(item), index }); });
  state.texts.forEach((item, index) => { if (idSet.has(item.id) && !isItemEffectivelyLocked(item, state.groups)) rmTexts.push({ item: cloneSceneText3d(item), index }); });
  state.splines.forEach((item, index) => { if (idSet.has(item.id) && !isItemEffectivelyLocked(item, state.groups)) rmSplines.push({ item: cloneSceneSpline3d(item), index }); });
  if (rmObjects.length === 0 && rmLights.length === 0 && rmTexts.length === 0 && rmSplines.length === 0) return null;

  const delObjIds = new Set(rmObjects.map((r) => r.item.id));
  const delLightIds = new Set(rmLights.map((r) => r.item.id));
  const delTextIds = new Set(rmTexts.map((r) => r.item.id));
  const delSplineIds = new Set(rmSplines.map((r) => r.item.id));
  const objects = state.objects.filter((o) => !delObjIds.has(o.id));
  const lights = state.lights.filter((l) => !delLightIds.has(l.id));
  const texts = state.texts.filter((t) => !delTextIds.has(t.id));
  const splines = state.splines.filter((s) => !delSplineIds.has(s.id));
  const groupsBefore = cloneLevel3dGroups(state.groups);
  const groupsAfter = pruneEmptyGroups(groupsBefore, objects, lights, texts, splines);
  const nextSelectedIds = state.selectedIds.filter((id) => !delObjIds.has(id) && !delLightIds.has(id) && !delTextIds.has(id) && !delSplineIds.has(id));
  const command: Level3dCommand = {
    type: 'batch-remove', objects: rmObjects, lights: rmLights, texts: rmTexts, splines: rmSplines,
    groupsBefore, groupsAfter, prevSelectedIds: [...state.selectedIds], nextSelectedIds,
  };
  return { command, nextState: { objects, lights, texts, splines, groups: groupsAfter, ...syncPrimarySelection(nextSelectedIds, objects, lights, texts, splines) } };
}

export function buildToggleItemFieldAction(state: BatchActionSlice, id: string, field: 'hidden' | 'locked'): BatchActionResult | null {
  const o = state.objects.find((x) => x.id === id);
  if (o) { const p: BatchItemPatch = { kind: 'object', id, before: { [field]: Boolean(o[field]) }, after: { [field]: !o[field] } }; return { command: { type: 'batch-update', patches: [p] }, nextState: applyBatchItemPatches(state, [p], 'after') }; }
  const l = state.lights.find((x) => x.id === id);
  if (l) { const p: BatchItemPatch = { kind: 'light', id, before: { [field]: Boolean(l[field]) }, after: { [field]: !l[field] } }; return { command: { type: 'batch-update', patches: [p] }, nextState: applyBatchItemPatches(state, [p], 'after') }; }
  const t = state.texts.find((x) => x.id === id);
  if (t) { const p: BatchItemPatch = { kind: 'text', id, before: { [field]: Boolean(t[field]) }, after: { [field]: !t[field] } }; return { command: { type: 'batch-update', patches: [p] }, nextState: applyBatchItemPatches(state, [p], 'after') }; }
  const s = state.splines.find((x) => x.id === id);
  if (s) { const p: BatchItemPatch = { kind: 'spline', id, before: { [field]: Boolean(s[field]) }, after: { [field]: !s[field] } }; return { command: { type: 'batch-update', patches: [p] }, nextState: applyBatchItemPatches(state, [p], 'after') }; }
  return null;
}

export function buildSetSelectionFieldAction(state: BatchActionSlice, field: 'hidden' | 'locked', value: boolean): BatchActionResult | null {
  const idSet = new Set(state.selectedIds);
  const patches: BatchItemPatch[] = [];
  for (const o of state.objects) if (idSet.has(o.id) && Boolean(o[field]) !== value) patches.push({ kind: 'object', id: o.id, before: { [field]: Boolean(o[field]) }, after: { [field]: value } });
  for (const l of state.lights) if (idSet.has(l.id) && Boolean(l[field]) !== value) patches.push({ kind: 'light', id: l.id, before: { [field]: Boolean(l[field]) }, after: { [field]: value } });
  for (const t of state.texts) if (idSet.has(t.id) && Boolean(t[field]) !== value) patches.push({ kind: 'text', id: t.id, before: { [field]: Boolean(t[field]) }, after: { [field]: value } });
  for (const s of state.splines) if (idSet.has(s.id) && Boolean(s[field]) !== value) patches.push({ kind: 'spline', id: s.id, before: { [field]: Boolean(s[field]) }, after: { [field]: value } });
  if (patches.length === 0) return null;
  return { command: { type: 'batch-update', patches }, nextState: applyBatchItemPatches(state, patches, 'after') };
}

export function buildToggleGroupFieldAction(state: BatchActionSlice, groupId: string, field: 'hidden' | 'locked'): BatchActionResult | null {
  const idx = state.groups.findIndex((g) => g.id === groupId);
  if (idx < 0) return null;
  const before = cloneLevel3dGroups(state.groups);
  const after = cloneLevel3dGroups(state.groups);
  after[idx] = { ...after[idx]!, [field]: !Boolean(after[idx]![field]) };
  return { command: { type: 'update-groups', before, after }, nextState: { groups: after } };
}

export function buildRenameGroupAction(state: BatchActionSlice, groupId: string, name: string): BatchActionResult | null {
  const clean = name.trim();
  const idx = state.groups.findIndex((g) => g.id === groupId);
  if (!clean || idx < 0 || state.groups[idx]!.name === clean) return null;
  const before = cloneLevel3dGroups(state.groups);
  const after = cloneLevel3dGroups(state.groups);
  after[idx] = { ...after[idx]!, name: clean };
  return { command: { type: 'update-groups', before, after }, nextState: { groups: after } };
}

export function buildRenameItemAction(state: BatchActionSlice, id: string, name: string): BatchActionResult | null {
  const clean = name.trim();
  if (!clean) return null;
  const o = state.objects.find((x) => x.id === id);
  if (o && o.name !== clean) { const p: BatchItemPatch = { kind: 'object', id, before: { name: o.name }, after: { name: clean } }; return { command: { type: 'batch-update', patches: [p] }, nextState: applyBatchItemPatches(state, [p], 'after') }; }
  const l = state.lights.find((x) => x.id === id);
  if (l && l.name !== clean) { const p: BatchItemPatch = { kind: 'light', id, before: { name: l.name }, after: { name: clean } }; return { command: { type: 'batch-update', patches: [p] }, nextState: applyBatchItemPatches(state, [p], 'after') }; }
  const t = state.texts.find((x) => x.id === id);
  if (t && t.name !== clean) { const p: BatchItemPatch = { kind: 'text', id, before: { name: t.name }, after: { name: clean } }; return { command: { type: 'batch-update', patches: [p] }, nextState: applyBatchItemPatches(state, [p], 'after') }; }
  const s = state.splines.find((x) => x.id === id);
  if (s && s.name !== clean) { const p: BatchItemPatch = { kind: 'spline', id, before: { name: s.name }, after: { name: clean } }; return { command: { type: 'batch-update', patches: [p] }, nextState: applyBatchItemPatches(state, [p], 'after') }; }
  return null;
}

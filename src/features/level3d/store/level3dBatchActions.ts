import type { Level3dGroup, SceneLight3d, SceneObject3d, SceneText3d } from '../types';
import { applyBatchItemPatches, applyBatchLevel3dCommand } from './level3dBatchApply';
import {
  cloneLevel3dGroups,
  isItemEffectivelyLocked,
  pruneEmptyGroups,
  syncPrimarySelection,
} from './level3dGroupHelpers';
import type { BatchItemPatch, Level3dCommand } from './level3dHistory';
import { makeLevel3dId } from './level3dSpawnHelpers';
import {
  cloneSceneLight3d,
  cloneSceneObject3d,
  round3d,
  type Level3dHistorySlice,
} from './level3dStoreHelpers';
import { cloneSceneText3d } from './level3dTextHelpers';

export { applyBatchItemPatches, applyBatchLevel3dCommand };

export interface BatchActionSlice {
  objects: SceneObject3d[];
  lights: SceneLight3d[];
  texts: SceneText3d[];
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

  for (const obj of state.objects) {
    if (!idSet.has(obj.id) || isItemEffectivelyLocked(obj, state.groups)) continue;
    patches.push({ kind: 'object', id: obj.id, before: { groupId: obj.groupId ?? null }, after: { groupId: newGroupId } });
  }
  for (const light of state.lights) {
    if (!idSet.has(light.id) || isItemEffectivelyLocked(light, state.groups)) continue;
    patches.push({ kind: 'light', id: light.id, before: { groupId: light.groupId ?? null }, after: { groupId: newGroupId } });
  }
  for (const text of state.texts) {
    if (!idSet.has(text.id) || isItemEffectivelyLocked(text, state.groups)) continue;
    patches.push({ kind: 'text', id: text.id, before: { groupId: text.groupId ?? null }, after: { groupId: newGroupId } });
  }
  if (patches.length === 0) return null;

  const groupsBefore = cloneLevel3dGroups(state.groups);
  const newGroup: Level3dGroup = { id: newGroupId, name: baseName, collapsed: false, hidden: false, locked: false };
  const updated = applyBatchItemPatches(state, patches, 'after');
  const groupsAfter = pruneEmptyGroups([...groupsBefore, newGroup], updated.objects, updated.lights, updated.texts);
  const nextSelectedIds = patches.map((p) => p.id);
  const command: Level3dCommand = {
    type: 'batch-update', patches, groupsBefore, groupsAfter,
    prevSelectedIds: [...state.selectedIds], nextSelectedIds,
  };
  return { command, nextState: { ...updated, groups: groupsAfter, ...syncPrimarySelection(nextSelectedIds, updated.objects, updated.lights, updated.texts) } };
}

export function buildUngroupAction(state: BatchActionSlice): BatchActionResult | null {
  const idSet = new Set(state.selectedIds);
  const patches: BatchItemPatch[] = [];
  for (const obj of state.objects) {
    if (!idSet.has(obj.id) || !obj.groupId || isItemEffectivelyLocked(obj, state.groups)) continue;
    patches.push({ kind: 'object', id: obj.id, before: { groupId: obj.groupId }, after: { groupId: null } });
  }
  for (const light of state.lights) {
    if (!idSet.has(light.id) || !light.groupId || isItemEffectivelyLocked(light, state.groups)) continue;
    patches.push({ kind: 'light', id: light.id, before: { groupId: light.groupId }, after: { groupId: null } });
  }
  for (const text of state.texts) {
    if (!idSet.has(text.id) || !text.groupId || isItemEffectivelyLocked(text, state.groups)) continue;
    patches.push({ kind: 'text', id: text.id, before: { groupId: text.groupId }, after: { groupId: null } });
  }
  if (patches.length === 0) return null;

  const groupsBefore = cloneLevel3dGroups(state.groups);
  const updated = applyBatchItemPatches(state, patches, 'after');
  const groupsAfter = pruneEmptyGroups(groupsBefore, updated.objects, updated.lights, updated.texts);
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
  for (const obj of state.objects) {
    if (!idSet.has(obj.id)) continue;
    newObjects.push({ ...cloneSceneObject3d(obj), id: makeLevel3dId('obj'), name: `${obj.name} Copy`, groupId: mapGroupId(obj.groupId), locked: false, position: { ...obj.position, x: round3d(obj.position.x + off) } });
  }
  for (const light of state.lights) {
    if (!idSet.has(light.id)) continue;
    newLights.push({ ...cloneSceneLight3d(light), id: makeLevel3dId('light'), name: `${light.name} Copy`, groupId: mapGroupId(light.groupId), locked: false, position: { ...light.position, x: round3d(light.position.x + off) } });
  }
  for (const text of state.texts) {
    if (!idSet.has(text.id)) continue;
    newTexts.push({ ...cloneSceneText3d(text), id: makeLevel3dId('txt'), name: `${text.name} Copy`, groupId: mapGroupId(text.groupId), locked: false, position: { ...text.position, x: round3d(text.position.x + off) } });
  }
  const nextSelectedIds = [...newObjects.map((o) => o.id), ...newLights.map((l) => l.id), ...newTexts.map((t) => t.id)];
  if (nextSelectedIds.length === 0) return null;

  const groupsBefore = cloneLevel3dGroups(state.groups);
  const groupsAfter = [...groupsBefore, ...newGroups];
  const objects = [...state.objects, ...newObjects];
  const lights = [...state.lights, ...newLights];
  const texts = [...state.texts, ...newTexts];
  const command: Level3dCommand = {
    type: 'batch-add',
    objects: newObjects.map(cloneSceneObject3d),
    lights: newLights.map(cloneSceneLight3d),
    texts: newTexts.map(cloneSceneText3d),
    groupsBefore, groupsAfter, prevSelectedIds: [...state.selectedIds], nextSelectedIds,
  };
  return { command, nextState: { objects, lights, texts, groups: groupsAfter, ...syncPrimarySelection(nextSelectedIds, objects, lights, texts) } };
}

export function buildDeleteSelectedAction(state: BatchActionSlice): BatchActionResult | null {
  const idSet = new Set(state.selectedIds);
  const rmObjects: Array<{ item: SceneObject3d; index: number }> = [];
  const rmLights: Array<{ item: SceneLight3d; index: number }> = [];
  const rmTexts: Array<{ item: SceneText3d; index: number }> = [];

  state.objects.forEach((item, index) => {
    if (idSet.has(item.id) && !isItemEffectivelyLocked(item, state.groups)) rmObjects.push({ item: cloneSceneObject3d(item), index });
  });
  state.lights.forEach((item, index) => {
    if (idSet.has(item.id) && !isItemEffectivelyLocked(item, state.groups)) rmLights.push({ item: cloneSceneLight3d(item), index });
  });
  state.texts.forEach((item, index) => {
    if (idSet.has(item.id) && !isItemEffectivelyLocked(item, state.groups)) rmTexts.push({ item: cloneSceneText3d(item), index });
  });
  if (rmObjects.length === 0 && rmLights.length === 0 && rmTexts.length === 0) return null;

  const delObjIds = new Set(rmObjects.map((r) => r.item.id));
  const delLightIds = new Set(rmLights.map((r) => r.item.id));
  const delTextIds = new Set(rmTexts.map((r) => r.item.id));
  const objects = state.objects.filter((o) => !delObjIds.has(o.id));
  const lights = state.lights.filter((l) => !delLightIds.has(l.id));
  const texts = state.texts.filter((t) => !delTextIds.has(t.id));
  const groupsBefore = cloneLevel3dGroups(state.groups);
  const groupsAfter = pruneEmptyGroups(groupsBefore, objects, lights, texts);
  const nextSelectedIds = state.selectedIds.filter((id) => !delObjIds.has(id) && !delLightIds.has(id) && !delTextIds.has(id));
  const command: Level3dCommand = {
    type: 'batch-remove', objects: rmObjects, lights: rmLights, texts: rmTexts,
    groupsBefore, groupsAfter, prevSelectedIds: [...state.selectedIds], nextSelectedIds,
  };
  return { command, nextState: { objects, lights, texts, groups: groupsAfter, ...syncPrimarySelection(nextSelectedIds, objects, lights, texts) } };
}

export function buildToggleItemFieldAction(state: BatchActionSlice, id: string, field: 'hidden' | 'locked'): BatchActionResult | null {
  const obj = state.objects.find((o) => o.id === id);
  if (obj) {
    const prev = Boolean(obj[field]);
    const patch: BatchItemPatch = { kind: 'object', id, before: { [field]: prev }, after: { [field]: !prev } };
    return { command: { type: 'batch-update', patches: [patch] }, nextState: applyBatchItemPatches(state, [patch], 'after') };
  }
  const light = state.lights.find((l) => l.id === id);
  if (light) {
    const prev = Boolean(light[field]);
    const patch: BatchItemPatch = { kind: 'light', id, before: { [field]: prev }, after: { [field]: !prev } };
    return { command: { type: 'batch-update', patches: [patch] }, nextState: applyBatchItemPatches(state, [patch], 'after') };
  }
  const text = state.texts.find((t) => t.id === id);
  if (text) {
    const prev = Boolean(text[field]);
    const patch: BatchItemPatch = { kind: 'text', id, before: { [field]: prev }, after: { [field]: !prev } };
    return { command: { type: 'batch-update', patches: [patch] }, nextState: applyBatchItemPatches(state, [patch], 'after') };
  }
  return null;
}

export function buildSetSelectionFieldAction(state: BatchActionSlice, field: 'hidden' | 'locked', value: boolean): BatchActionResult | null {
  const idSet = new Set(state.selectedIds);
  const patches: BatchItemPatch[] = [];
  for (const o of state.objects) if (idSet.has(o.id) && Boolean(o[field]) !== value) patches.push({ kind: 'object', id: o.id, before: { [field]: Boolean(o[field]) }, after: { [field]: value } });
  for (const l of state.lights) if (idSet.has(l.id) && Boolean(l[field]) !== value) patches.push({ kind: 'light', id: l.id, before: { [field]: Boolean(l[field]) }, after: { [field]: value } });
  for (const t of state.texts) if (idSet.has(t.id) && Boolean(t[field]) !== value) patches.push({ kind: 'text', id: t.id, before: { [field]: Boolean(t[field]) }, after: { [field]: value } });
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
  const obj = state.objects.find((o) => o.id === id);
  if (obj && obj.name !== clean) {
    const patch: BatchItemPatch = { kind: 'object', id, before: { name: obj.name }, after: { name: clean } };
    return { command: { type: 'batch-update', patches: [patch] }, nextState: applyBatchItemPatches(state, [patch], 'after') };
  }
  const light = state.lights.find((l) => l.id === id);
  if (light && light.name !== clean) {
    const patch: BatchItemPatch = { kind: 'light', id, before: { name: light.name }, after: { name: clean } };
    return { command: { type: 'batch-update', patches: [patch] }, nextState: applyBatchItemPatches(state, [patch], 'after') };
  }
  const text = state.texts.find((t) => t.id === id);
  if (text && text.name !== clean) {
    const patch: BatchItemPatch = { kind: 'text', id, before: { name: text.name }, after: { name: clean } };
    return { command: { type: 'batch-update', patches: [patch] }, nextState: applyBatchItemPatches(state, [patch], 'after') };
  }
  return null;
}

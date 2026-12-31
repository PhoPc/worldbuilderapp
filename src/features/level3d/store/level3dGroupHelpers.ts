import { getCustomAssetMeta } from '../customAssets/customAssetRegistry';
import { computeObjectBoundingRadius } from '../primitives/primitiveGeometry';
import { computeSplineBoundingRadius, computeSplineCenter } from '../splines/splineMeshEngine';
import type {
  Level3dGroup,
  SceneItemKind,
  SceneLight3d,
  SceneObject3d,
  SceneSpline3d,
  SceneText3d,
  Vec3,
} from '../types';

export interface GroupableItemFlags {
  hidden?: boolean;
  locked?: boolean;
  groupId?: string | null;
}

export type SceneItemRef =
  | { kind: 'object'; item: SceneObject3d }
  | { kind: 'light'; item: SceneLight3d }
  | { kind: 'text'; item: SceneText3d }
  | { kind: 'spline'; item: SceneSpline3d };

export interface SelectionSyncFields {
  selectedIds: string[];
  selectedId: string | null;
  selectedObjectId: string | null;
  selectedLightId: string | null;
  selectedTextId: string | null;
  selectedSplineId: string | null;
}

export function cloneLevel3dGroup(group: Level3dGroup): Level3dGroup {
  return {
    id: group.id,
    name: group.name,
    ...(group.collapsed !== undefined ? { collapsed: group.collapsed } : {}),
    ...(group.hidden !== undefined ? { hidden: group.hidden } : {}),
    ...(group.locked !== undefined ? { locked: group.locked } : {}),
  };
}

export function cloneLevel3dGroups(groups: readonly Level3dGroup[]): Level3dGroup[] {
  return groups.map(cloneLevel3dGroup);
}

export function findGroupById(
  groupId: string | null | undefined,
  groups: readonly Level3dGroup[],
): Level3dGroup | null {
  if (!groupId) return null;
  return groups.find((g) => g.id === groupId) ?? null;
}

export function isGroupHidden(groupId: string | null | undefined, groups: readonly Level3dGroup[]): boolean {
  return Boolean(findGroupById(groupId, groups)?.hidden);
}

export function isGroupLocked(groupId: string | null | undefined, groups: readonly Level3dGroup[]): boolean {
  return Boolean(findGroupById(groupId, groups)?.locked);
}

export function isItemEffectivelyHidden(item: GroupableItemFlags, groups: readonly Level3dGroup[]): boolean {
  return Boolean(item.hidden) || isGroupHidden(item.groupId, groups);
}

export function isItemEffectivelyLocked(item: GroupableItemFlags, groups: readonly Level3dGroup[]): boolean {
  return Boolean(item.locked) || isGroupLocked(item.groupId, groups);
}

export function filterVisibleObjects(objects: readonly SceneObject3d[], groups: readonly Level3dGroup[]): SceneObject3d[] {
  return objects.filter((item) => !isItemEffectivelyHidden(item, groups));
}

export function filterVisibleLights(lights: readonly SceneLight3d[], groups: readonly Level3dGroup[]): SceneLight3d[] {
  return lights.filter((item) => !isItemEffectivelyHidden(item, groups));
}

export function filterVisibleTexts(texts: readonly SceneText3d[], groups: readonly Level3dGroup[]): SceneText3d[] {
  return texts.filter((item) => !isItemEffectivelyHidden(item, groups));
}

export function filterVisibleSplines(splines: readonly SceneSpline3d[], groups: readonly Level3dGroup[]): SceneSpline3d[] {
  return splines.filter((item) => !isItemEffectivelyHidden(item, groups));
}

export function findItemKindById(
  id: string | null | undefined,
  objects: readonly SceneObject3d[],
  lights: readonly SceneLight3d[],
  texts: readonly SceneText3d[],
  splines: readonly SceneSpline3d[] = [],
): SceneItemKind | null {
  if (!id) return null;
  if (objects.some((item) => item.id === id)) return 'object';
  if (lights.some((item) => item.id === id)) return 'light';
  if (texts.some((item) => item.id === id)) return 'text';
  if (splines.some((item) => item.id === id)) return 'spline';
  return null;
}

export function findSceneItemById(
  id: string | null | undefined,
  objects: readonly SceneObject3d[],
  lights: readonly SceneLight3d[],
  texts: readonly SceneText3d[],
  splines: readonly SceneSpline3d[] = [],
): SceneItemRef | null {
  if (!id) return null;
  const obj = objects.find((item) => item.id === id);
  if (obj) return { kind: 'object', item: obj };
  const light = lights.find((item) => item.id === id);
  if (light) return { kind: 'light', item: light };
  const text = texts.find((item) => item.id === id);
  if (text) return { kind: 'text', item: text };
  const spline = splines.find((item) => item.id === id);
  if (spline) return { kind: 'spline', item: spline };
  return null;
}

export function getGroupMemberIds(
  groupId: string,
  objects: readonly SceneObject3d[],
  lights: readonly SceneLight3d[],
  texts: readonly SceneText3d[],
  options?: { onlyVisible?: boolean; onlyUnlocked?: boolean; groups?: readonly Level3dGroup[] },
  splines: readonly SceneSpline3d[] = [],
): string[] {
  const groups = options?.groups ?? [];
  const check = (item: GroupableItemFlags): boolean => {
    if (item.groupId !== groupId) return false;
    if (options?.onlyVisible && isItemEffectivelyHidden(item, groups)) return false;
    if (options?.onlyUnlocked && isItemEffectivelyLocked(item, groups)) return false;
    return true;
  };
  const ids: string[] = [];
  for (const obj of objects) if (check(obj)) ids.push(obj.id);
  for (const light of lights) if (check(light)) ids.push(light.id);
  for (const text of texts) if (check(text)) ids.push(text.id);
  for (const spline of splines) if (check(spline)) ids.push(spline.id);
  return ids;
}

export function syncPrimarySelection(
  rawIds: readonly string[],
  objects: readonly SceneObject3d[],
  lights: readonly SceneLight3d[],
  texts: readonly SceneText3d[],
  splines: readonly SceneSpline3d[] = [],
): SelectionSyncFields {
  const validIds: string[] = [];
  const seen = new Set<string>();
  for (const id of rawIds) {
    if (!id || seen.has(id)) continue;
    if (!findItemKindById(id, objects, lights, texts, splines)) continue;
    seen.add(id);
    validIds.push(id);
  }
  const primaryId = validIds.length > 0 ? validIds[validIds.length - 1]! : null;
  const primaryKind = findItemKindById(primaryId, objects, lights, texts, splines);
  return {
    selectedIds: validIds,
    selectedId: primaryId,
    selectedObjectId: primaryKind === 'object' ? primaryId : null,
    selectedLightId: primaryKind === 'light' ? primaryId : null,
    selectedTextId: primaryKind === 'text' ? primaryId : null,
    selectedSplineId: primaryKind === 'spline' ? primaryId : null,
  };
}

export function pruneEmptyGroups(
  groups: readonly Level3dGroup[],
  objects: readonly SceneObject3d[],
  lights: readonly SceneLight3d[],
  texts: readonly SceneText3d[],
  splines: readonly SceneSpline3d[] = [],
): Level3dGroup[] {
  const used = new Set<string>();
  for (const obj of objects) if (obj.groupId) used.add(obj.groupId);
  for (const light of lights) if (light.groupId) used.add(light.groupId);
  for (const text of texts) if (text.groupId) used.add(text.groupId);
  for (const spline of splines) if (spline.groupId) used.add(spline.groupId);
  return groups.filter((group) => used.has(group.id));
}

export function computeSelectionBounds(
  selectedIds: readonly string[],
  objects: readonly SceneObject3d[],
  lights: readonly SceneLight3d[],
  texts: readonly SceneText3d[],
  splines: readonly SceneSpline3d[] = [],
): { center: Vec3; radius: number } | null {
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  let count = 0;

  const expand = (pos: Vec3, r: number) => {
    minX = Math.min(minX, pos.x - r);
    minY = Math.min(minY, pos.y - r);
    minZ = Math.min(minZ, pos.z - r);
    maxX = Math.max(maxX, pos.x + r);
    maxY = Math.max(maxY, pos.y + r);
    maxZ = Math.max(maxZ, pos.z + r);
    count += 1;
  };

  const idSet = new Set(selectedIds);
  for (const obj of objects) {
    if (!idSet.has(obj.id)) continue;
    const baseSize = obj.kind === 'custom' ? getCustomAssetMeta(obj.customAssetId)?.baseSize : undefined;
    expand(obj.position, computeObjectBoundingRadius(obj.kind, obj.scale, baseSize));
  }
  for (const light of lights) if (idSet.has(light.id)) expand(light.position, 1.5);
  for (const text of texts) if (idSet.has(text.id)) expand(text.position, 1.8);
  for (const spline of splines) {
    if (!idSet.has(spline.id)) continue;
    expand(computeSplineCenter(spline), computeSplineBoundingRadius(spline));
  }

  if (count === 0 || !Number.isFinite(minX)) return null;
  const center: Vec3 = { x: (minX + maxX) * 0.5, y: (minY + maxY) * 0.5, z: (minZ + maxZ) * 0.5 };
  const radius = Math.max(1.2, Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) * 0.5);
  return { center, radius };
}

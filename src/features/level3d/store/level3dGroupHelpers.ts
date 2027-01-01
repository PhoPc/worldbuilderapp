import { getCustomAssetMeta } from '../customAssets/customAssetRegistry';
import { computeObjectBoundingRadius } from '../primitives/primitiveGeometry';
import { computeSplineBoundingRadius, computeSplineCenter } from '../splines/splineMeshEngine';
import { computeMarkerBoundingRadius, computeMarkerCenter } from '../markers/markerStoreHelpers';
import type {
  Level3dGroup, SceneItemKind, SceneLight3d, SceneMarker3d, SceneObject3d, SceneScatter3d, SceneSpline3d, SceneText3d, Vec3,
} from '../types';
import { computeScatterBounds } from './level3dScatterHelpers';

export interface GroupableItemFlags {
  hidden?: boolean;
  locked?: boolean;
  groupId?: string | null;
}

export type SceneItemRef =
  | { kind: 'object'; item: SceneObject3d }
  | { kind: 'light'; item: SceneLight3d }
  | { kind: 'text'; item: SceneText3d }
  | { kind: 'spline'; item: SceneSpline3d }
  | { kind: 'scatter'; item: SceneScatter3d }
  | { kind: 'marker'; item: SceneMarker3d };

export interface SelectionSyncFields {
  selectedIds: string[];
  selectedId: string | null;
  selectedObjectId: string | null;
  selectedLightId: string | null;
  selectedTextId: string | null;
  selectedSplineId: string | null;
  selectedScatterId: string | null;
  selectedMarkerId: string | null;
}

export function cloneLevel3dGroup(group: Level3dGroup): Level3dGroup {
  return {
    id: group.id, name: group.name,
    ...(group.collapsed !== undefined ? { collapsed: group.collapsed } : {}),
    ...(group.hidden !== undefined ? { hidden: group.hidden } : {}),
    ...(group.locked !== undefined ? { locked: group.locked } : {}),
  };
}

export function cloneLevel3dGroups(groups: readonly Level3dGroup[]): Level3dGroup[] {
  return groups.map(cloneLevel3dGroup);
}

export function findGroupById(groupId: string | null | undefined, groups: readonly Level3dGroup[]): Level3dGroup | null {
  return groupId ? (groups.find((g) => g.id === groupId) ?? null) : null;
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

export function filterVisibleScatters(scatters: readonly SceneScatter3d[], groups: readonly Level3dGroup[]): SceneScatter3d[] {
  return scatters.filter((item) => !isItemEffectivelyHidden(item, groups));
}

export function filterVisibleMarkers(markers: readonly SceneMarker3d[], groups: readonly Level3dGroup[]): SceneMarker3d[] {
  return markers.filter((item) => !isItemEffectivelyHidden(item, groups));
}

export function findItemKindById(
  id: string | null | undefined,
  objects: readonly SceneObject3d[], lights: readonly SceneLight3d[], texts: readonly SceneText3d[],
  splines: readonly SceneSpline3d[] = [], scatters: readonly SceneScatter3d[] = [], markers: readonly SceneMarker3d[] = [],
): SceneItemKind | null {
  if (!id) return null;
  if (objects.some((item) => item.id === id)) return 'object';
  if (lights.some((item) => item.id === id)) return 'light';
  if (texts.some((item) => item.id === id)) return 'text';
  if (splines.some((item) => item.id === id)) return 'spline';
  if (scatters.some((item) => item.id === id)) return 'scatter';
  if (markers.some((item) => item.id === id)) return 'marker';
  return null;
}

export function findSceneItemById(
  id: string | null | undefined,
  objects: readonly SceneObject3d[], lights: readonly SceneLight3d[], texts: readonly SceneText3d[],
  splines: readonly SceneSpline3d[] = [], scatters: readonly SceneScatter3d[] = [], markers: readonly SceneMarker3d[] = [],
): SceneItemRef | null {
  if (!id) return null;
  const obj = objects.find((i) => i.id === id); if (obj) return { kind: 'object', item: obj };
  const light = lights.find((i) => i.id === id); if (light) return { kind: 'light', item: light };
  const text = texts.find((i) => i.id === id); if (text) return { kind: 'text', item: text };
  const spline = splines.find((i) => i.id === id); if (spline) return { kind: 'spline', item: spline };
  const scatter = scatters.find((i) => i.id === id); if (scatter) return { kind: 'scatter', item: scatter };
  const marker = markers.find((i) => i.id === id); if (marker) return { kind: 'marker', item: marker };
  return null;
}

export function getGroupMemberIds(
  groupId: string,
  objects: readonly SceneObject3d[], lights: readonly SceneLight3d[], texts: readonly SceneText3d[],
  options?: { onlyVisible?: boolean; onlyUnlocked?: boolean; groups?: readonly Level3dGroup[] },
  splines: readonly SceneSpline3d[] = [], scatters: readonly SceneScatter3d[] = [], markers: readonly SceneMarker3d[] = [],
): string[] {
  const groups = options?.groups ?? [];
  const check = (item: GroupableItemFlags): boolean => {
    if (item.groupId !== groupId) return false;
    if (options?.onlyVisible && isItemEffectivelyHidden(item, groups)) return false;
    if (options?.onlyUnlocked && isItemEffectivelyLocked(item, groups)) return false;
    return true;
  };
  const ids: string[] = [];
  for (const o of objects) if (check(o)) ids.push(o.id);
  for (const l of lights) if (check(l)) ids.push(l.id);
  for (const t of texts) if (check(t)) ids.push(t.id);
  for (const sp of splines) if (check(sp)) ids.push(sp.id);
  for (const sc of scatters) if (check(sc)) ids.push(sc.id);
  for (const m of markers) if (check(m)) ids.push(m.id);
  return ids;
}

export function syncPrimarySelection(
  rawIds: readonly string[],
  objects: readonly SceneObject3d[], lights: readonly SceneLight3d[], texts: readonly SceneText3d[],
  splines: readonly SceneSpline3d[] = [], scatters: readonly SceneScatter3d[] = [], markers: readonly SceneMarker3d[] = [],
): SelectionSyncFields {
  const validIds: string[] = [];
  const seen = new Set<string>();
  for (const id of rawIds) {
    if (!id || seen.has(id)) continue;
    if (!findItemKindById(id, objects, lights, texts, splines, scatters, markers)) continue;
    seen.add(id);
    validIds.push(id);
  }
  const primaryId = validIds.length > 0 ? validIds[validIds.length - 1]! : null;
  const primaryKind = findItemKindById(primaryId, objects, lights, texts, splines, scatters, markers);
  return {
    selectedIds: validIds,
    selectedId: primaryId,
    selectedObjectId: primaryKind === 'object' ? primaryId : null,
    selectedLightId: primaryKind === 'light' ? primaryId : null,
    selectedTextId: primaryKind === 'text' ? primaryId : null,
    selectedSplineId: primaryKind === 'spline' ? primaryId : null,
    selectedScatterId: primaryKind === 'scatter' ? primaryId : null,
    selectedMarkerId: primaryKind === 'marker' ? primaryId : null,
  };
}

export function pruneEmptyGroups(
  groups: readonly Level3dGroup[],
  objects: readonly SceneObject3d[], lights: readonly SceneLight3d[], texts: readonly SceneText3d[],
  splines: readonly SceneSpline3d[] = [], scatters: readonly SceneScatter3d[] = [], markers: readonly SceneMarker3d[] = [],
): Level3dGroup[] {
  const used = new Set<string>();
  for (const o of objects) if (o.groupId) used.add(o.groupId);
  for (const l of lights) if (l.groupId) used.add(l.groupId);
  for (const t of texts) if (t.groupId) used.add(t.groupId);
  for (const sp of splines) if (sp.groupId) used.add(sp.groupId);
  for (const sc of scatters) if (sc.groupId) used.add(sc.groupId);
  for (const m of markers) if (m.groupId) used.add(m.groupId);
  return groups.filter((group) => used.has(group.id));
}

export function computeSelectionBounds(
  selectedIds: readonly string[],
  objects: readonly SceneObject3d[], lights: readonly SceneLight3d[], texts: readonly SceneText3d[],
  splines: readonly SceneSpline3d[] = [], scatters: readonly SceneScatter3d[] = [], markers: readonly SceneMarker3d[] = [],
): { center: Vec3; radius: number } | null {
  let minX = Infinity; let minY = Infinity; let minZ = Infinity;
  let maxX = -Infinity; let maxY = -Infinity; let maxZ = -Infinity;
  let count = 0;

  const expand = (pos: Vec3, r: number) => {
    minX = Math.min(minX, pos.x - r); minY = Math.min(minY, pos.y - r); minZ = Math.min(minZ, pos.z - r);
    maxX = Math.max(maxX, pos.x + r); maxY = Math.max(maxY, pos.y + r); maxZ = Math.max(maxZ, pos.z + r);
    count += 1;
  };

  const idSet = new Set(selectedIds);
  for (const o of objects) {
    if (!idSet.has(o.id)) continue;
    const baseSize = o.kind === 'custom' ? getCustomAssetMeta(o.customAssetId)?.baseSize : undefined;
    expand(o.position, computeObjectBoundingRadius(o.kind, o.scale, baseSize));
  }
  for (const l of lights) if (idSet.has(l.id)) expand(l.position, 1.5);
  for (const t of texts) if (idSet.has(t.id)) expand(t.position, 1.8);
  for (const sp of splines) if (idSet.has(sp.id)) expand(computeSplineCenter(sp), computeSplineBoundingRadius(sp));
  for (const sc of scatters) {
    if (!idSet.has(sc.id)) continue;
    const b = computeScatterBounds(sc);
    if (b) expand(b.center, b.radius);
  }
  for (const m of markers) {
    if (!idSet.has(m.id)) continue;
    expand(computeMarkerCenter(m), computeMarkerBoundingRadius(m));
  }

  if (count === 0 || !Number.isFinite(minX)) return null;
  return {
    center: { x: (minX + maxX) * 0.5, y: (minY + maxY) * 0.5, z: (minZ + maxZ) * 0.5 },
    radius: Math.max(1.2, Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) * 0.5),
  };
}

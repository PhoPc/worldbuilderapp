import { getCustomAssetMeta } from '../customAssets/customAssetRegistry';
import { makeLevel3dId } from '../store/level3dSpawnHelpers';
import { cloneSceneLight3d, cloneSceneObject3d, round3d } from '../store/level3dStoreHelpers';
import { cloneSceneText3d } from '../store/level3dTextHelpers';
import type {
  CustomAsset3d,
  SceneLight3d,
  SceneObject3d,
  SceneText3d,
  Vec3,
} from '../types';
import { computeSelectionBaseCenter, instantiatePrefabItems } from './prefabMath';

export { instantiatePrefabItems };

export const PREFABS_STORAGE_KEY = 'wb.level3d.prefabs.v1';
export const PREFABS_CHANGED_EVENT = 'wb3d:prefabs-changed';

export type PrefabObjectEntry = Omit<SceneObject3d, 'id' | 'groupId' | 'hidden' | 'locked'>;
export type PrefabLightEntry = Omit<SceneLight3d, 'id' | 'groupId' | 'hidden' | 'locked'>;
export type PrefabTextEntry = Omit<SceneText3d, 'id' | 'groupId' | 'hidden' | 'locked'>;

export interface PrefabCustomAssetRef {
  assetId: string;
  name: string;
  format: 'glb' | 'gltf' | 'obj';
}

export interface Prefab3d {
  id: string;
  schemaVersion: 1;
  name: string;
  createdAt: string;
  itemCount: number;
  objects: PrefabObjectEntry[];
  lights: PrefabLightEntry[];
  texts: PrefabTextEntry[];
  customAssetRefs: PrefabCustomAssetRef[];
}

export type PrefabSaveResult =
  | { ok: true; prefab: Prefab3d; prefabs: Prefab3d[] }
  | { ok: false; reason: 'empty' | 'quota' | 'storage' };

export function notifyPrefabsChanged(): void {
  window.dispatchEvent(new CustomEvent(PREFABS_CHANGED_EVENT));
}

function isQuotaError(err: unknown): boolean {
  if (err instanceof DOMException) {
    return err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED' || err.code === 22;
  }
  return false;
}

export function loadPrefabs(): Prefab3d[] {
  try {
    const raw = window.localStorage.getItem(PREFABS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is Prefab3d =>
        typeof entry === 'object' &&
        entry !== null &&
        typeof (entry as Prefab3d).id === 'string' &&
        typeof (entry as Prefab3d).name === 'string' &&
        Array.isArray((entry as Prefab3d).objects) &&
        Array.isArray((entry as Prefab3d).lights) &&
        Array.isArray((entry as Prefab3d).texts),
    );
  } catch {
    return [];
  }
}

export function savePrefabsList(prefabs: readonly Prefab3d[]): { ok: true } | { ok: false; reason: 'quota' | 'storage' } {
  try {
    window.localStorage.setItem(PREFABS_STORAGE_KEY, JSON.stringify(prefabs));
    notifyPrefabsChanged();
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: isQuotaError(err) ? 'quota' : 'storage' };
  }
}

export function deletePrefabById(id: string): Prefab3d[] {
  const next = loadPrefabs().filter((p) => p.id !== id);
  savePrefabsList(next);
  return next;
}

function stripMeta<T extends { id: string; groupId?: string | null; hidden?: boolean; locked?: boolean }>(
  item: T,
): Omit<T, 'id' | 'groupId' | 'hidden' | 'locked'> {
  const copy = { ...item };
  delete (copy as Partial<T>).id;
  delete (copy as Partial<T>).groupId;
  delete (copy as Partial<T>).hidden;
  delete (copy as Partial<T>).locked;
  return copy;
}

export function buildAndSavePrefabFromSelection(
  rawName: string,
  selectedIds: readonly string[],
  objects: readonly SceneObject3d[],
  lights: readonly SceneLight3d[],
  texts: readonly SceneText3d[],
  customAssets: readonly CustomAsset3d[],
): PrefabSaveResult {
  const idSet = new Set(selectedIds);
  const selObjects = objects.filter((o) => idSet.has(o.id));
  const selLights = lights.filter((l) => idSet.has(l.id));
  const selTexts = texts.filter((t) => idSet.has(t.id));
  const itemCount = selObjects.length + selLights.length + selTexts.length;
  if (itemCount === 0) return { ok: false, reason: 'empty' };

  const { cx, minY, cz } = computeSelectionBaseCenter(selObjects, selLights, selTexts);
  const relPos = (p: Vec3): Vec3 => ({
    x: round3d(p.x - cx),
    y: round3d(p.y - minY),
    z: round3d(p.z - cz),
  });

  const refMap = new Map<string, PrefabCustomAssetRef>();
  for (const obj of selObjects) {
    if (obj.kind === 'custom' && obj.customAssetId) {
      const meta = customAssets.find((a) => a.id === obj.customAssetId) ?? getCustomAssetMeta(obj.customAssetId);
      if (meta && !refMap.has(meta.id)) {
        refMap.set(meta.id, { assetId: meta.id, name: meta.name, format: meta.format });
      }
    }
  }

  const existing = loadPrefabs();
  const prefab: Prefab3d = {
    id: makeLevel3dId('prefab'),
    schemaVersion: 1,
    name: rawName.trim() || `Prefab ${existing.length + 1}`,
    createdAt: new Date().toISOString(),
    itemCount,
    objects: selObjects.map((o) => {
      const cloned = cloneSceneObject3d(o);
      cloned.position = relPos(cloned.position);
      return stripMeta(cloned);
    }),
    lights: selLights.map((l) => {
      const cloned = cloneSceneLight3d(l);
      cloned.position = relPos(cloned.position);
      return stripMeta(cloned);
    }),
    texts: selTexts.map((t) => {
      const cloned = cloneSceneText3d(t);
      cloned.position = relPos(cloned.position);
      return stripMeta(cloned);
    }),
    customAssetRefs: Array.from(refMap.values()),
  };

  const nextList = [prefab, ...existing];
  const saved = savePrefabsList(nextList);
  if (!saved.ok) return { ok: false, reason: saved.reason };
  return { ok: true, prefab, prefabs: nextList };
}

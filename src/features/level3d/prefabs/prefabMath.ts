import * as THREE from 'three';
import { getCustomAssetMeta } from '../customAssets/customAssetRegistry';
import { clampScale3d } from '../primitives/primitiveGeometry';
import { makeLevel3dId } from '../store/level3dSpawnHelpers';
import { round3d } from '../store/level3dStoreHelpers';
import type {
  CustomAsset3d,
  Level3dGroup,
  SceneLight3d,
  SceneObject3d,
  SceneText3d,
  Vec3,
} from '../types';
import type { Prefab3d } from './prefabStorage';

function expandObjectWorldBounds(obj: SceneObject3d, box: THREE.Box3): void {
  const sx = clampScale3d(obj.scale.x);
  const sy = clampScale3d(obj.scale.y);
  const sz = clampScale3d(obj.scale.z);
  const euler = new THREE.Euler(
    THREE.MathUtils.degToRad(obj.rotation.x),
    THREE.MathUtils.degToRad(obj.rotation.y),
    THREE.MathUtils.degToRad(obj.rotation.z),
    'XYZ',
  );
  const pos = new THREE.Vector3(obj.position.x, obj.position.y, obj.position.z);
  const corner = new THREE.Vector3();

  if (obj.kind === 'terrain') {
    let loH = 0;
    let hiH = 0;
    for (const h of obj.terrainHeights ?? []) {
      if (h < loH) loH = h;
      if (h > hiH) hiH = h;
    }
    const hx = sx * 0.5;
    const hz = sz * 0.5;
    for (const cx of [-hx, hx]) {
      for (const cy of [loH * sy, hiH * sy]) {
        for (const cz of [-hz, hz]) {
          corner.set(cx, cy, cz).applyEuler(euler).add(pos);
          box.expandByPoint(corner);
        }
      }
    }
    return;
  }

  if (obj.kind === 'floor') {
    const hx = sx * 0.5;
    const hz = sz * 0.5;
    for (const cx of [-hx, hx]) {
      for (const cz of [-hz, hz]) {
        corner.set(cx, 0, cz).applyEuler(euler).add(pos);
        box.expandByPoint(corner);
      }
    }
    return;
  }

  if (obj.kind === 'custom') {
    const base = getCustomAssetMeta(obj.customAssetId)?.baseSize ?? { x: 1, y: 1, z: 1 };
    const hx = base.x * sx * 0.5;
    const hz = base.z * sz * 0.5;
    const hy = base.y * sy;
    for (const cx of [-hx, hx]) {
      for (const cy of [0, hy]) {
        for (const cz of [-hz, hz]) {
          corner.set(cx, cy, cz).applyEuler(euler).add(pos);
          box.expandByPoint(corner);
        }
      }
    }
    return;
  }

  const hx = sx * 0.5;
  const hy = sy * 0.5;
  const hz = sz * 0.5;
  for (const cx of [-hx, hx]) {
    for (const cy of [-hy, hy]) {
      for (const cz of [-hz, hz]) {
        corner.set(cx, cy, cz).applyEuler(euler).add(pos);
        box.expandByPoint(corner);
      }
    }
  }
}

export function computeSelectionBaseCenter(
  selObjects: readonly SceneObject3d[],
  selLights: readonly SceneLight3d[],
  selTexts: readonly SceneText3d[],
): { cx: number; minY: number; cz: number } {
  const bounds = new THREE.Box3();
  for (const obj of selObjects) expandObjectWorldBounds(obj, bounds);
  for (const light of selLights) {
    bounds.expandByPoint(new THREE.Vector3(light.position.x, light.position.y, light.position.z));
  }
  for (const text of selTexts) {
    const sy = clampScale3d(text.scale.y);
    const pad = selObjects.length === 0 ? sy * 0.5 : 0;
    bounds.expandByPoint(new THREE.Vector3(text.position.x, text.position.y - pad, text.position.z));
  }
  return {
    cx: (bounds.min.x + bounds.max.x) * 0.5,
    minY: bounds.min.y,
    cz: (bounds.min.z + bounds.max.z) * 0.5,
  };
}

export function instantiatePrefabItems(
  prefab: Prefab3d,
  existingGroups: readonly Level3dGroup[],
  customAssets: readonly CustomAsset3d[],
  spawnPos: Vec3 | undefined,
  snapEnabled: boolean,
  stepScale: number,
): {
  group: Level3dGroup;
  objects: SceneObject3d[];
  lights: SceneLight3d[];
  texts: SceneText3d[];
  missingAssets: string[];
} {
  const snap = (v: number) => (snapEnabled ? Math.round(v / stepScale) * stepScale : v);
  const anchor: Vec3 = spawnPos
    ? { x: round3d(snap(spawnPos.x)), y: Math.max(0, round3d(spawnPos.y)), z: round3d(snap(spawnPos.z)) }
    : { x: 0, y: 0, z: 0 };

  const existingNames = new Set(existingGroups.map((g) => g.name));
  let groupName = prefab.name;
  let suffix = 2;
  while (existingNames.has(groupName)) {
    groupName = `${prefab.name} ${suffix}`;
    suffix += 1;
  }
  const group: Level3dGroup = { id: makeLevel3dId('grp'), name: groupName, collapsed: false, hidden: false, locked: false };
  const missingAssets: string[] = [];

  const objects: SceneObject3d[] = prefab.objects.map((entry) => {
    const pos: Vec3 = {
      x: round3d(entry.position.x + anchor.x),
      y: round3d(entry.position.y + anchor.y),
      z: round3d(entry.position.z + anchor.z),
    };
    if (entry.kind === 'custom') {
      const hasAsset =
        Boolean(entry.customAssetId) &&
        (customAssets.some((a) => a.id === entry.customAssetId) || Boolean(getCustomAssetMeta(entry.customAssetId)));
      if (!hasAsset) {
        const refMeta = prefab.customAssetRefs.find((r) => r.assetId === entry.customAssetId);
        const missingName = refMeta?.name ?? entry.name;
        if (!missingAssets.includes(missingName)) missingAssets.push(missingName);
        const sy = clampScale3d(entry.scale.y);
        return {
          ...entry,
          id: makeLevel3dId('obj'),
          name: `${entry.name} (Missing)`,
          kind: 'cube',
          customAssetId: null,
          colorTint: '#f59e0b',
          position: { x: pos.x, y: round3d(pos.y + sy * 0.5), z: pos.z },
          groupId: group.id,
          hidden: false,
          locked: false,
        };
      }
    }
    return { ...entry, id: makeLevel3dId('obj'), position: pos, groupId: group.id, hidden: false, locked: false };
  });

  const lights: SceneLight3d[] = prefab.lights.map((entry) => ({
    ...entry,
    id: makeLevel3dId('light'),
    position: {
      x: round3d(entry.position.x + anchor.x),
      y: round3d(entry.position.y + anchor.y),
      z: round3d(entry.position.z + anchor.z),
    },
    groupId: group.id,
    hidden: false,
    locked: false,
  }));

  const texts: SceneText3d[] = prefab.texts.map((entry) => ({
    ...entry,
    id: makeLevel3dId('txt'),
    position: {
      x: round3d(entry.position.x + anchor.x),
      y: round3d(entry.position.y + anchor.y),
      z: round3d(entry.position.z + anchor.z),
    },
    groupId: group.id,
    hidden: false,
    locked: false,
  }));

  return { group, objects, lights, texts, missingAssets };
}

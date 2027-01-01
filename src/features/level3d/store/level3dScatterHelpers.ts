import {
  MAX_SCATTER_INSTANCES,
  type ScatterBrushState,
  type ScatterInstance3d,
  type SceneScatter3d,
} from '../scatter/scatterTypes';
import type { Vec3 } from '../types';
import { makeLevel3dId } from './level3dSpawnHelpers';
import { round3d } from './level3dStoreHelpers';

export function cloneScatterInstance(inst: ScatterInstance3d): ScatterInstance3d {
  return {
    id: inst.id,
    position: { x: inst.position.x, y: inst.position.y, z: inst.position.z },
    rotationY: inst.rotationY,
    scale: inst.scale,
    tiltX: inst.tiltX,
    tiltZ: inst.tiltZ,
  };
}

export function cloneSceneScatter3d(layer: SceneScatter3d): SceneScatter3d {
  return {
    ...layer,
    instances: layer.instances.map(cloneScatterInstance),
  };
}

export function buildNewScatterLayer(
  existing: readonly SceneScatter3d[],
  brush: ScatterBrushState,
  labelPrefix: string,
): SceneScatter3d {
  const count = existing.filter(
    (l) =>
      l.sourceType === brush.sourceType &&
      (brush.sourceType === 'preset' ? l.presetKind === brush.presetKind : l.customAssetId === brush.customAssetId),
  ).length;
  return {
    id: makeLevel3dId('scatter'),
    name: `${labelPrefix} ${count + 1}`,
    sourceType: brush.sourceType,
    ...(brush.sourceType === 'preset' ? { presetKind: brush.presetKind } : { customAssetId: brush.customAssetId }),
    instances: [],
    colorTint: brush.colorTint || '#ffffff',
    enableCollision: brush.enableCollision,
  };
}

export function normalizeScatterPatch(patch: Partial<SceneScatter3d>): Partial<SceneScatter3d> {
  const next: Partial<SceneScatter3d> = { ...patch };
  if (patch.instances) {
    next.instances = patch.instances.slice(0, MAX_SCATTER_INSTANCES).map((inst) => ({
      ...inst,
      position: { x: round3d(inst.position.x), y: round3d(inst.position.y), z: round3d(inst.position.z) },
      scale: Math.max(0.05, Math.min(20, round3d(inst.scale))),
    }));
  }
  return next;
}

export function computeScatterBounds(layer: SceneScatter3d): { center: Vec3; radius: number } | null {
  if (layer.instances.length === 0) return null;
  let minX = Infinity; let minY = Infinity; let minZ = Infinity;
  let maxX = -Infinity; let maxY = -Infinity; let maxZ = -Infinity;
  for (const inst of layer.instances) {
    minX = Math.min(minX, inst.position.x - inst.scale);
    minY = Math.min(minY, inst.position.y);
    minZ = Math.min(minZ, inst.position.z - inst.scale);
    maxX = Math.max(maxX, inst.position.x + inst.scale);
    maxY = Math.max(maxY, inst.position.y + inst.scale * 2.5);
    maxZ = Math.max(maxZ, inst.position.z + inst.scale);
  }
  return {
    center: { x: (minX + maxX) * 0.5, y: (minY + maxY) * 0.5, z: (minZ + maxZ) * 0.5 },
    radius: Math.max(2, Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) * 0.5),
  };
}

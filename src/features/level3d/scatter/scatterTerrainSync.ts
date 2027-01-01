import * as THREE from 'three';
import { getTerrainHeightAtWorld, getTerrainNormalAtWorld } from '../primitives/terrainMorphEngine';
import { isItemEffectivelyHidden } from '../store/level3dGroupHelpers';
import type { BatchItemPatch } from '../store/level3dHistory';
import { cloneScatterInstance } from '../store/level3dScatterHelpers';
import type { Level3dGroup, SceneObject3d, SceneScatter3d } from '../types';
import type { ScatterInstance3d } from './scatterTypes';

export interface TerrainScatterTrackPlan {
  beforeByLayer: Map<string, ScatterInstance3d[]>;
  groundedIndicesByLayer: Map<string, Set<number>>;
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

export function captureTerrainScatterTrackPlan(
  terrainObj: SceneObject3d,
  beforeHeights: readonly number[],
  scatters: readonly SceneScatter3d[],
  groups: readonly Level3dGroup[],
  tolerance = 0.25,
): TerrainScatterTrackPlan {
  const beforeByLayer = new Map<string, ScatterInstance3d[]>();
  const groundedIndicesByLayer = new Map<string, Set<number>>();
  if (scatters.length === 0) return { beforeByLayer, groundedIndicesByLayer };

  const proxy: SceneObject3d = { ...terrainObj, terrainHeights: beforeHeights as number[] };
  for (let i = 0; i < scatters.length; i += 1) {
    const layer = scatters[i]!;
    if (isItemEffectivelyHidden(layer, groups) || layer.instances.length === 0) continue;

    const grounded = new Set<number>();
    for (let j = 0; j < layer.instances.length; j += 1) {
      const inst = layer.instances[j]!;
      const th = getTerrainHeightAtWorld(proxy, inst.position.x, inst.position.z);
      if (th !== null && Math.abs(inst.position.y - th) <= tolerance) {
        grounded.add(j);
      }
    }

    if (grounded.size > 0) {
      beforeByLayer.set(layer.id, layer.instances.map(cloneScatterInstance));
      groundedIndicesByLayer.set(layer.id, grounded);
    }
  }

  return { beforeByLayer, groundedIndicesByLayer };
}

export function buildSyncedScatterPatches(
  terrainObj: SceneObject3d,
  nextHeights: readonly number[],
  plan: TerrainScatterTrackPlan | null,
  alignNormal: boolean,
): BatchItemPatch[] {
  if (!plan || plan.groundedIndicesByLayer.size === 0) return [];

  const proxy: SceneObject3d = { ...terrainObj, terrainHeights: nextHeights as number[] };
  const patches: BatchItemPatch[] = [];

  plan.groundedIndicesByLayer.forEach((groundedSet, layerId) => {
    const beforeList = plan.beforeByLayer.get(layerId);
    if (!beforeList) return;

    let anyChanged = false;
    const nextList: ScatterInstance3d[] = beforeList.map((inst, idx) => {
      if (!groundedSet.has(idx)) return cloneScatterInstance(inst);
      const newY = getTerrainHeightAtWorld(proxy, inst.position.x, inst.position.z);
      if (newY === null) return cloneScatterInstance(inst);

      const ry = round3(newY);
      let nextTiltX = inst.tiltX;
      let nextTiltZ = inst.tiltZ;
      if (alignNormal || Math.abs(inst.tiltX) > 0.01 || Math.abs(inst.tiltZ) > 0.01) {
        const n = getTerrainNormalAtWorld(proxy, inst.position.x, inst.position.z);
        if (n) {
          nextTiltX = round3(THREE.MathUtils.radToDeg(Math.atan2(n.z, n.y)));
          nextTiltZ = round3(THREE.MathUtils.radToDeg(-Math.atan2(n.x, n.y)));
        }
      }

      if (
        Math.abs(ry - inst.position.y) > 0.0005 ||
        Math.abs(nextTiltX - inst.tiltX) > 0.005 ||
        Math.abs(nextTiltZ - inst.tiltZ) > 0.005
      ) {
        anyChanged = true;
      }
      return {
        ...inst,
        position: { x: inst.position.x, y: ry, z: inst.position.z },
        tiltX: nextTiltX,
        tiltZ: nextTiltZ,
      };
    });

    if (anyChanged) {
      patches.push({
        kind: 'scatter',
        id: layerId,
        before: { instances: beforeList.map(cloneScatterInstance) },
        after: { instances: nextList },
      });
    }
  });

  return patches;
}

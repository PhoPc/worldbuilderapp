import * as THREE from 'three';
import { isCsgCutout } from '../primitives/csgEngine';
import { buildScatterCollisionEntries, disposeTempCollisionMeshes } from '../scatter/scatterCollision';
import type { SceneObject3d, SceneScatter3d, SceneSpline3d } from '../types';
import { ensureBvhInitialized, ensureGeometryBvh } from './bvhSetup';

export interface WalkMeshEntry {
  mesh: THREE.Mesh;
  box: THREE.Box3;
}

export interface WalkCollisionCache {
  entries: WalkMeshEntry[];
  terrains: SceneObject3d[];
  tempMeshes?: THREE.Mesh[];
}

export function disposeWalkCollisionCache(cache: WalkCollisionCache): void {
  if (cache.tempMeshes && cache.tempMeshes.length > 0) {
    disposeTempCollisionMeshes(cache.tempMeshes);
    cache.tempMeshes = [];
  }
}

export function collectWalkCollisionCache(
  objects: readonly SceneObject3d[],
  objectMap: Map<string, THREE.Object3D>,
  splines: readonly SceneSpline3d[] = [],
  scatters: readonly SceneScatter3d[] = [],
): WalkCollisionCache {
  ensureBvhInitialized();
  const entries: WalkMeshEntry[] = [];
  const terrains: SceneObject3d[] = [];

  const pushRoot = (root: THREE.Object3D | undefined) => {
    if (!root) return;
    root.updateMatrixWorld(true);
    root.traverse((child) => {
      if (!(child instanceof THREE.Mesh) || !child.visible) return;
      if (child.userData?.kind === 'text3d' || child.userData?.noCollision || child.userData?.isCutout || child.userData?.isScatter || child.userData?.isMarker) return;
      ensureGeometryBvh(child.geometry);
      const box = new THREE.Box3().setFromObject(child);
      if (!box.isEmpty()) entries.push({ mesh: child, box });
    });
  };

  for (let i = 0; i < objects.length; i += 1) {
    const obj = objects[i]!;
    if (obj.hidden || isCsgCutout(obj)) continue;
    if (obj.kind === 'terrain') { terrains.push(obj); continue; }
    pushRoot(objectMap.get(obj.id));
  }

  for (let i = 0; i < splines.length; i += 1) {
    const spline = splines[i]!;
    if (spline.hidden) continue;
    pushRoot(objectMap.get(spline.id));
  }

  const scatterCol = buildScatterCollisionEntries(scatters);
  for (let i = 0; i < scatterCol.entries.length; i += 1) {
    entries.push(scatterCol.entries[i]!);
  }

  return { entries, terrains, tempMeshes: scatterCol.tempMeshes };
}

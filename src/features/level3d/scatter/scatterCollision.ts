import * as THREE from 'three';
import { getCustomAssetMeta } from '../customAssets/customAssetRegistry';
import { disposeGeometryBvh, ensureGeometryBvh } from '../scene/bvhSetup';
import type { SceneScatter3d } from './scatterTypes';

export interface ScatterCollisionResult {
  entries: Array<{ mesh: THREE.Mesh; box: THREE.Box3 }>;
  tempMeshes: THREE.Mesh[];
}

function appendHexCylinder(
  out: number[],
  cx: number,
  y0: number,
  cz: number,
  radius: number,
  height: number,
): void {
  const sides = 6;
  const y1 = y0 + height;
  for (let i = 0; i < sides; i += 1) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const x0 = cx + Math.cos(a0) * radius;
    const z0 = cz + Math.sin(a0) * radius;
    const x1 = cx + Math.cos(a1) * radius;
    const z1 = cz + Math.sin(a1) * radius;
    // Side quad
    out.push(x0, y0, z0, x1, y0, z1, x1, y1, z1, x0, y0, z0, x1, y1, z1, x0, y1, z0);
    // Top cap
    out.push(cx, y1, cz, x0, y1, z0, x1, y1, z1);
  }
}

export function buildScatterCollisionEntries(
  scatters: readonly SceneScatter3d[],
): ScatterCollisionResult {
  const entries: Array<{ mesh: THREE.Mesh; box: THREE.Box3 }> = [];
  const tempMeshes: THREE.Mesh[] = [];

  for (let i = 0; i < scatters.length; i += 1) {
    const layer = scatters[i]!;
    if (layer.hidden || !layer.enableCollision || layer.instances.length === 0) continue;

    let baseRadius = 0.32;
    let baseHeight = 2.4;
    if (layer.sourceType === 'preset') {
      if (layer.presetKind === 'rock') {
        baseRadius = 0.58;
        baseHeight = 1.05;
      } else if (layer.presetKind === 'bush') {
        baseRadius = 0.48;
        baseHeight = 0.85;
      } else if (layer.presetKind === 'grass') {
        continue;
      }
    } else {
      const meta = getCustomAssetMeta(layer.customAssetId);
      if (meta) {
        baseRadius = Math.max(0.22, Math.max(meta.baseSize.x, meta.baseSize.z) * 0.42);
        baseHeight = Math.max(0.6, meta.baseSize.y);
      } else {
        baseRadius = 0.5;
        baseHeight = 1.2;
      }
    }

    const pos: number[] = [];
    for (let j = 0; j < layer.instances.length; j += 1) {
      const inst = layer.instances[j]!;
      const r = baseRadius * inst.scale;
      const h = baseHeight * inst.scale;
      appendHexCylinder(pos, inst.position.x, inst.position.y - 0.15, inst.position.z, r, h + 0.15);
    }

    if (pos.length < 9) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    ensureGeometryBvh(geo);

    const mesh = new THREE.Mesh(geo);
    mesh.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(mesh);
    if (!box.isEmpty()) {
      entries.push({ mesh, box });
      tempMeshes.push(mesh);
    } else {
      disposeGeometryBvh(geo);
      geo.dispose();
    }
  }

  return { entries, tempMeshes };
}

export function disposeTempCollisionMeshes(tempMeshes: readonly THREE.Mesh[]): void {
  for (let i = 0; i < tempMeshes.length; i += 1) {
    const m = tempMeshes[i]!;
    disposeGeometryBvh(m.geometry);
    m.geometry.dispose();
  }
}

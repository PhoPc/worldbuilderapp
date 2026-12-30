import * as THREE from 'three';
import {
  acceleratedRaycast,
  computeBoundsTree,
  disposeBoundsTree,
  type MeshBVH,
} from 'three-mesh-bvh';

type BvhGeometry = THREE.BufferGeometry & {
  boundsTree?: MeshBVH;
  computeBoundsTree?: () => void;
  disposeBoundsTree?: () => void;
};

let patched = false;

export function ensureBvhInitialized(): void {
  if (patched) return;
  const proto = THREE.BufferGeometry.prototype as BvhGeometry;
  proto.computeBoundsTree = computeBoundsTree;
  proto.disposeBoundsTree = disposeBoundsTree;
  THREE.Mesh.prototype.raycast = acceleratedRaycast;
  patched = true;
}

export function ensureGeometryBvh(geometry: THREE.BufferGeometry): void {
  ensureBvhInitialized();
  const pos = geometry.getAttribute('position');
  if (!pos || pos.count < 3) return;
  const bvhGeo = geometry as BvhGeometry;
  if (!bvhGeo.boundsTree) {
    bvhGeo.computeBoundsTree?.();
  }
}

export function disposeGeometryBvh(geometry: THREE.BufferGeometry): void {
  const bvhGeo = geometry as BvhGeometry;
  if (bvhGeo.boundsTree) {
    bvhGeo.disposeBoundsTree?.();
  }
}

import * as THREE from 'three';
import { getTerrainHeightAtWorld } from '../primitives/terrainMorphEngine';
import type { SceneObject3d } from '../types';
import { ensureBvhInitialized, ensureGeometryBvh } from './bvhSetup';

export const PLAYER_EYE_HEIGHT = 1.65;
export const PLAYER_HEIGHT = 1.8;
export const PLAYER_RADIUS = 0.32;
export const STEP_HEIGHT = 0.5;
export const WALK_SPEED = 4.6;
export const SPRINT_SPEED = 7.8;
export const JUMP_VELOCITY = 6.0;
export const GRAVITY = -16.5;

const MAX_SUBSTEP_DIST = 0.14;
const MAX_SUBSTEPS = 6;
const RAY_HEIGHTS = [0.55, 1.25] as const;
const FAN_ANGLES = [0, 0.610865, -0.610865] as const; // 0, ±35°
const FOOT_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [0, 0.22],
  [0.19, -0.11],
  [-0.19, -0.11],
];

export interface WalkMeshEntry {
  mesh: THREE.Mesh;
  box: THREE.Box3;
}

export interface WalkCollisionCache {
  entries: WalkMeshEntry[];
  terrains: SceneObject3d[];
}

export interface WalkPhysicsState {
  x: number;
  feetY: number;
  z: number;
  vy: number;
  grounded: boolean;
}

export interface WalkInput {
  forward: number;
  right: number;
  sprint: boolean;
  jump: boolean;
  yawRad: number;
}

// Reusable module-level scratch objects (zero per-frame allocations)
const raycaster = new THREE.Raycaster() as THREE.Raycaster & { firstHitOnly?: boolean };
raycaster.firstHitOnly = true;

const queryBox = new THREE.Box3();
const tmpOrigin = new THREE.Vector3();
const tmpDir = new THREE.Vector3();
const tmpNormal = new THREE.Vector3();
const tmpNormalMat = new THREE.Matrix3();
const savedSides: Array<{ mat: THREE.Material; side: THREE.Side }> = [];
const hitBuffer: THREE.Intersection[] = [];
const nearbyMeshes: THREE.Mesh[] = [];

export function collectWalkCollisionCache(
  objects: readonly SceneObject3d[],
  objectMap: Map<string, THREE.Object3D>,
): WalkCollisionCache {
  ensureBvhInitialized();
  const entries: WalkMeshEntry[] = [];
  const terrains: SceneObject3d[] = [];

  for (let i = 0; i < objects.length; i += 1) {
    const obj = objects[i]!;
    // Terrain uses O(1) bilinear height sampling instead of triangle raycasting
    if (obj.kind === 'terrain') {
      terrains.push(obj);
      continue;
    }
    const root = objectMap.get(obj.id);
    if (!root) continue;
    root.updateMatrixWorld(true);
    root.traverse((child) => {
      if (!(child instanceof THREE.Mesh) || !child.visible) return;
      if (child.userData?.kind === 'text3d' || child.userData?.noCollision) return;
      ensureGeometryBvh(child.geometry);
      const box = new THREE.Box3().setFromObject(child);
      if (!box.isEmpty()) entries.push({ mesh: child, box });
    });
  }

  return { entries, terrains };
}

function gatherNearbyMeshes(
  entries: readonly WalkMeshEntry[],
  x: number,
  feetY: number,
  z: number,
  reachXZ: number,
  reachDown: number,
  reachUp: number,
): THREE.Mesh[] {
  nearbyMeshes.length = 0;
  queryBox.min.set(x - reachXZ, feetY - reachDown, z - reachXZ);
  queryBox.max.set(x + reachXZ, feetY + reachUp, z + reachXZ);
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i]!;
    if (entry.box.intersectsBox(queryBox)) nearbyMeshes.push(entry.mesh);
  }
  return nearbyMeshes;
}

function raycastDoubleSide(
  meshes: THREE.Mesh[],
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  far: number,
): THREE.Intersection | null {
  if (meshes.length === 0) return null;
  tmpOrigin.set(ox, oy, oz);
  tmpDir.set(dx, dy, dz).normalize();
  raycaster.set(tmpOrigin, tmpDir);
  raycaster.near = 0;
  raycaster.far = far;
  raycaster.firstHitOnly = true;

  savedSides.length = 0;
  hitBuffer.length = 0;
  try {
    for (let i = 0; i < meshes.length; i += 1) {
      const m = meshes[i]!.material;
      if (Array.isArray(m)) {
        for (let j = 0; j < m.length; j += 1) {
          const item = m[j]!;
          savedSides.push({ mat: item, side: item.side });
          item.side = THREE.DoubleSide;
        }
      } else if (m) {
        savedSides.push({ mat: m, side: m.side });
        m.side = THREE.DoubleSide;
      }
    }
    raycaster.intersectObjects(meshes, false, hitBuffer);
    return hitBuffer.length > 0 ? hitBuffer[0]! : null;
  } finally {
    for (let i = 0; i < savedSides.length; i += 1) {
      const rec = savedSides[i]!;
      rec.mat.side = rec.side;
    }
    savedSides.length = 0;
  }
}

function getWorldNormal(hit: THREE.Intersection, out: THREE.Vector3): THREE.Vector3 {
  if (!hit.face) return out.set(0, 1, 0);
  tmpNormalMat.getNormalMatrix(hit.object.matrixWorld);
  return out.copy(hit.face.normal).applyMatrix3(tmpNormalMat).normalize();
}

function resolveHorizontalSubstep(
  x: number,
  feetY: number,
  z: number,
  stepDx: number,
  stepDz: number,
  meshes: THREE.Mesh[],
): { x: number; z: number } {
  let sx = stepDx;
  let sz = stepDz;
  const stepLen = Math.hypot(sx, sz);
  if (stepLen < 1e-5 || meshes.length === 0) return { x: x + sx, z: z + sz };

  const mx = sx / stepLen;
  const mz = sz / stepLen;
  const far = stepLen + PLAYER_RADIUS + 0.04;

  // Budget: 3 directions (0°, ±35°) × 2 heights (0.55m knee, 1.25m chest) = max 6 BVH rays
  for (let a = 0; a < FAN_ANGLES.length; a += 1) {
    const ca = Math.cos(FAN_ANGLES[a]!);
    const sa = Math.sin(FAN_ANGLES[a]!);
    const rdx = mx * ca - mz * sa;
    const rdz = mx * sa + mz * ca;
    for (let h = 0; h < RAY_HEIGHTS.length; h += 1) {
      const hit = raycastDoubleSide(meshes, x, feetY + RAY_HEIGHTS[h]!, z, rdx, 0, rdz, far);
      if (!hit) continue;
      getWorldNormal(hit, tmpNormal);
      if (Math.abs(tmpNormal.y) >= 0.6) continue;
      const hLen = Math.hypot(tmpNormal.x, tmpNormal.z);
      if (hLen < 1e-4) continue;
      let nx = tmpNormal.x / hLen;
      let nz = tmpNormal.z / hLen;
      if (nx * rdx + nz * rdz > 0) { nx = -nx; nz = -nz; }
      const into = sx * nx + sz * nz;
      if (into < 0) { sx -= into * nx; sz -= into * nz; }
    }
  }

  // Verify slid vector so corners / thin 0.05m walls cannot be tunneled
  const slidLen = Math.hypot(sx, sz);
  if (slidLen > 1e-5) {
    const sdx = sx / slidLen;
    const sdz = sz / slidLen;
    const checkFar = slidLen + PLAYER_RADIUS + 0.02;
    for (let h = 0; h < RAY_HEIGHTS.length; h += 1) {
      const hit = raycastDoubleSide(meshes, x, feetY + RAY_HEIGHTS[h]!, z, sdx, 0, sdz, checkFar);
      if (!hit) continue;
      getWorldNormal(hit, tmpNormal);
      if (Math.abs(tmpNormal.y) >= 0.6) continue;
      const allow = Math.max(0, hit.distance - PLAYER_RADIUS - 0.01);
      if (allow < slidLen) { sx = sdx * allow; sz = sdz * allow; }
    }
  }

  return { x: x + sx, z: z + sz };
}

export function stepWalkPhysics(
  prev: WalkPhysicsState,
  input: WalkInput,
  cache: WalkCollisionCache,
  rawDt: number,
): WalkPhysicsState {
  const dt = Math.min(0.05, Math.max(0.001, rawDt));
  const speed = input.sprint ? SPRINT_SPEED : WALK_SPEED;
  const sinY = Math.sin(input.yawRad);
  const cosY = Math.cos(input.yawRad);
  let moveX = -sinY * input.forward + cosY * input.right;
  let moveZ = -cosY * input.forward - sinY * input.right;
  const moveLen = Math.hypot(moveX, moveZ);

  let { x, z, feetY, vy, grounded } = prev;

  // Skip horizontal raycasts completely when player is stationary horizontally
  if (moveLen >= 1e-4) {
    if (moveLen > 1) { moveX /= moveLen; moveZ /= moveLen; }
    const totalDx = moveX * speed * dt;
    const totalDz = moveZ * speed * dt;
    const substeps = Math.min(MAX_SUBSTEPS, Math.max(1, Math.ceil(Math.hypot(totalDx, totalDz) / MAX_SUBSTEP_DIST)));
    const stepDx = totalDx / substeps;
    const stepDz = totalDz / substeps;
    for (let i = 0; i < substeps; i += 1) {
      const nearH = gatherNearbyMeshes(cache.entries, x, feetY, z, PLAYER_RADIUS + MAX_SUBSTEP_DIST + 0.35, 0.1, PLAYER_HEIGHT + 0.15);
      if (nearH.length === 0) { x += stepDx; z += stepDz; }
      else {
        const next = resolveHorizontalSubstep(x, feetY, z, stepDx, stepDz, nearH);
        x = next.x; z = next.z;
      }
    }
  }

  if (input.jump && grounded) { vy = JUMP_VELOCITY; grounded = false; }
  vy += GRAVITY * dt;
  let nextY = feetY + vy * dt;

  if (vy > 0) {
    const nearUp = gatherNearbyMeshes(cache.entries, x, feetY, z, PLAYER_RADIUS + 0.15, 0.1, PLAYER_HEIGHT + vy * dt + 0.35);
    if (nearUp.length > 0) {
      const ceil = raycastDoubleSide(nearUp, x, feetY + PLAYER_HEIGHT - 0.1, z, 0, 1, 0, vy * dt + 0.2);
      if (ceil && ceil.point.y < nextY + PLAYER_HEIGHT) { nextY = Math.max(feetY, ceil.point.y - PLAYER_HEIGHT); vy = 0; }
    }
  }

  // O(1) bilinear Terrain height query
  let supportY = -Infinity;
  for (let i = 0; i < cache.terrains.length; i += 1) {
    const th = getTerrainHeightAtWorld(cache.terrains[i]!, x, z);
    if (th !== null && th > supportY) supportY = th;
  }

  // BVH vertical rays only for non-terrain solid meshes (center + 3 foot offsets)
  const downFar = grounded ? STEP_HEIGHT + 1.2 : STEP_HEIGHT + 40;
  const nearDown = gatherNearbyMeshes(cache.entries, x, feetY, z, 0.32, downFar + 0.5, STEP_HEIGHT + 0.25);
  if (nearDown.length > 0) {
    const originY = feetY + STEP_HEIGHT;
    for (let i = 0; i < FOOT_OFFSETS.length; i += 1) {
      const [ox, oz] = FOOT_OFFSETS[i]!;
      const hit = raycastDoubleSide(nearDown, x + ox, originY, z + oz, 0, -1, 0, downFar);
      if (!hit) continue;
      getWorldNormal(hit, tmpNormal);
      if (Math.abs(tmpNormal.y) > 0.35 && hit.point.y <= feetY + STEP_HEIGHT + 0.02 && hit.point.y > supportY) {
        supportY = hit.point.y;
      }
    }
  }

  if (supportY === -Infinity) supportY = 0;
  if (nextY <= supportY || (grounded && Math.abs(supportY - feetY) <= STEP_HEIGHT && vy <= 0)) {
    nextY = supportY; vy = 0; grounded = true;
  } else {
    grounded = false;
  }
  return { x, feetY: nextY, z, vy, grounded };
}

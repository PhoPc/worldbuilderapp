import { getCustomAssetMeta } from '../customAssets/customAssetRegistry';
import { clampScale3d } from '../primitives/primitiveGeometry';
import { getTerrainHeightAtWorld } from '../primitives/terrainMorphEngine';
import type { SceneObject3d } from '../types';

export const PLAYER_EYE_HEIGHT = 1.65;
export const PLAYER_HEIGHT = 1.8;
export const PLAYER_RADIUS = 0.32;
export const STEP_HEIGHT = 0.45;
export const WALK_SPEED = 4.6;
export const SPRINT_SPEED = 7.8;
export const JUMP_VELOCITY = 6.0;
export const GRAVITY = -16.5;

const THIN_SLAB_MAX_HEIGHT = 0.18;

export interface ColliderBox {
  minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number;
  blockHorizontal: boolean;
}

export interface WalkPhysicsState {
  x: number; feetY: number; z: number; vy: number; grounded: boolean;
}

export interface WalkInput {
  forward: number; right: number; sprint: boolean; jump: boolean; yawRad: number;
}

export function buildWalkColliders(objects: readonly SceneObject3d[]): ColliderBox[] {
  const boxes: ColliderBox[] = [];
  for (const obj of objects) {
    // Terrain uses continuous bilinear height sampling instead of flat AABBs
    if (obj.kind === 'terrain') continue;

    const sx = clampScale3d(obj.scale.x);
    const sy = clampScale3d(obj.scale.y);
    const sz = clampScale3d(obj.scale.z);
    const yawRad = (obj.rotation.y * Math.PI) / 180;
    const cosY = Math.abs(Math.cos(yawRad));
    const sinY = Math.abs(Math.sin(yawRad));

    let widthX = sx; let depthZ = sz; let minY: number; let maxY: number;
    if (obj.kind === 'custom') {
      const base = getCustomAssetMeta(obj.customAssetId)?.baseSize ?? { x: 1, y: 1, z: 1 };
      widthX = base.x * sx; depthZ = base.z * sz;
      minY = obj.position.y; maxY = obj.position.y + base.y * sy;
    } else if (obj.kind === 'floor') {
      minY = obj.position.y - 0.04; maxY = obj.position.y;
    } else {
      minY = obj.position.y - sy * 0.5; maxY = obj.position.y + sy * 0.5;
    }

    const halfX = (widthX * cosY + depthZ * sinY) * 0.5;
    const halfZ = (widthX * sinY + depthZ * cosY) * 0.5;
    const blockHorizontal = obj.kind !== 'floor' && maxY - minY > THIN_SLAB_MAX_HEIGHT;
    boxes.push({ minX: obj.position.x - halfX, maxX: obj.position.x + halfX, minY, maxY, minZ: obj.position.z - halfZ, maxZ: obj.position.z + halfZ, blockHorizontal });
  }
  return boxes;
}

function overlapsXZ(x: number, z: number, box: ColliderBox): boolean {
  return x + PLAYER_RADIUS > box.minX && x - PLAYER_RADIUS < box.maxX && z + PLAYER_RADIUS > box.minZ && z - PLAYER_RADIUS < box.maxZ;
}

function resolveAxis(x: number, z: number, feetY: number, colliders: readonly ColliderBox[]): { blocked: boolean; stepUpY: number | null } {
  let stepUpY: number | null = null;
  for (const box of colliders) {
    if (!box.blockHorizontal || !overlapsXZ(x, z, box)) continue;
    if (!(feetY + PLAYER_HEIGHT > box.minY + 0.02 && feetY < box.maxY - 0.02)) continue;
    const climb = box.maxY - feetY;
    if (climb > 0 && climb <= STEP_HEIGHT) stepUpY = stepUpY === null ? box.maxY : Math.max(stepUpY, box.maxY);
    else return { blocked: true, stepUpY: null };
  }
  return { blocked: false, stepUpY };
}

export function stepWalkPhysics(
  prev: WalkPhysicsState,
  input: WalkInput,
  colliders: readonly ColliderBox[],
  terrains: readonly SceneObject3d[],
  rawDt: number,
): WalkPhysicsState {
  const dt = Math.min(0.05, Math.max(0.001, rawDt));
  const speed = input.sprint ? SPRINT_SPEED : WALK_SPEED;
  const sinY = Math.sin(input.yawRad);
  const cosY = Math.cos(input.yawRad);
  let moveX = -sinY * input.forward + cosY * input.right;
  let moveZ = -cosY * input.forward - sinY * input.right;
  const len = Math.hypot(moveX, moveZ);
  if (len > 1) { moveX /= len; moveZ /= len; }

  let x = prev.x; let z = prev.z; let feetY = prev.feetY; let vy = prev.vy; let grounded = prev.grounded;

  const rx = resolveAxis(x + moveX * speed * dt, z, feetY, colliders);
  if (!rx.blocked) { x += moveX * speed * dt; if (rx.stepUpY !== null && rx.stepUpY > feetY) feetY = rx.stepUpY; }
  const rz = resolveAxis(x, z + moveZ * speed * dt, feetY, colliders);
  if (!rz.blocked) { z += moveZ * speed * dt; if (rz.stepUpY !== null && rz.stepUpY > feetY) feetY = rz.stepUpY; }

  if (input.jump && grounded) { vy = JUMP_VELOCITY; grounded = false; }
  vy += GRAVITY * dt;
  let nextY = feetY + vy * dt;

  if (vy > 0) {
    for (const box of colliders) {
      if (!box.blockHorizontal || !overlapsXZ(x, z, box)) continue;
      if (feetY + PLAYER_HEIGHT <= box.minY + 0.05 && nextY + PLAYER_HEIGHT >= box.minY) {
        nextY = box.minY - PLAYER_HEIGHT; vy = 0;
      }
    }
  }

  let supportY = 0;
  for (const box of colliders) {
    if (!overlapsXZ(x, z, box)) continue;
    if (feetY >= box.maxY - 0.14 && box.maxY > supportY) supportY = box.maxY;
  }
  for (const terrain of terrains) {
    const th = getTerrainHeightAtWorld(terrain, x, z);
    if (th !== null && th > supportY) supportY = th;
  }

  if (nextY <= supportY || (grounded && Math.abs(supportY - feetY) <= STEP_HEIGHT && vy <= 0)) {
    nextY = supportY; vy = 0; grounded = true;
  } else {
    grounded = false;
  }

  return { x, feetY: nextY, z, vy, grounded };
}

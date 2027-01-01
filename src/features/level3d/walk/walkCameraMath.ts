import * as THREE from 'three';
import { getTerrainHeightAtWorld } from '../primitives/terrainMorphEngine';
import { raycastCameraObstruction, type WalkCollisionCache } from '../scene/walkPhysics';
import { ISO_CAMERA_DIST, type IsoPitchDeg } from './walkTypes';

const TPS_PIVOT_STAND = 1.52;
const TPS_PIVOT_CROUCH = 0.95;
const TPS_SHOULDER_OFFSET = 0.22;
const TPS_WALL_PAD = 0.28;
const TPS_MIN_CLEARANCE = 0.55;

export function lerpAngleRad(from: number, to: number, alpha: number): number {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return from + diff * Math.max(0, Math.min(1, alpha));
}

/**
 * Strictly zero-GC TPS camera pose solver with BVH wall pull-in and terrain clearance.
 * Returns the smoothed camera distance for next frame.
 */
export function computeTpsCameraPose(
  x: number,
  feetY: number,
  z: number,
  yawRad: number,
  pitchRad: number,
  targetDist: number,
  currentDist: number,
  crouching: boolean,
  cache: WalkCollisionCache,
  dt: number,
  outPos: THREE.Vector3,
  outLookAt: THREE.Vector3,
): number {
  const pivotY = feetY + (crouching ? TPS_PIVOT_CROUCH : TPS_PIVOT_STAND);
  const sinY = Math.sin(yawRad);
  const cosY = Math.cos(yawRad);

  // Subtle right-shoulder offset scaled down if a wall sits immediately on the right
  const rightDist = raycastCameraObstruction(x, pivotY, z, cosY, 0, -sinY, TPS_SHOULDER_OFFSET + TPS_WALL_PAD, cache);
  const sideShift = Math.max(0, Math.min(TPS_SHOULDER_OFFSET, rightDist - TPS_WALL_PAD));
  const px = x + cosY * sideShift;
  const py = pivotY;
  const pz = z - sinY * sideShift;

  // Back vector pointing from character toward trailing camera
  const cosP = Math.cos(pitchRad);
  const sinP = Math.sin(pitchRad);
  const bdx = sinY * cosP;
  const bdy = -sinP;
  const bdz = cosY * cosP;

  const hitDist = raycastCameraObstruction(px, py, pz, bdx, bdy, bdz, targetDist + TPS_WALL_PAD, cache);
  const safeDist = Math.max(TPS_MIN_CLEARANCE, Math.min(targetDist, hitDist - TPS_WALL_PAD));

  // Pull in fast to prevent clipping through walls; ease out smoothly once unobstructed
  const lerpRate = safeDist < currentDist ? 22 : 7;
  const nextDist = currentDist + (safeDist - currentDist) * Math.min(1, dt * lerpRate);

  let cx = px + bdx * nextDist;
  let cy = py + bdy * nextDist;
  let cz = pz + bdz * nextDist;

  // Keep camera above terrain and ground plane
  let minCamY = 0.25;
  for (let i = 0; i < cache.terrains.length; i += 1) {
    const th = getTerrainHeightAtWorld(cache.terrains[i]!, cx, cz);
    if (th !== null && th + 0.35 > minCamY) minCamY = th + 0.35;
  }
  if (cy < minCamY) cy = minCamY;

  outPos.set(cx, cy, cz);
  outLookAt.set(x - sinY * 1.6, pivotY - 0.08 + sinP * 0.4, z - cosY * 1.6);
  return nextDist;
}

/**
 * Strictly zero-GC Isometric / Orthographic game camera pose solver.
 */
export function computeIsoCameraPose(
  x: number,
  feetY: number,
  z: number,
  yawRad: number,
  pitchDeg: IsoPitchDeg,
  outPos: THREE.Vector3,
  outLookAt: THREE.Vector3,
): void {
  const elRad = (pitchDeg * Math.PI) / 180;
  const horiz = Math.cos(elRad) * ISO_CAMERA_DIST;
  const vert = Math.sin(elRad) * ISO_CAMERA_DIST;
  const focusY = feetY + 0.8;
  outLookAt.set(x, focusY, z);
  outPos.set(x + Math.sin(yawRad) * horiz, focusY + vert, z + Math.cos(yawRad) * horiz);
}

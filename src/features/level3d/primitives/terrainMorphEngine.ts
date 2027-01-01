import * as THREE from 'three';
import type { SceneObject3d, TerrainBrushState } from '../types';
import { clampScale3d } from './primitiveGeometry';

export const DEFAULT_TERRAIN_RESOLUTION = 48;

export const DEFAULT_TERRAIN_BRUSH: TerrainBrushState = {
  mode: 'raise',
  radius: 3.5,
  strength: 45,
  falloff: 60,
};

export function createFlatTerrainHeights(resolution = DEFAULT_TERRAIN_RESOLUTION): number[] {
  const count = (resolution + 1) * (resolution + 1);
  return new Array<number>(count).fill(0);
}

export function createTerrainGeometry(
  resolution = DEFAULT_TERRAIN_RESOLUTION,
  heights?: readonly number[],
): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(1, 1, resolution, resolution);
  geometry.rotateX(-Math.PI / 2);
  if (heights && heights.length > 0) {
    updateTerrainGeometryHeights(geometry, heights);
  }
  return geometry;
}

export function updateTerrainGeometryHeights(
  geometry: THREE.BufferGeometry,
  heights: readonly number[],
): void {
  const pos = geometry.getAttribute('position');
  if (!(pos instanceof THREE.BufferAttribute)) return;
  const count = Math.min(pos.count, heights.length);
  for (let i = 0; i < count; i += 1) {
    pos.setY(i, heights[i] ?? 0);
  }
  pos.needsUpdate = true;
  geometry.computeVertexNormals();
}

function hash2d(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return (n - Math.floor(n)) * 2 - 1;
}

export function applyTerrainBrush(
  heights: number[],
  resolution: number,
  worldScaleX: number,
  worldScaleZ: number,
  localX: number, // -0.5..0.5
  localZ: number, // -0.5..0.5
  brush: TerrainBrushState,
  flattenTargetY: number,
  dt: number,
): boolean {
  const cols = resolution + 1;
  const hitWx = localX * worldScaleX;
  const hitWz = localZ * worldScaleZ;
  const radius = Math.max(0.4, brush.radius);
  const strength = Math.max(0.05, Math.min(1, brush.strength / 100));
  const falloffExp = 0.8 + (Math.max(0, Math.min(100, brush.falloff)) / 100) * 2.2;
  const deltaStep = Math.min(0.1, Math.max(0.016, dt));
  const snapshot = brush.mode === 'smooth' ? [...heights] : null;

  let modified = false;

  for (let iz = 0; iz <= resolution; iz += 1) {
    const vz = iz / resolution - 0.5;
    const wz = vz * worldScaleZ;
    const dz = wz - hitWz;
    if (Math.abs(dz) > radius) continue;

    for (let ix = 0; ix <= resolution; ix += 1) {
      const vx = ix / resolution - 0.5;
      const wx = vx * worldScaleX;
      const dx = wx - hitWx;
      const dist = Math.hypot(dx, dz);
      if (dist >= radius) continue;

      const idx = iz * cols + ix;
      const current = heights[idx] ?? 0;
      const norm = dist / radius;
      const weight = Math.pow(1 - norm * norm, falloffExp) * strength;

      let next = current;
      if (brush.mode === 'raise') {
        next = current + weight * 3.8 * deltaStep;
      } else if (brush.mode === 'lower') {
        next = current - weight * 3.8 * deltaStep;
      } else if (brush.mode === 'flatten') {
        const blend = Math.min(1, weight * 5.5 * deltaStep);
        next = current + (flattenTargetY - current) * blend;
      } else if (brush.mode === 'noise') {
        const n = hash2d(Math.round(wx * 3 + ix * 0.7), Math.round(wz * 3 + iz * 0.7));
        next = current + n * weight * 2.8 * deltaStep;
      } else if (brush.mode === 'smooth' && snapshot) {
        let sum = 0;
        let cnt = 0;
        for (let oz = -1; oz <= 1; oz += 1) {
          const nz = iz + oz;
          if (nz < 0 || nz > resolution) continue;
          for (let ox = -1; ox <= 1; ox += 1) {
            const nx = ix + ox;
            if (nx < 0 || nx > resolution) continue;
            sum += snapshot[nz * cols + nx] ?? 0;
            cnt += 1;
          }
        }
        const avg = cnt > 0 ? sum / cnt : current;
        const blend = Math.min(1, weight * 6.0 * deltaStep);
        next = current + (avg - current) * blend;
      }

      next = Math.max(-20, Math.min(35, next));
      if (Math.abs(next - current) > 0.0001) {
        heights[idx] = Math.round(next * 1000) / 1000;
        modified = true;
      }
    }
  }

  return modified;
}

export function getTerrainHeightAtWorld(
  obj: SceneObject3d,
  wx: number,
  wz: number,
): number | null {
  if (obj.kind !== 'terrain' || !obj.terrainHeights || obj.terrainHeights.length === 0) {
    return null;
  }
  const res = obj.terrainResolution ?? DEFAULT_TERRAIN_RESOLUTION;
  const cols = res + 1;
  const sx = clampScale3d(obj.scale.x);
  const sy = clampScale3d(obj.scale.y);
  const sz = clampScale3d(obj.scale.z);

  // Transform world (wx, wz) into terrain local space (accounting for yaw rotation)
  const dx = wx - obj.position.x;
  const dz = wz - obj.position.z;
  const yawRad = (-obj.rotation.y * Math.PI) / 180;
  const lx = (dx * Math.cos(yawRad) - dz * Math.sin(yawRad)) / sx;
  const lz = (dx * Math.sin(yawRad) + dz * Math.cos(yawRad)) / sz;

  if (lx < -0.5 || lx > 0.5 || lz < -0.5 || lz > 0.5) return null;

  const gx = (lx + 0.5) * res;
  const gz = (lz + 0.5) * res;
  const ix0 = Math.min(res - 1, Math.max(0, Math.floor(gx)));
  const iz0 = Math.min(res - 1, Math.max(0, Math.floor(gz)));
  const tx = gx - ix0;
  const tz = gz - iz0;

  const h00 = obj.terrainHeights[iz0 * cols + ix0] ?? 0;
  const h10 = obj.terrainHeights[iz0 * cols + (ix0 + 1)] ?? 0;
  const h01 = obj.terrainHeights[(iz0 + 1) * cols + ix0] ?? 0;
  const h11 = obj.terrainHeights[(iz0 + 1) * cols + (ix0 + 1)] ?? 0;

  const top = h00 * (1 - tx) + h10 * tx;
  const bot = h01 * (1 - tx) + h11 * tx;
  return obj.position.y + (top * (1 - tz) + bot * tz) * sy;
}

export function getTerrainNormalAtWorld(
  obj: SceneObject3d,
  wx: number,
  wz: number,
): { x: number; y: number; z: number } | null {
  const hC = getTerrainHeightAtWorld(obj, wx, wz);
  if (hC === null) return null;
  const res = obj.terrainResolution ?? DEFAULT_TERRAIN_RESOLUTION;
  const eps = Math.max(0.15, Math.min(clampScale3d(obj.scale.x), clampScale3d(obj.scale.z)) / res);

  const rawL = getTerrainHeightAtWorld(obj, wx - eps, wz);
  const rawR = getTerrainHeightAtWorld(obj, wx + eps, wz);
  const rawB = getTerrainHeightAtWorld(obj, wx, wz - eps);
  const rawF = getTerrainHeightAtWorld(obj, wx, wz + eps);

  const hL = rawL ?? hC;
  const hR = rawR ?? hC;
  const hB = rawB ?? hC;
  const hF = rawF ?? hC;
  const spanX = (rawL !== null ? eps : 0) + (rawR !== null ? eps : 0);
  const spanZ = (rawB !== null ? eps : 0) + (rawF !== null ? eps : 0);

  const dhdx = spanX > 1e-5 ? (hR - hL) / spanX : 0;
  const dhdz = spanZ > 1e-5 ? (hF - hB) / spanZ : 0;
  const nx = -dhdx;
  const ny = 1;
  const nz = -dhdz;
  const len = Math.hypot(nx, ny, nz) || 1;
  return { x: nx / len, y: ny / len, z: nz / len };
}

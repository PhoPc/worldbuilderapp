import type { SceneSpline3d, SplineMode, Vec3 } from '../types';
import { makeLevel3dId } from './level3dSpawnHelpers';
import { cloneVec3, round3d, safeNumber3d } from './level3dStoreHelpers';

export interface SplineModeDefaults {
  width: number;
  height: number;
  color: string;
  uvTile: [number, number];
}

export function getSplineModeDefaults(mode: SplineMode): SplineModeDefaults {
  switch (mode) {
    case 'road':
      return { width: 3.0, height: 0.1, color: '#6b7280', uvTile: [3, 3] };
    case 'wall':
      return { width: 0.45, height: 2.6, color: '#9aa5b4', uvTile: [2, 2] };
    case 'fence':
      return { width: 0.16, height: 1.35, color: '#8b6b4a', uvTile: [2, 1.5] };
  }
}

export function buildNewSpline(
  existing: readonly SceneSpline3d[],
  mode: SplineMode,
  points: readonly Vec3[],
  labelPrefix: string,
): SceneSpline3d {
  const defaults = getSplineModeDefaults(mode);
  const count = existing.filter((s) => s.mode === mode).length;
  return {
    id: makeLevel3dId('spline'),
    name: `${labelPrefix} ${count + 1}`,
    mode,
    points: points.map((p) => ({ x: round3d(p.x), y: round3d(p.y), z: round3d(p.z) })),
    closed: false,
    smooth: true,
    width: defaults.width,
    height: defaults.height,
    segmentsPerSpan: 8,
    conformToTerrain: true,
    color: defaults.color,
    textureId: mode === 'wall' ? 'brick' : null,
    uvTile: [...defaults.uvTile],
  };
}

export function cloneSceneSpline3d(spline: SceneSpline3d): SceneSpline3d {
  return {
    ...spline,
    points: spline.points.map(cloneVec3),
    uvTile: [spline.uvTile[0], spline.uvTile[1]],
  };
}

export function normalizeSplinePatch(patch: Partial<SceneSpline3d>): Partial<SceneSpline3d> {
  const next: Partial<SceneSpline3d> = { ...patch };
  if (patch.points) {
    next.points = patch.points.map((p) => ({
      x: round3d(safeNumber3d(p.x, 0)),
      y: round3d(safeNumber3d(p.y, 0)),
      z: round3d(safeNumber3d(p.z, 0)),
    }));
  }
  if (patch.width !== undefined) {
    next.width = Math.max(0.08, Math.min(24, round3d(safeNumber3d(patch.width, 1))));
  }
  if (patch.height !== undefined) {
    next.height = Math.max(0.08, Math.min(20, round3d(safeNumber3d(patch.height, 1.5))));
  }
  if (patch.segmentsPerSpan !== undefined) {
    next.segmentsPerSpan = Math.max(1, Math.min(24, Math.round(safeNumber3d(patch.segmentsPerSpan, 8))));
  }
  if (patch.uvTile) {
    next.uvTile = [
      Math.max(0.1, round3d(safeNumber3d(patch.uvTile[0], 2))),
      Math.max(0.1, round3d(safeNumber3d(patch.uvTile[1], 2))),
    ];
  }
  return next;
}

export function translateSplinePoints(
  points: readonly Vec3[],
  dx: number,
  dy: number,
  dz: number,
): Vec3[] {
  return points.map((p) => ({
    x: round3d(p.x + dx),
    y: round3d(p.y + dy),
    z: round3d(p.z + dz),
  }));
}

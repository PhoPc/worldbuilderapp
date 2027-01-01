import * as THREE from 'three';
import { getTerrainHeightAtWorld } from '../primitives/terrainMorphEngine';
import type { SceneObject3d, SceneSpline3d, Vec3 } from '../types';

export interface SplineSample {
  pos: THREE.Vector3;
  /** Unit averaged right vector in XZ plane (safe for boxes/posts). */
  right: THREE.Vector3;
  /** Clamped miter-scaled right vector in XZ plane for seamless strip corners. */
  offsetRight: THREE.Vector3;
  dist: number;
}

const MITER_LIMIT = 2.5;
const MIN_SEG_XZ_SQ = 1e-8;

export function sampleTerrainHeight(
  x: number,
  z: number,
  terrains: readonly SceneObject3d[],
): number | null {
  let highest = -Infinity;
  for (let i = 0; i < terrains.length; i += 1) {
    const h = getTerrainHeightAtWorld(terrains[i]!, x, z);
    if (h !== null && h > highest) highest = h;
  }
  return highest === -Infinity ? null : highest;
}

function deduplicateSampledPoints(raw: THREE.Vector3[], closed: boolean): THREE.Vector3[] {
  const unique: THREE.Vector3[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const p = raw[i]!;
    if (unique.length === 0) {
      unique.push(p);
      continue;
    }
    const prev = unique[unique.length - 1]!;
    const dx = p.x - prev.x;
    const dz = p.z - prev.z;
    if (dx * dx + dz * dz >= MIN_SEG_XZ_SQ) {
      unique.push(p);
    }
  }
  if (closed && unique.length > 1) {
    const first = unique[0]!;
    const last = unique[unique.length - 1]!;
    const dx = last.x - first.x;
    const dz = last.z - first.z;
    if (dx * dx + dz * dz < MIN_SEG_XZ_SQ) {
      unique.pop();
    }
  }
  return unique;
}

function rightFromDir(dirX: number, dirZ: number): THREE.Vector3 {
  // Consistent with tangent × up where up = (0, 1, 0)
  return new THREE.Vector3(-dirZ, 0, dirX).normalize();
}

export function sampleSplinePoints(
  spline: SceneSpline3d,
  terrains: readonly SceneObject3d[],
): SplineSample[] {
  const rawPts = spline.points;
  if (rawPts.length < 2) return [];

  const ctrl = rawPts.map((p) => new THREE.Vector3(p.x, p.y, p.z));
  const segs = Math.max(1, Math.min(24, Math.round(spline.segmentsPerSpan || 8)));
  const rawSampled: THREE.Vector3[] = [];

  if (spline.smooth && ctrl.length >= 2) {
    const curve = new THREE.CatmullRomCurve3(ctrl, spline.closed, 'centripetal', 0.5);
    const spanCount = spline.closed ? ctrl.length : ctrl.length - 1;
    const total = Math.max(4, spanCount * segs);
    for (let i = 0; i <= total; i += 1) {
      if (spline.closed && i === total) continue;
      rawSampled.push(curve.getPoint(i / total));
    }
  } else {
    const spanCount = spline.closed ? ctrl.length : ctrl.length - 1;
    const sub = spline.conformToTerrain ? Math.max(4, segs) : 1;
    for (let i = 0; i < spanCount; i += 1) {
      const a = ctrl[i]!;
      const b = ctrl[(i + 1) % ctrl.length]!;
      for (let s = 0; s < sub; s += 1) {
        rawSampled.push(new THREE.Vector3().lerpVectors(a, b, s / sub));
      }
    }
    if (!spline.closed) rawSampled.push(ctrl[ctrl.length - 1]!.clone());
  }

  const sampled = deduplicateSampledPoints(rawSampled, spline.closed);
  if (sampled.length < 2) return [];

  if (spline.conformToTerrain && terrains.length > 0) {
    for (let i = 0; i < sampled.length; i += 1) {
      const p = sampled[i]!;
      const th = sampleTerrainHeight(p.x, p.z, terrains);
      if (th !== null) p.y = th;
    }
  }

  const count = sampled.length;
  const out: SplineSample[] = [];
  let dist = 0;

  for (let i = 0; i < count; i += 1) {
    const curr = sampled[i]!;
    if (i > 0) dist += curr.distanceTo(sampled[i - 1]!);

    const hasPrev = spline.closed || i > 0;
    const hasNext = spline.closed || i < count - 1;

    let rPrev: THREE.Vector3 | null = null;
    if (hasPrev) {
      const prev = sampled[(i - 1 + count) % count]!;
      const dx = curr.x - prev.x;
      const dz = curr.z - prev.z;
      if (dx * dx + dz * dz >= MIN_SEG_XZ_SQ) rPrev = rightFromDir(dx, dz);
    }

    let rNext: THREE.Vector3 | null = null;
    if (hasNext) {
      const next = sampled[(i + 1) % count]!;
      const dx = next.x - curr.x;
      const dz = next.z - curr.z;
      if (dx * dx + dz * dz >= MIN_SEG_XZ_SQ) rNext = rightFromDir(dx, dz);
    }

    let right: THREE.Vector3;
    let offsetRight: THREE.Vector3;

    if (rPrev && rNext) {
      const miter = new THREE.Vector3().addVectors(rPrev, rNext);
      if (miter.lengthSq() < 1e-6) {
        right = rNext.clone();
        offsetRight = rNext.clone();
      } else {
        miter.normalize();
        const denom = miter.dot(rNext);
        const scale = Math.min(MITER_LIMIT, 1 / Math.max(0.25, denom));
        right = miter;
        offsetRight = miter.clone().multiplyScalar(scale);
      }
    } else if (rNext) {
      right = rNext.clone();
      offsetRight = rNext.clone();
    } else if (rPrev) {
      right = rPrev.clone();
      offsetRight = rPrev.clone();
    } else {
      right = new THREE.Vector3(1, 0, 0);
      offsetRight = new THREE.Vector3(1, 0, 0);
    }

    out.push({ pos: curr, right, offsetRight, dist });
  }

  return out;
}

export function computeSplineCenter(spline: SceneSpline3d): Vec3 {
  if (spline.points.length === 0) return { x: 0, y: 0, z: 0 };
  let sx = 0;
  let sy = 0;
  let sz = 0;
  for (const p of spline.points) {
    sx += p.x;
    sy += p.y;
    sz += p.z;
  }
  const n = spline.points.length;
  return { x: sx / n, y: sy / n, z: sz / n };
}

export function computeSplineBoundingRadius(spline: SceneSpline3d): number {
  const c = computeSplineCenter(spline);
  let maxD = 1.5;
  for (const p of spline.points) {
    const d = Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z) + spline.width;
    if (d > maxD) maxD = d;
  }
  return maxD;
}

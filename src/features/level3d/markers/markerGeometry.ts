import * as THREE from 'three';
import type { Vec3 } from '../types';
import type { CoverSide, RulerMetrics } from './markerTypes';

export interface IndicatorArrowTransform {
  x: number;
  y: number;
  z: number;
  rotY: number;
}

export function buildCoverCurtainGeometry(points: readonly Vec3[], height: number): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  if (points.length < 2) return geo;
  const positions: number[] = [];
  const h = Math.max(0.1, height);

  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const segLen = Math.hypot(b.x - a.x, b.z - a.z);
    if (segLen < 1e-4) continue;
    // Two triangles per quad (DoubleSide material handles both faces)
    positions.push(
      a.x, a.y, a.z,
      b.x, b.y, b.z,
      b.x, b.y + h, b.z,
      a.x, a.y, a.z,
      b.x, b.y + h, b.z,
      a.x, a.y + h, a.z,
    );
  }

  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

export function buildCoverTopEdgeGeometry(points: readonly Vec3[], height: number): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  if (points.length < 2) return geo;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < points.length; i += 1) {
    const p = points[i]!;
    pts.push(new THREE.Vector3(p.x, p.y + height, p.z));
  }
  geo.setFromPoints(pts);
  return geo;
}

export function computeCoverSideArrows(
  points: readonly Vec3[],
  side: CoverSide,
  height: number,
): IndicatorArrowTransform[] {
  const out: IndicatorArrowTransform[] = [];
  const arrowY = height * 0.52;
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.25) continue;
    const mx = (a.x + b.x) * 0.5;
    const my = (a.y + b.y) * 0.5 + arrowY;
    const mz = (a.z + b.z) * 0.5;
    // Left normal in XZ when walking a -> b: (dz, -dx)
    const lx = dz / len;
    const lz = -dx / len;
    const offset = 0.22;
    if (side === 'left' || side === 'both') {
      out.push({ x: mx + lx * offset, y: my, z: mz + lz * offset, rotY: Math.atan2(lx, lz) });
    }
    if (side === 'right' || side === 'both') {
      out.push({ x: mx - lx * offset, y: my, z: mz - lz * offset, rotY: Math.atan2(-lx, -lz) });
    }
  }
  return out;
}

export function computePatrolSegmentArrows(
  points: readonly Vec3[],
  closed: boolean,
): IndicatorArrowTransform[] {
  const out: IndicatorArrowTransform[] = [];
  if (points.length < 2) return out;
  const segCount = closed && points.length > 2 ? points.length : points.length - 1;
  for (let i = 0; i < segCount; i += 1) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    if (Math.hypot(dx, dz) < 0.25 && Math.abs(dy) < 0.25) continue;
    out.push({
      x: (a.x + b.x) * 0.5,
      y: (a.y + b.y) * 0.5 + 0.32,
      z: (a.z + b.z) * 0.5,
      rotY: Math.atan2(dx, dz),
    });
  }
  return out;
}

export interface PatrolTimeline {
  totalDuration: number;
  count: number;
  // Flat typed arrays for strictly zero-GC sampling in useFrame
  startTimes: Float64Array;
  endTimes: Float64Array;
  isWait: Uint8Array;
  fromX: Float64Array;
  fromY: Float64Array;
  fromZ: Float64Array;
  toX: Float64Array;
  toY: Float64Array;
  toZ: Float64Array;
  dirX: Float64Array;
  dirY: Float64Array;
  dirZ: Float64Array;
}

export function buildPatrolTimeline(
  points: readonly Vec3[],
  closed: boolean,
  moveSpeed: number,
  waitSeconds: number,
): PatrolTimeline {
  const speed = Math.max(0.1, moveSpeed);
  const wait = Math.max(0, waitSeconds);
  const order: Vec3[] = [];

  if (points.length >= 2) {
    for (let i = 0; i < points.length; i += 1) order.push(points[i]!);
    if (closed && points.length > 2) {
      order.push(points[0]!);
    } else if (!closed && points.length >= 2) {
      for (let i = points.length - 2; i >= 0; i -= 1) order.push(points[i]!);
    }
  }

  const phases: Array<{
    dur: number;
    wait: number;
    ax: number; ay: number; az: number;
    bx: number; by: number; bz: number;
    dx: number; dy: number; dz: number;
  }> = [];

  for (let i = 0; i < order.length - 1; i += 1) {
    const a = order[i]!;
    const b = order[i + 1]!;
    const vx = b.x - a.x;
    const vy = b.y - a.y;
    const vz = b.z - a.z;
    const dist = Math.hypot(vx, vy, vz);
    const inv = dist > 1e-5 ? 1 / dist : 0;
    const ndx = dist > 1e-5 ? vx * inv : 0;
    const ndy = dist > 1e-5 ? vy * inv : 0;
    const ndz = dist > 1e-5 ? vz * inv : 1;

    if (wait > 0.001) {
      phases.push({ dur: wait, wait: 1, ax: a.x, ay: a.y, az: a.z, bx: a.x, by: a.y, bz: a.z, dx: ndx, dy: ndy, dz: ndz });
    }
    if (dist > 1e-4) {
      phases.push({ dur: dist / speed, wait: 0, ax: a.x, ay: a.y, az: a.z, bx: b.x, by: b.y, bz: b.z, dx: ndx, dy: ndy, dz: ndz });
    }
  }

  const count = phases.length;
  const startTimes = new Float64Array(count);
  const endTimes = new Float64Array(count);
  const isWait = new Uint8Array(count);
  const fromX = new Float64Array(count);
  const fromY = new Float64Array(count);
  const fromZ = new Float64Array(count);
  const toX = new Float64Array(count);
  const toY = new Float64Array(count);
  const toZ = new Float64Array(count);
  const dirX = new Float64Array(count);
  const dirY = new Float64Array(count);
  const dirZ = new Float64Array(count);

  let cursor = 0;
  for (let i = 0; i < count; i += 1) {
    const p = phases[i]!;
    startTimes[i] = cursor;
    cursor += p.dur;
    endTimes[i] = cursor;
    isWait[i] = p.wait;
    fromX[i] = p.ax; fromY[i] = p.ay; fromZ[i] = p.az;
    toX[i] = p.bx; toY[i] = p.by; toZ[i] = p.bz;
    dirX[i] = p.dx; dirY[i] = p.dy; dirZ[i] = p.dz;
  }

  return {
    totalDuration: cursor,
    count,
    startTimes,
    endTimes,
    isWait,
    fromX, fromY, fromZ,
    toX, toY, toZ,
    dirX, dirY, dirZ,
  };
}

/**
 * Strictly zero-GC sampler for patrol route preview animations inside useFrame.
 */
export function samplePatrolTimeline(
  tl: PatrolTimeline,
  elapsedSec: number,
  outPos: THREE.Vector3,
  outDir: THREE.Vector3,
): void {
  if (tl.count === 0 || tl.totalDuration <= 1e-5) {
    outPos.set(0, 0, 0);
    outDir.set(0, 0, 1);
    return;
  }
  const t = ((elapsedSec % tl.totalDuration) + tl.totalDuration) % tl.totalDuration;
  let idx = tl.count - 1;
  for (let i = 0; i < tl.count; i += 1) {
    if (t <= tl.endTimes[i]!) {
      idx = i;
      break;
    }
  }
  if (tl.isWait[idx] === 1) {
    outPos.set(tl.fromX[idx]!, tl.fromY[idx]!, tl.fromZ[idx]!);
  } else {
    const span = Math.max(1e-6, tl.endTimes[idx]! - tl.startTimes[idx]!);
    const u = Math.max(0, Math.min(1, (t - tl.startTimes[idx]!) / span));
    outPos.set(
      tl.fromX[idx]! + (tl.toX[idx]! - tl.fromX[idx]!) * u,
      tl.fromY[idx]! + (tl.toY[idx]! - tl.fromY[idx]!) * u,
      tl.fromZ[idx]! + (tl.toZ[idx]! - tl.fromZ[idx]!) * u,
    );
  }
  outDir.set(tl.dirX[idx]!, tl.dirY[idx]!, tl.dirZ[idx]!);
}

export function computeRulerMetrics(
  points: readonly Vec3[],
  hoverPoint?: Vec3 | null,
): RulerMetrics | null {
  let useHover = false;
  if (hoverPoint && points.length > 0) {
    const prev = points[points.length - 1]!;
    useHover = Math.hypot(hoverPoint.x - prev.x, hoverPoint.y - prev.y, hoverPoint.z - prev.z) > 0.01;
  }
  const count = points.length + (useHover ? 1 : 0);
  if (count < 2) return null;

  let totalDist = 0;
  let horizDist = 0;
  const getPt = (i: number): Vec3 => (i < points.length ? points[i]! : hoverPoint!);

  for (let i = 0; i < count - 1; i += 1) {
    const a = getPt(i);
    const b = getPt(i + 1);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    horizDist += Math.hypot(dx, dz);
    totalDist += Math.hypot(dx, dy, dz);
  }

  const first = getPt(0);
  const last = getPt(count - 1);
  const deltaY = last.y - first.y;
  const lastPrev = getPt(count - 2);
  const segHoriz = Math.hypot(last.x - lastPrev.x, last.z - lastPrev.z);
  const segDy = Math.abs(last.y - lastPrev.y);
  const slopeDeg = segHoriz > 1e-4 ? (Math.atan2(segDy, segHoriz) * 180) / Math.PI : segDy > 1e-4 ? 90 : 0;

  return {
    totalDist,
    horizDist,
    deltaY,
    slopeDeg,
    segmentCount: count - 1,
  };
}

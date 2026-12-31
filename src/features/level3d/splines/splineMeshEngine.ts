import * as THREE from 'three';
import { getTerrainHeightAtWorld } from '../primitives/terrainMorphEngine';
import type { SceneObject3d, SceneSpline3d, Vec3 } from '../types';

export interface SplineSample {
  pos: THREE.Vector3;
  right: THREE.Vector3;
  dist: number;
}

export function createEmptySplineGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(0), 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(0), 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(0), 2));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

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

export function sampleSplinePoints(
  spline: SceneSpline3d,
  terrains: readonly SceneObject3d[],
): SplineSample[] {
  const rawPts = spline.points;
  if (rawPts.length < 2) return [];

  const ctrl = rawPts.map((p) => new THREE.Vector3(p.x, p.y, p.z));
  const segs = Math.max(1, Math.min(24, Math.round(spline.segmentsPerSpan || 8)));
  const sampled: THREE.Vector3[] = [];

  if (spline.smooth && ctrl.length >= 2) {
    const curve = new THREE.CatmullRomCurve3(ctrl, spline.closed, 'centripetal', 0.5);
    const spanCount = spline.closed ? ctrl.length : ctrl.length - 1;
    const total = Math.max(4, spanCount * segs);
    for (let i = 0; i <= total; i += 1) {
      if (spline.closed && i === total) continue;
      sampled.push(curve.getPoint(i / total));
    }
  } else {
    const spanCount = spline.closed ? ctrl.length : ctrl.length - 1;
    const sub = spline.conformToTerrain ? Math.max(4, segs) : 1;
    for (let i = 0; i < spanCount; i += 1) {
      const a = ctrl[i]!;
      const b = ctrl[(i + 1) % ctrl.length]!;
      for (let s = 0; s < sub; s += 1) {
        const t = s / sub;
        sampled.push(new THREE.Vector3().lerpVectors(a, b, t));
      }
    }
    if (!spline.closed) sampled.push(ctrl[ctrl.length - 1]!.clone());
  }

  if (spline.conformToTerrain && terrains.length > 0) {
    for (let i = 0; i < sampled.length; i += 1) {
      const p = sampled[i]!;
      const th = sampleTerrainHeight(p.x, p.z, terrains);
      if (th !== null) p.y = th;
    }
  }

  const out: SplineSample[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3();
  const prevRight = new THREE.Vector3(1, 0, 0);
  let dist = 0;

  for (let i = 0; i < sampled.length; i += 1) {
    const curr = sampled[i]!;
    if (i > 0) dist += curr.distanceTo(sampled[i - 1]!);
    const prev = i > 0 ? sampled[i - 1]! : spline.closed ? sampled[sampled.length - 1]! : curr;
    const next = i < sampled.length - 1 ? sampled[i + 1]! : spline.closed ? sampled[0]! : curr;
    tangent.subVectors(next, prev);
    tangent.y = 0;
    const right = new THREE.Vector3();
    if (tangent.lengthSq() > 1e-6) {
      tangent.normalize();
      right.crossVectors(tangent, up).normalize();
      prevRight.copy(right);
    } else {
      right.copy(prevRight);
    }
    out.push({ pos: curr, right, dist });
  }
  return out;
}

function pushQuad(
  pos: number[],
  uv: number[],
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3,
  d: THREE.Vector3,
  ua: [number, number],
  ub: [number, number],
  uc: [number, number],
  ud: [number, number],
): void {
  pos.push(
    a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z,
    a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z,
  );
  uv.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1], ua[0], ua[1], uc[0], uc[1], ud[0], ud[1]);
}

function buildBoxAt(
  pos: number[],
  uv: number[],
  center: THREE.Vector3,
  right: THREE.Vector3,
  forward: THREE.Vector3,
  hx: number,
  y0: number,
  y1: number,
  hz: number,
  tileU: number,
  tileV: number,
): void {
  const mk = (sx: number, y: number, sz: number) =>
    new THREE.Vector3(
      center.x + right.x * sx + forward.x * sz,
      y,
      center.z + right.z * sx + forward.z * sz,
    );
  const b0 = mk(-hx, y0, -hz);
  const b1 = mk(hx, y0, -hz);
  const b2 = mk(hx, y0, hz);
  const b3 = mk(-hx, y0, hz);
  const t0 = mk(-hx, y1, -hz);
  const t1 = mk(hx, y1, -hz);
  const t2 = mk(hx, y1, hz);
  const t3 = mk(-hx, y1, hz);
  const h = Math.max(0.05, y1 - y0) / tileV;
  const w = (hx * 2) / tileU;
  const d = (hz * 2) / tileU;
  pushQuad(pos, uv, b0, b1, t1, t0, [0, 0], [w, 0], [w, h], [0, h]);
  pushQuad(pos, uv, b1, b2, t2, t1, [0, 0], [d, 0], [d, h], [0, h]);
  pushQuad(pos, uv, b2, b3, t3, t2, [0, 0], [w, 0], [w, h], [0, h]);
  pushQuad(pos, uv, b3, b0, t0, t3, [0, 0], [d, 0], [d, h], [0, h]);
  pushQuad(pos, uv, t0, t1, t2, t3, [0, 0], [w, 0], [w, d], [0, d]);
}

function finalizeGeometry(pos: number[], uv: number[]): THREE.BufferGeometry {
  if (pos.length < 9) return createEmptySplineGeometry();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

export function buildSplineGeometry(
  spline: SceneSpline3d,
  terrains: readonly SceneObject3d[],
): THREE.BufferGeometry {
  const samples = sampleSplinePoints(spline, terrains);
  if (samples.length < 2) return createEmptySplineGeometry();

  const pos: number[] = [];
  const uv: number[] = [];
  const halfW = Math.max(0.05, spline.width) * 0.5;
  const height = Math.max(0.1, spline.height);
  const tileU = Math.max(0.1, spline.uvTile[0] || 2);
  const tileV = Math.max(0.1, spline.uvTile[1] || 2);
  const spanCount = spline.closed ? samples.length : samples.length - 1;
  const segDist = (i: number) => {
    const a = samples[i]!;
    const b = samples[(i + 1) % samples.length]!;
    return i < samples.length - 1 ? b.dist : a.dist + a.pos.distanceTo(b.pos);
  };

  if (spline.mode === 'road') {
    const lift = 0.04;
    for (let i = 0; i < spanCount; i += 1) {
      const a = samples[i]!;
      const b = samples[(i + 1) % samples.length]!;
      const d1 = segDist(i) / tileV;
      const d0 = a.dist / tileV;
      const u = spline.width / tileU;
      const aL = new THREE.Vector3(a.pos.x - a.right.x * halfW, a.pos.y + lift, a.pos.z - a.right.z * halfW);
      const aR = new THREE.Vector3(a.pos.x + a.right.x * halfW, a.pos.y + lift, a.pos.z + a.right.z * halfW);
      const bR = new THREE.Vector3(b.pos.x + b.right.x * halfW, b.pos.y + lift, b.pos.z + b.right.z * halfW);
      const bL = new THREE.Vector3(b.pos.x - b.right.x * halfW, b.pos.y + lift, b.pos.z - b.right.z * halfW);
      pushQuad(pos, uv, aL, aR, bR, bL, [0, d0], [u, d0], [u, d1], [0, d1]);
    }
    return finalizeGeometry(pos, uv);
  }

  if (spline.mode === 'wall') {
    const skirt = spline.conformToTerrain ? 0.35 : 0;
    const hTile = height / tileV;
    const wTile = spline.width / tileU;
    for (let i = 0; i < spanCount; i += 1) {
      const a = samples[i]!;
      const b = samples[(i + 1) % samples.length]!;
      const d0 = a.dist / tileU;
      const d1 = segDist(i) / tileU;
      const aBL = new THREE.Vector3(a.pos.x - a.right.x * halfW, a.pos.y - skirt, a.pos.z - a.right.z * halfW);
      const aBR = new THREE.Vector3(a.pos.x + a.right.x * halfW, a.pos.y - skirt, a.pos.z + a.right.z * halfW);
      const aTL = new THREE.Vector3(a.pos.x - a.right.x * halfW, a.pos.y + height, a.pos.z - a.right.z * halfW);
      const aTR = new THREE.Vector3(a.pos.x + a.right.x * halfW, a.pos.y + height, a.pos.z + a.right.z * halfW);
      const bBL = new THREE.Vector3(b.pos.x - b.right.x * halfW, b.pos.y - skirt, b.pos.z - b.right.z * halfW);
      const bBR = new THREE.Vector3(b.pos.x + b.right.x * halfW, b.pos.y - skirt, b.pos.z + b.right.z * halfW);
      const bTL = new THREE.Vector3(b.pos.x - b.right.x * halfW, b.pos.y + height, b.pos.z - b.right.z * halfW);
      const bTR = new THREE.Vector3(b.pos.x + b.right.x * halfW, b.pos.y + height, b.pos.z + b.right.z * halfW);
      pushQuad(pos, uv, aTL, aTR, bTR, bTL, [0, d0], [wTile, d0], [wTile, d1], [0, d1]);
      pushQuad(pos, uv, aBL, bBL, bTL, aTL, [d0, 0], [d1, 0], [d1, hTile], [d0, hTile]);
      pushQuad(pos, uv, bBR, aBR, aTR, bTR, [d1, 0], [d0, 0], [d0, hTile], [d1, hTile]);
      if (!spline.closed && i === 0) pushQuad(pos, uv, aBR, aBL, aTL, aTR, [0, 0], [wTile, 0], [wTile, hTile], [0, hTile]);
      if (!spline.closed && i === spanCount - 1) pushQuad(pos, uv, bBL, bBR, bTR, bTL, [0, 0], [wTile, 0], [wTile, hTile], [0, hTile]);
    }
    return finalizeGeometry(pos, uv);
  }

  // Fence mode: posts + 2 horizontal rails merged into one BufferGeometry
  const postHalf = Math.max(0.05, Math.min(0.22, spline.width * 0.5));
  const railHalfW = postHalf * 0.55;
  const railHalfH = Math.max(0.03, Math.min(0.08, height * 0.055));
  const railLevels = [height * 0.36, height * 0.8];
  const skirt = spline.conformToTerrain ? 0.25 : 0;
  const up = new THREE.Vector3(0, 1, 0);
  const fwd = new THREE.Vector3();
  const spacing = Math.max(1.4, Math.min(3.2, spline.width * 10));
  const totalLen = samples[samples.length - 1]!.dist + (spline.closed ? samples[samples.length - 1]!.pos.distanceTo(samples[0]!.pos) : 0);
  let nextPost = 0;

  for (let i = 0; i < samples.length; i += 1) {
    const s = samples[i]!;
    const isEnd = !spline.closed && i === samples.length - 1;
    if (s.dist >= nextPost || i === 0 || isEnd) {
      fwd.crossVectors(up, s.right).normalize();
      buildBoxAt(pos, uv, s.pos, s.right, fwd, postHalf, s.pos.y - skirt, s.pos.y + height, postHalf, tileU, tileV);
      while (nextPost <= s.dist && spacing > 0.1) nextPost += spacing;
    }
  }
  if (totalLen > 0.1) {
    for (let i = 0; i < spanCount; i += 1) {
      const a = samples[i]!;
      const b = samples[(i + 1) % samples.length]!;
      const d0 = a.dist / tileU;
      const d1 = segDist(i) / tileU;
      for (const ry of railLevels) {
        const y0 = ry - railHalfH;
        const y1 = ry + railHalfH;
        const a0L = new THREE.Vector3(a.pos.x - a.right.x * railHalfW, a.pos.y + y0, a.pos.z - a.right.z * railHalfW);
        const a0R = new THREE.Vector3(a.pos.x + a.right.x * railHalfW, a.pos.y + y0, a.pos.z + a.right.z * railHalfW);
        const a1L = new THREE.Vector3(a.pos.x - a.right.x * railHalfW, a.pos.y + y1, a.pos.z - a.right.z * railHalfW);
        const a1R = new THREE.Vector3(a.pos.x + a.right.x * railHalfW, a.pos.y + y1, a.pos.z + a.right.z * railHalfW);
        const b0L = new THREE.Vector3(b.pos.x - b.right.x * railHalfW, b.pos.y + y0, b.pos.z - b.right.z * railHalfW);
        const b0R = new THREE.Vector3(b.pos.x + b.right.x * railHalfW, b.pos.y + y0, b.pos.z + b.right.z * railHalfW);
        const b1L = new THREE.Vector3(b.pos.x - b.right.x * railHalfW, b.pos.y + y1, b.pos.z - b.right.z * railHalfW);
        const b1R = new THREE.Vector3(b.pos.x + b.right.x * railHalfW, b.pos.y + y1, b.pos.z + b.right.z * railHalfW);
        pushQuad(pos, uv, a1L, a1R, b1R, b1L, [d0, 0], [d0, 0.2], [d1, 0.2], [d1, 0]);
        pushQuad(pos, uv, b0L, b0R, a0R, a0L, [d1, 0], [d1, 0.2], [d0, 0.2], [d0, 0]);
        pushQuad(pos, uv, a0L, b0L, b1L, a1L, [d0, 0], [d1, 0], [d1, 0.2], [d0, 0.2]);
        pushQuad(pos, uv, b0R, a0R, a1R, b1R, [d1, 0], [d0, 0], [d0, 0.2], [d1, 0.2]);
      }
    }
  }
  return finalizeGeometry(pos, uv);
}

export function computeSplineCenter(spline: SceneSpline3d): Vec3 {
  if (spline.points.length === 0) return { x: 0, y: 0, z: 0 };
  let sx = 0; let sy = 0; let sz = 0;
  for (const p of spline.points) { sx += p.x; sy += p.y; sz += p.z; }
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

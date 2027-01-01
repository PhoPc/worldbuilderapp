import * as THREE from 'three';
import type { SceneObject3d, SceneSpline3d } from '../types';
import {
  computeSplineBoundingRadius,
  computeSplineCenter,
  sampleSplinePoints,
  sampleTerrainHeight,
  type SplineSample,
} from './splineSampling';

export {
  computeSplineBoundingRadius,
  computeSplineCenter,
  sampleSplinePoints,
  sampleTerrainHeight,
  type SplineSample,
};

export function createEmptySplineGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(0), 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(0), 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(0), 2));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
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

function offsetPoint(s: SplineSample, scale: number, y: number): THREE.Vector3 {
  return new THREE.Vector3(
    s.pos.x + s.offsetRight.x * scale,
    y,
    s.pos.z + s.offsetRight.z * scale,
  );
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
    const u = spline.width / tileU;
    for (let i = 0; i < spanCount; i += 1) {
      const a = samples[i]!;
      const b = samples[(i + 1) % samples.length]!;
      const d0 = a.dist / tileV;
      const d1 = segDist(i) / tileV;
      pushQuad(
        pos, uv,
        offsetPoint(a, -halfW, a.pos.y + lift),
        offsetPoint(a, halfW, a.pos.y + lift),
        offsetPoint(b, halfW, b.pos.y + lift),
        offsetPoint(b, -halfW, b.pos.y + lift),
        [0, d0], [u, d0], [u, d1], [0, d1],
      );
    }
    return finalizeGeometry(pos, uv);
  }

  if (spline.mode === 'wall') {
    const skirt = spline.conformToTerrain ? 0.35 : 0;
    const hTile = (height + skirt) / tileV;
    const wTile = spline.width / tileU;
    for (let i = 0; i < spanCount; i += 1) {
      const a = samples[i]!;
      const b = samples[(i + 1) % samples.length]!;
      const d0 = a.dist / tileU;
      const d1 = segDist(i) / tileU;
      const aBL = offsetPoint(a, -halfW, a.pos.y - skirt);
      const aBR = offsetPoint(a, halfW, a.pos.y - skirt);
      const aTL = offsetPoint(a, -halfW, a.pos.y + height);
      const aTR = offsetPoint(a, halfW, a.pos.y + height);
      const bBL = offsetPoint(b, -halfW, b.pos.y - skirt);
      const bBR = offsetPoint(b, halfW, b.pos.y - skirt);
      const bTL = offsetPoint(b, -halfW, b.pos.y + height);
      const bTR = offsetPoint(b, halfW, b.pos.y + height);

      // Strict outward CCW winding for watertight 2-manifold solid (CSG-ready)
      pushQuad(pos, uv, aTL, aTR, bTR, bTL, [0, d0], [wTile, d0], [wTile, d1], [0, d1]);
      pushQuad(pos, uv, aBR, aBL, bBL, bBR, [wTile, d0], [0, d0], [0, d1], [wTile, d1]);
      pushQuad(pos, uv, bBL, aBL, aTL, bTL, [d1, 0], [d0, 0], [d0, hTile], [d1, hTile]);
      pushQuad(pos, uv, aBR, bBR, bTR, aTR, [d0, 0], [d1, 0], [d1, hTile], [d0, hTile]);
      if (!spline.closed && i === 0) {
        pushQuad(pos, uv, aBL, aBR, aTR, aTL, [0, 0], [wTile, 0], [wTile, hTile], [0, hTile]);
      }
      if (!spline.closed && i === spanCount - 1) {
        pushQuad(pos, uv, bBR, bBL, bTL, bTR, [0, 0], [wTile, 0], [wTile, hTile], [0, hTile]);
      }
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
  const totalLen =
    samples[samples.length - 1]!.dist +
    (spline.closed ? samples[samples.length - 1]!.pos.distanceTo(samples[0]!.pos) : 0);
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
        const a0L = offsetPoint(a, -railHalfW, a.pos.y + y0);
        const a0R = offsetPoint(a, railHalfW, a.pos.y + y0);
        const a1L = offsetPoint(a, -railHalfW, a.pos.y + y1);
        const a1R = offsetPoint(a, railHalfW, a.pos.y + y1);
        const b0L = offsetPoint(b, -railHalfW, b.pos.y + y0);
        const b0R = offsetPoint(b, railHalfW, b.pos.y + y0);
        const b1L = offsetPoint(b, -railHalfW, b.pos.y + y1);
        const b1R = offsetPoint(b, railHalfW, b.pos.y + y1);
        pushQuad(pos, uv, a1L, a1R, b1R, b1L, [d0, 0], [d0, 0.2], [d1, 0.2], [d1, 0]);
        pushQuad(pos, uv, b0L, b0R, a0R, a0L, [d1, 0], [d1, 0.2], [d0, 0.2], [d0, 0]);
        pushQuad(pos, uv, b0L, a0L, a1L, b1L, [d1, 0], [d0, 0], [d0, 0.2], [d1, 0.2]);
        pushQuad(pos, uv, a0R, b0R, b1R, a1R, [d0, 0], [d1, 0], [d1, 0.2], [d0, 0.2]);
      }
    }
  }
  return finalizeGeometry(pos, uv);
}

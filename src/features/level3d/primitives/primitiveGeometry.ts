import * as THREE from 'three';
import type { MinimapTag, ObjectMorphParams, PrimitiveKind, SceneObjectKind, Vec3 } from '../types';

export const MIN_SCALE_3D = 0.05;
export const MIN_UV_TILE_SCALE = 0.1;
export const FLOOR_ELEVATION_OFFSET = 0;

export interface PrimitiveDefaults {
  scale: Vec3;
  baseY: number;
  minimapTag: MinimapTag;
  textureId?: string | null;
}

export function clampScale3d(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(MIN_SCALE_3D, Math.round(value * 1000) / 1000);
}

export function clampVec3Scale(scale: Vec3): Vec3 {
  return {
    x: clampScale3d(scale.x),
    y: clampScale3d(scale.y),
    z: clampScale3d(scale.z),
  };
}

export function getPrimitiveDefaults(kind: PrimitiveKind): PrimitiveDefaults {
  switch (kind) {
    case 'cube':
      return { scale: { x: 2, y: 2, z: 2 }, baseY: 1, minimapTag: 'wall' };
    case 'cylinder':
      return { scale: { x: 1, y: 2, z: 1 }, baseY: 1, minimapTag: 'cover' };
    case 'sphere':
      return { scale: { x: 1.5, y: 1.5, z: 1.5 }, baseY: 0.75, minimapTag: 'custom' };
    case 'prism':
      return { scale: { x: 2, y: 1.5, z: 2 }, baseY: 0.75, minimapTag: 'cover' };
    case 'floor':
      return { scale: { x: 10, y: 1, z: 10 }, baseY: FLOOR_ELEVATION_OFFSET, minimapTag: 'floor' };
    case 'terrain':
      return { scale: { x: 20, y: 1, z: 20 }, baseY: FLOOR_ELEVATION_OFFSET, minimapTag: 'floor', textureId: 'grass' };
  }
}

export function hasActiveMorph(morph?: ObjectMorphParams): boolean {
  if (!morph) return false;
  return (
    morph.taper !== 0 ||
    morph.bend !== 0 ||
    morph.twist !== 0 ||
    morph.shearX !== 0 ||
    morph.shearZ !== 0 ||
    morph.bulge !== 0
  );
}

function buildTriangularPrismGeometry(segments = 1): THREE.BufferGeometry {
  const bbl = [-0.5, -0.5, -0.5];
  const bbr = [0.5, -0.5, -0.5];
  const bfl = [-0.5, -0.5, 0.5];
  const bfr = [0.5, -0.5, 0.5];
  const tbl = [-0.5, 0.5, -0.5];
  const tbr = [0.5, 0.5, -0.5];

  const raw: number[] = [];
  const pushQuad = (a: number[], b: number[], c: number[], d: number[]) => {
    const n = Math.max(1, segments);
    const lerp = (p: number[], q: number[], t: number) => [
      (p[0] ?? 0) + ((q[0] ?? 0) - (p[0] ?? 0)) * t,
      (p[1] ?? 0) + ((q[1] ?? 0) - (p[1] ?? 0)) * t,
      (p[2] ?? 0) + ((q[2] ?? 0) - (p[2] ?? 0)) * t,
    ];
    for (let i = 0; i < n; i += 1) {
      const u0 = i / n;
      const u1 = (i + 1) / n;
      const ab0 = lerp(a, b, u0);
      const ab1 = lerp(a, b, u1);
      const dc0 = lerp(d, c, u0);
      const dc1 = lerp(d, c, u1);
      for (let j = 0; j < n; j += 1) {
        const v0 = j / n;
        const v1 = (j + 1) / n;
        const p00 = lerp(ab0, dc0, v0);
        const p10 = lerp(ab1, dc1, v0);
        const p11 = lerp(ab1, dc1, v1);
        const p01 = lerp(ab0, dc0, v1);
        raw.push(...p00, ...p10, ...p11, ...p00, ...p11, ...p01);
      }
    }
  };
  const pushTri = (a: number[], b: number[], c: number[]) => {
    const n = Math.max(1, segments);
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < n - i; j += 1) {
        const pt = (ii: number, jj: number) => {
          const u = ii / n;
          const v = jj / n;
          const w = 1 - u - v;
          return [
            (a[0] ?? 0) * w + (b[0] ?? 0) * u + (c[0] ?? 0) * v,
            (a[1] ?? 0) * w + (b[1] ?? 0) * u + (c[1] ?? 0) * v,
            (a[2] ?? 0) * w + (b[2] ?? 0) * u + (c[2] ?? 0) * v,
          ];
        };
        raw.push(...pt(i, j), ...pt(i + 1, j), ...pt(i, j + 1));
        if (i + j + 1 < n) {
          raw.push(...pt(i + 1, j), ...pt(i + 1, j + 1), ...pt(i, j + 1));
        }
      }
    }
  };

  pushQuad(bbl, bbr, bfr, bfl);
  pushQuad(bbr, bbl, tbl, tbr);
  pushQuad(bfl, bfr, tbr, tbl);
  pushTri(bbl, bfl, tbl);
  pushTri(bfr, bbr, tbr);

  const positions = new Float32Array(raw);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((positions.length / 3) * 2), 2));
  return geometry;
}

export function createPrimitiveGeometry(kind: PrimitiveKind, morph?: ObjectMorphParams): THREE.BufferGeometry {
  const segs = hasActiveMorph(morph) ? 14 : 1;
  switch (kind) {
    case 'cube':
      return new THREE.BoxGeometry(1, 1, 1, segs, segs, segs);
    case 'cylinder': {
      const hSegs = hasActiveMorph(morph) ? 14 : 1;
      const geometry = new THREE.CylinderGeometry(0.5, 0.5, 1, 32, hSegs);
      const uv = geometry.getAttribute('uv');
      if (uv instanceof THREE.BufferAttribute) geometry.userData.baseUV = Float32Array.from(uv.array);
      return geometry;
    }
    case 'sphere': {
      const geometry = new THREE.SphereGeometry(0.5, 32, 24);
      const uv = geometry.getAttribute('uv');
      if (uv instanceof THREE.BufferAttribute) geometry.userData.baseUV = Float32Array.from(uv.array);
      return geometry;
    }
    case 'prism':
      return buildTriangularPrismGeometry(hasActiveMorph(morph) ? 10 : 1);
    case 'floor': {
      const geometry = new THREE.PlaneGeometry(1, 1, segs, segs);
      geometry.rotateX(-Math.PI / 2);
      return geometry;
    }
    case 'terrain': {
      const geometry = new THREE.PlaneGeometry(1, 1, 48, 48);
      geometry.rotateX(-Math.PI / 2);
      return geometry;
    }
  }
}

export function applyWorldSpaceUVs(
  geometry: THREE.BufferGeometry,
  kind: PrimitiveKind,
  scale: Vec3,
  uvTileScale: number,
): void {
  const pos = geometry.getAttribute('position');
  const norm = geometry.getAttribute('normal');
  const uv = geometry.getAttribute('uv');
  if (!(pos instanceof THREE.BufferAttribute) || !(norm instanceof THREE.BufferAttribute) || !(uv instanceof THREE.BufferAttribute)) {
    return;
  }

  const sx = clampScale3d(scale.x);
  const sy = clampScale3d(scale.y);
  const sz = clampScale3d(scale.z);
  const tile = Math.max(MIN_UV_TILE_SCALE, Number.isFinite(uvTileScale) ? uvTileScale : 1);

  // Seamless planar XZ world-space UVs for terrain (prevents seam artifacts on slopes)
  if (kind === 'terrain') {
    for (let i = 0; i < pos.count; i += 1) {
      uv.setXY(i, (pos.getX(i) * sx) / tile, (pos.getZ(i) * sz) / tile);
    }
    uv.needsUpdate = true;
    return;
  }

  if (kind === 'cylinder') {
    const baseUV = geometry.userData.baseUV as Float32Array | undefined;
    const circumference = Math.PI * ((sx + sz) / 2);
    for (let i = 0; i < pos.count; i += 1) {
      if (Math.abs(norm.getY(i)) > 0.7) {
        uv.setXY(i, (pos.getX(i) * sx) / tile, (pos.getZ(i) * sz) / tile);
      } else {
        const u0 = baseUV ? (baseUV[i * 2] ?? 0) : 0;
        uv.setXY(i, (u0 * circumference) / tile, (pos.getY(i) * sy + sy * 0.5) / tile);
      }
    }
    uv.needsUpdate = true;
    return;
  }

  if (kind === 'sphere') {
    const baseUV = geometry.userData.baseUV as Float32Array | undefined;
    const horizArc = Math.PI * ((sx + sz) / 2);
    const vertArc = Math.PI * 0.5 * ((sy + (sx + sz) / 2) / 2);
    for (let i = 0; i < pos.count; i += 1) {
      const u0 = baseUV ? (baseUV[i * 2] ?? 0) : uv.getX(i);
      const v0 = baseUV ? (baseUV[i * 2 + 1] ?? 0) : uv.getY(i);
      uv.setXY(i, (u0 * horizArc) / tile, (v0 * vertArc) / tile);
    }
    uv.needsUpdate = true;
    return;
  }

  for (let i = 0; i < pos.count; i += 1) {
    const wx = pos.getX(i) * sx;
    const wy = pos.getY(i) * sy;
    const wz = pos.getZ(i) * sz;
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const nz = Math.abs(norm.getZ(i));
    if (ny >= nx && ny >= nz) uv.setXY(i, wx / tile, wz / tile);
    else if (nx >= nz) uv.setXY(i, wz / tile, wy / tile);
    else uv.setXY(i, wx / tile, wy / tile);
  }
  uv.needsUpdate = true;
}

export function computeObjectBoundingRadius(
  kind: SceneObjectKind,
  scale: Vec3,
  baseSize?: Vec3,
): number {
  const bx = kind === 'custom' ? (baseSize?.x ?? 1) : 1;
  const by = kind === 'custom' ? (baseSize?.y ?? 1) : 1;
  const bz = kind === 'custom' ? (baseSize?.z ?? 1) : 1;
  const sx = clampScale3d(scale.x) * bx;
  const sy = kind === 'floor' ? 0.25 : kind === 'terrain' ? 2.5 : clampScale3d(scale.y) * by;
  const sz = clampScale3d(scale.z) * bz;
  return Math.max(0.75, Math.hypot(sx, sy, sz) * 0.5);
}

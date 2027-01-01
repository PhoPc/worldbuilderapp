import { captureRegion, getRasterCanvas, getRasterDimensions } from '../canvas/rasterRegistry';
import type { DirtyRect } from '../types';

export type CoastlineTargetMode = 'newLayer' | 'activeLayer';

export interface CoastlineSettings {
  sourceLayerId: string; // 'active' or raster layer ID
  alphaThreshold: number; // 1..254
  strokeWidth: number; // 1..8 px
  strokeColor: string;
  rippleRings: number; // 0..3
  rippleColor: string;
  targetMode: CoastlineTargetMode;
}

export type CoastlineGenerationResult =
  | {
      ok: true;
      targetMode: CoastlineTargetMode;
      rect: DirtyRect;
      before?: ImageData;
      after?: ImageData;
      fullLayerData?: ImageData;
    }
  | { ok: false; reason: 'empty' | 'noSource' | 'invalidTarget' };

const INF = 1e12;
const MAX_EDT_DIM = 1024;

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3
    ? `${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`
    : clean.padEnd(6, '0').slice(0, 6);
  const n = Number.parseInt(full, 16);
  return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [30, 41, 59];
}

function edt1d(
  f: Float32Array<ArrayBuffer>,
  out: Float32Array<ArrayBuffer>,
  n: number,
  v: Int32Array<ArrayBuffer>,
  z: Float32Array<ArrayBuffer>,
): void {
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;
  for (let q = 1; q < n; q += 1) {
    let s = 0;
    while (true) {
      const r = v[k]!;
      s = ((f[q]! + q * q) - (f[r]! + r * r)) / (2 * q - 2 * r);
      if (s <= z[k]! && k > 0) k -= 1;
      else break;
    }
    k += 1;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q += 1) {
    while (z[k + 1]! < q) k += 1;
    const d = q - v[k]!;
    out[q] = d * d + f[v[k]!]!;
  }
}

function computeDistanceField(mask: Uint8Array<ArrayBuffer>, gw: number, gh: number): Float32Array<ArrayBuffer> {
  const grid = new Float32Array(gw * gh);
  for (let i = 0; i < gw * gh; i += 1) grid[i] = mask[i] ? 0 : INF;

  const maxLen = Math.max(gw, gh);
  const lineIn = new Float32Array(maxLen);
  const lineOut = new Float32Array(maxLen);
  const v = new Int32Array(maxLen);
  const z = new Float32Array(maxLen + 1);

  for (let y = 0; y < gh; y += 1) {
    const off = y * gw;
    for (let x = 0; x < gw; x += 1) lineIn[x] = grid[off + x]!;
    edt1d(lineIn, lineOut, gw, v, z);
    for (let x = 0; x < gw; x += 1) grid[off + x] = lineOut[x]!;
  }
  for (let x = 0; x < gw; x += 1) {
    for (let y = 0; y < gh; y += 1) lineIn[y] = grid[y * gw + x]!;
    edt1d(lineIn, lineOut, gh, v, z);
    for (let y = 0; y < gh; y += 1) grid[y * gw + x] = Math.sqrt(Math.max(0, lineOut[y]!));
  }
  return grid;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1e-4)));
  return t * t * (3 - 2 * t);
}

function sampleEdtBilinear(edt: Float32Array<ArrayBuffer>, gw: number, gh: number, gx: number, gy: number): number {
  const x0 = Math.max(0, Math.min(gw - 1, Math.floor(gx)));
  const y0 = Math.max(0, Math.min(gh - 1, Math.floor(gy)));
  const x1 = Math.min(gw - 1, x0 + 1);
  const y1 = Math.min(gh - 1, y0 + 1);
  const tx = Math.max(0, Math.min(1, gx - x0));
  const ty = Math.max(0, Math.min(1, gy - y0));
  const d00 = edt[y0 * gw + x0]!;
  const d10 = edt[y0 * gw + x1]!;
  const d01 = edt[y1 * gw + x0]!;
  const d11 = edt[y1 * gw + x1]!;
  return (d00 * (1 - tx) + d10 * tx) * (1 - ty) + (d01 * (1 - tx) + d11 * tx) * ty;
}

export function generateCoastline(
  sourceLayerId: string,
  targetLayerId: string | null,
  settings: CoastlineSettings,
): CoastlineGenerationResult {
  const sourceCanvas = getRasterCanvas(sourceLayerId);
  if (!sourceCanvas) return { ok: false, reason: 'noSource' };
  const sctx = sourceCanvas.getContext('2d');
  if (!sctx) return { ok: false, reason: 'noSource' };

  const { width, height } = getRasterDimensions();
  const fullData = sctx.getImageData(0, 0, width, height).data;
  const threshold = Math.max(1, Math.min(254, Math.round(settings.alphaThreshold)));

  let minX = width; let minY = height; let maxX = -1; let maxY = -1;
  for (let y = 0; y < height; y += 1) {
    const rowOff = y * width * 4;
    for (let x = 0; x < width; x += 1) {
      if ((fullData[rowOff + x * 4 + 3] ?? 0) >= threshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return { ok: false, reason: 'empty' };

  const strokeW = Math.max(1, Math.min(8, settings.strokeWidth));
  const rings = Math.max(0, Math.min(3, Math.round(settings.rippleRings)));
  const maxReach = Math.ceil(strokeW + rings * (strokeW * 2.2 + 8) + 12);
  const bx = Math.max(0, minX - maxReach);
  const by = Math.max(0, minY - maxReach);
  const bw = Math.min(width, maxX + maxReach + 1) - bx;
  const bh = Math.min(height, maxY + maxReach + 1) - by;
  const rect: DirtyRect = { x: bx, y: by, width: bw, height: bh };

  const scale = Math.min(1, MAX_EDT_DIM / Math.max(bw, bh));
  const gw = Math.max(2, Math.round(bw * scale));
  const gh = Math.max(2, Math.round(bh * scale));
  const workCanvas = document.createElement('canvas');
  workCanvas.width = gw;
  workCanvas.height = gh;
  const wctx = workCanvas.getContext('2d');
  if (!wctx) return { ok: false, reason: 'noSource' };
  wctx.drawImage(sourceCanvas, bx, by, bw, bh, 0, 0, gw, gh);
  const wData = wctx.getImageData(0, 0, gw, gh).data;
  const mask = new Uint8Array(gw * gh);
  for (let i = 0; i < gw * gh; i += 1) {
    if ((wData[i * 4 + 3] ?? 0) >= Math.max(1, Math.round(threshold * 0.75))) mask[i] = 1;
  }
  const edt = computeDistanceField(mask, gw, gh);
  const invScale = 1 / scale;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = bw;
  outCanvas.height = bh;
  const octx = outCanvas.getContext('2d');
  if (!octx) return { ok: false, reason: 'noSource' };
  const outImg = octx.createImageData(bw, bh);
  const dst = outImg.data;
  const [sr, sg, sb] = hexToRgb(settings.strokeColor);
  const [rr, rg, rb] = hexToRgb(settings.rippleColor);

  const ringSpecs = Array.from({ length: rings }, (_, i) => ({
    radius: strokeW + (i + 1) * (strokeW * 2.0 + 6) + i * 2,
    halfW: Math.max(0.7, strokeW * (0.36 - 0.06 * i)),
    opacity: Math.max(0.16, 0.58 - 0.14 * i),
  }));

  for (let y = 0; y < bh; y += 1) {
    const gy = (y / Math.max(1, bh - 1)) * (gh - 1);
    for (let x = 0; x < bw; x += 1) {
      const gx = (x / Math.max(1, bw - 1)) * (gw - 1);
      const d = sampleEdtBilinear(edt, gw, gh, gx, gy) * invScale;
      if (d <= 0.01 || d > maxReach) continue;

      let alphaS = 0;
      if (d < strokeW + 1) {
        alphaS = (1 - smoothstep(strokeW - 0.65, strokeW + 0.65, d)) * smoothstep(0, 0.65, d);
      }
      let alphaR = 0;
      for (const spec of ringSpecs) {
        const diff = Math.abs(d - spec.radius);
        if (diff < spec.halfW + 0.85) {
          const a = (1 - smoothstep(spec.halfW - 0.65, spec.halfW + 0.65, diff)) * spec.opacity;
          if (a > alphaR) alphaR = a;
        }
      }
      if (alphaS <= 0.002 && alphaR <= 0.002) continue;
      const p = (y * bw + x) * 4;
      const outA = alphaS + alphaR * (1 - alphaS);
      dst[p] = Math.round((sr * alphaS + rr * alphaR * (1 - alphaS)) / outA);
      dst[p + 1] = Math.round((sg * alphaS + rg * alphaR * (1 - alphaS)) / outA);
      dst[p + 2] = Math.round((sb * alphaS + rb * alphaR * (1 - alphaS)) / outA);
      dst[p + 3] = Math.min(255, Math.round(outA * 255));
    }
  }
  octx.putImageData(outImg, 0, 0);

  if (settings.targetMode === 'newLayer') {
    const fullCanvas = document.createElement('canvas');
    fullCanvas.width = width;
    fullCanvas.height = height;
    const fctx = fullCanvas.getContext('2d');
    if (!fctx) return { ok: false, reason: 'noSource' };
    fctx.drawImage(outCanvas, bx, by);
    return {
      ok: true,
      targetMode: 'newLayer',
      rect,
      fullLayerData: fctx.getImageData(0, 0, width, height),
    };
  }

  if (!targetLayerId) return { ok: false, reason: 'invalidTarget' };
  const targetCanvas = getRasterCanvas(targetLayerId);
  const tctx = targetCanvas?.getContext('2d');
  const before = captureRegion(targetLayerId, rect);
  if (!tctx || !before) return { ok: false, reason: 'invalidTarget' };
  tctx.drawImage(outCanvas, bx, by);
  const after = captureRegion(targetLayerId, rect);
  return after
    ? { ok: true, targetMode: 'activeLayer', rect, before, after }
    : { ok: false, reason: 'invalidTarget' };
}

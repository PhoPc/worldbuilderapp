import type { CanvasPoint, DirtyRect, MorphMode } from '../types';
import { clampDirtyRect, ensureRasterCanvas, getRasterDimensions } from './rasterRegistry';

export interface MorphStrokeOptions {
  layerId: string;
  mode: MorphMode;
  size: number;
  strength: number; // 0..100
  hardness: number; // 0..100
}

export interface CompletedMorphPatch {
  layerId: string;
  rect: DirtyRect;
  before: ImageData;
  after: ImageData;
}

interface ActiveMorphState {
  options: MorphStrokeOptions;
  targetCtx: CanvasRenderingContext2D;
  lastPoint: CanvasPoint;
  dirtyMinX: number;
  dirtyMinY: number;
  dirtyMaxX: number;
  dirtyMaxY: number;
}

let baseCanvas: HTMLCanvasElement | null = null;
let activeMorph: ActiveMorphState | null = null;

function ensureBaseCanvas(width: number, height: number): HTMLCanvasElement {
  if (!baseCanvas) baseCanvas = document.createElement('canvas');
  if (baseCanvas.width !== width || baseCanvas.height !== height) {
    baseCanvas.width = width;
    baseCanvas.height = height;
  }
  return baseCanvas;
}

function sampleBilinear(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  fx: number,
  fy: number,
  out: [number, number, number, number],
): void {
  if (fx < 0 || fy < 0 || fx > w - 1 || fy > h - 1) {
    const cx = Math.max(0, Math.min(w - 1, Math.round(fx)));
    const cy = Math.max(0, Math.min(h - 1, Math.round(fy)));
    const i = (cy * w + cx) * 4;
    out[0] = data[i] ?? 0;
    out[1] = data[i + 1] ?? 0;
    out[2] = data[i + 2] ?? 0;
    out[3] = data[i + 3] ?? 0;
    return;
  }
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(w - 1, x0 + 1);
  const y1 = Math.min(h - 1, y0 + 1);
  const tx = fx - x0;
  const ty = fy - y0;
  const itx = 1 - tx;
  const ity = 1 - ty;

  const i00 = (y0 * w + x0) * 4;
  const i10 = (y0 * w + x1) * 4;
  const i01 = (y1 * w + x0) * 4;
  const i11 = (y1 * w + x1) * 4;

  for (let c = 0; c < 4; c += 1) {
    const v00 = data[i00 + c] ?? 0;
    const v10 = data[i10 + c] ?? 0;
    const v01 = data[i01 + c] ?? 0;
    const v11 = data[i11 + c] ?? 0;
    const top = v00 * itx + v10 * tx;
    const bot = v01 * itx + v11 * tx;
    out[c] = top * ity + bot * ty;
  }
}

function applyMorphDab(
  state: ActiveMorphState,
  cx: number,
  cy: number,
  moveDx: number,
  moveDy: number,
): void {
  const { options, targetCtx } = state;
  const radius = Math.max(4, options.size * 0.5);
  const pad = Math.ceil(radius) + 2;
  const rect = clampDirtyRect({ x: cx - pad, y: cy - pad, width: pad * 2, height: pad * 2 });
  if (!rect || rect.width < 2 || rect.height < 2) return;

  const srcImg = targetCtx.getImageData(rect.x, rect.y, rect.width, rect.height);
  const dstImg = targetCtx.createImageData(rect.width, rect.height);
  const src = srcImg.data;
  const dst = dstImg.data;
  dst.set(src);

  const baseCtx = baseCanvas?.getContext('2d');
  const restoreData =
    options.mode === 'smooth' && baseCtx
      ? baseCtx.getImageData(rect.x, rect.y, rect.width, rect.height).data
      : null;

  const w = rect.width;
  const h = rect.height;
  const localCx = cx - rect.x;
  const localCy = cy - rect.y;
  const strength = Math.max(0.02, Math.min(1, options.strength / 100));
  const falloffExp = 2.6 - (Math.max(0, Math.min(100, options.hardness)) / 100) * 1.9;
  const rgba: [number, number, number, number] = [0, 0, 0, 0];

  for (let py = 0; py < h; py += 1) {
    const dy = py - localCy;
    for (let px = 0; px < w; px += 1) {
      const dx = px - localCx;
      const dist = Math.hypot(dx, dy);
      if (dist >= radius) continue;

      const norm = dist / radius;
      const weight = Math.pow(1 - norm * norm, falloffExp) * strength;
      const idx = (py * w + px) * 4;

      if (options.mode === 'smooth') {
        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let sumA = 0;
        let count = 0;
        for (let oy = -1; oy <= 1; oy += 1) {
          const sy = py + oy;
          if (sy < 0 || sy >= h) continue;
          for (let ox = -1; ox <= 1; ox += 1) {
            const sx = px + ox;
            if (sx < 0 || sx >= w) continue;
            const si = (sy * w + sx) * 4;
            sumR += src[si] ?? 0;
            sumG += src[si + 1] ?? 0;
            sumB += src[si + 2] ?? 0;
            sumA += src[si + 3] ?? 0;
            count += 1;
          }
        }
        const blend = weight * 0.45;
        const br = restoreData ? (restoreData[idx] ?? 0) : sumR / count;
        const bg = restoreData ? (restoreData[idx + 1] ?? 0) : sumG / count;
        const bb = restoreData ? (restoreData[idx + 2] ?? 0) : sumB / count;
        const ba = restoreData ? (restoreData[idx + 3] ?? 0) : sumA / count;
        const sr = sumR / count * 0.7 + br * 0.3;
        const sg = sumG / count * 0.7 + bg * 0.3;
        const sb = sumB / count * 0.7 + bb * 0.3;
        const sa = sumA / count * 0.7 + ba * 0.3;
        dst[idx] = (src[idx] ?? 0) * (1 - blend) + sr * blend;
        dst[idx + 1] = (src[idx + 1] ?? 0) * (1 - blend) + sg * blend;
        dst[idx + 2] = (src[idx + 2] ?? 0) * (1 - blend) + sb * blend;
        dst[idx + 3] = (src[idx + 3] ?? 0) * (1 - blend) + sa * blend;
        continue;
      }

      let sx = px;
      let sy = py;
      if (options.mode === 'push') {
        sx = px - moveDx * weight * 0.85;
        sy = py - moveDy * weight * 0.85;
      } else if (options.mode === 'bloat') {
        const scale = 1 - weight * 0.14;
        sx = localCx + dx * scale;
        sy = localCy + dy * scale;
      } else if (options.mode === 'pinch') {
        const scale = 1 + weight * 0.18;
        sx = localCx + dx * scale;
        sy = localCy + dy * scale;
      } else {
        const dir = options.mode === 'swirlCw' ? -1 : 1;
        const angle = dir * weight * 0.18;
        const ca = Math.cos(angle);
        const sa = Math.sin(angle);
        sx = localCx + dx * ca - dy * sa;
        sy = localCy + dx * sa + dy * ca;
      }

      sampleBilinear(src, w, h, sx, sy, rgba);
      dst[idx] = rgba[0];
      dst[idx + 1] = rgba[1];
      dst[idx + 2] = rgba[2];
      dst[idx + 3] = rgba[3];
    }
  }

  targetCtx.putImageData(dstImg, rect.x, rect.y);
  state.dirtyMinX = Math.min(state.dirtyMinX, rect.x);
  state.dirtyMinY = Math.min(state.dirtyMinY, rect.y);
  state.dirtyMaxX = Math.max(state.dirtyMaxX, rect.x + rect.width);
  state.dirtyMaxY = Math.max(state.dirtyMaxY, rect.y + rect.height);
}

export function isMorphStrokeActive(): boolean {
  return activeMorph !== null;
}

export function beginMorphStroke(options: MorphStrokeOptions, start: CanvasPoint): boolean {
  const { width, height } = getRasterDimensions();
  const targetCanvas = ensureRasterCanvas(options.layerId);
  const targetCtx = targetCanvas.getContext('2d');
  if (!targetCtx) return false;

  const base = ensureBaseCanvas(width, height);
  const baseCtx = base.getContext('2d');
  if (!baseCtx) return false;
  baseCtx.clearRect(0, 0, width, height);
  baseCtx.drawImage(targetCanvas, 0, 0);

  activeMorph = {
    options: { ...options },
    targetCtx,
    lastPoint: { ...start },
    dirtyMinX: Infinity,
    dirtyMinY: Infinity,
    dirtyMaxX: -Infinity,
    dirtyMaxY: -Infinity,
  };

  if (options.mode !== 'push') {
    applyMorphDab(activeMorph, start.x, start.y, 0, 0);
  }
  return true;
}

export function continueMorphStroke(point: CanvasPoint): void {
  const state = activeMorph;
  if (!state) return;
  const dx = point.x - state.lastPoint.x;
  const dy = point.y - state.lastPoint.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1.5) return;

  const spacing = Math.max(2, state.options.size * 0.14);
  const steps = Math.max(1, Math.ceil(dist / spacing));
  const stepDx = dx / steps;
  const stepDy = dy / steps;

  for (let i = 1; i <= steps; i += 1) {
    const px = state.lastPoint.x + stepDx * i;
    const py = state.lastPoint.y + stepDy * i;
    applyMorphDab(state, px, py, stepDx * 1.4, stepDy * 1.4);
  }
  state.lastPoint = { ...point };
}

export function endMorphStroke(): CompletedMorphPatch | null {
  const state = activeMorph;
  activeMorph = null;
  if (!state || !baseCanvas) return null;
  const rect = clampDirtyRect({
    x: state.dirtyMinX,
    y: state.dirtyMinY,
    width: state.dirtyMaxX - state.dirtyMinX,
    height: state.dirtyMaxY - state.dirtyMinY,
  });
  if (!rect) return null;
  const baseCtx = baseCanvas.getContext('2d');
  if (!baseCtx) return null;
  const before = baseCtx.getImageData(rect.x, rect.y, rect.width, rect.height);
  const after = state.targetCtx.getImageData(rect.x, rect.y, rect.width, rect.height);
  return { layerId: state.options.layerId, rect, before, after };
}

export function cancelActiveMorphStroke(): void {
  const state = activeMorph;
  activeMorph = null;
  if (!state || !baseCanvas) return;
  const rect = clampDirtyRect({
    x: state.dirtyMinX,
    y: state.dirtyMinY,
    width: state.dirtyMaxX - state.dirtyMinX,
    height: state.dirtyMaxY - state.dirtyMinY,
  });
  if (!rect) return;
  state.targetCtx.clearRect(rect.x, rect.y, rect.width, rect.height);
  state.targetCtx.drawImage(baseCanvas, rect.x, rect.y, rect.width, rect.height, rect.x, rect.y, rect.width, rect.height);
}

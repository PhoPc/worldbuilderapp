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
  width: number;
  height: number;
  workImageData: ImageData;
  workBuf: Uint8ClampedArray;
  baseBuf: Uint8ClampedArray;
  lastPoint: CanvasPoint;
  dirtyMinX: number;
  dirtyMinY: number;
  dirtyMaxX: number;
  dirtyMaxY: number;
  frameMinX: number;
  frameMinY: number;
  frameMaxX: number;
  frameMaxY: number;
}

let scratchBuf = new Uint8ClampedArray(0);
let activeMorph: ActiveMorphState | null = null;

function ensureScratchCapacity(bytes: number): Uint8ClampedArray {
  if (scratchBuf.length < bytes) {
    scratchBuf = new Uint8ClampedArray(bytes);
  }
  return scratchBuf;
}

function sliceRegionImageData(
  source: Uint8ClampedArray,
  canvasWidth: number,
  rect: DirtyRect,
): ImageData {
  const out = new Uint8ClampedArray(rect.width * rect.height * 4);
  const rowBytes = rect.width * 4;
  for (let row = 0; row < rect.height; row += 1) {
    const srcStart = ((rect.y + row) * canvasWidth + rect.x) * 4;
    out.set(source.subarray(srcStart, srcStart + rowBytes), row * rowBytes);
  }
  return new ImageData(out, rect.width, rect.height);
}

function applyMorphDab(
  state: ActiveMorphState,
  cx: number,
  cy: number,
  moveDx: number,
  moveDy: number,
): void {
  const { options, width, height, workBuf, baseBuf } = state;
  const radius = Math.max(4, options.size * 0.5);
  const radiusSq = radius * radius;
  const invRadiusSq = 1 / radiusSq;
  const pad = Math.ceil(radius) + 2;

  const rx = Math.max(0, Math.floor(cx - pad));
  const ry = Math.max(0, Math.floor(cy - pad));
  const rxEnd = Math.min(width, Math.ceil(cx + pad));
  const ryEnd = Math.min(height, Math.ceil(cy + pad));
  const rw = rxEnd - rx;
  const rh = ryEnd - ry;
  if (rw < 2 || rh < 2) return;

  const maxX = width - 1;
  const maxY = height - 1;
  const strength = Math.max(0.02, Math.min(1, options.strength / 100));
  const falloffExp = 2.6 - (Math.max(0, Math.min(100, options.hardness)) / 100) * 1.9;
  const scratch = ensureScratchCapacity(rw * rh * 4);
  const mode = options.mode;
  const rowStride = width * 4;
  const dstStride = rw * 4;

  // Snapshot local region from RAM workBuf into reusable scratch buffer (zero GC / zero getImageData)
  for (let py = 0; py < rh; py += 1) {
    const srcStart = (ry + py) * rowStride + rx * 4;
    scratch.set(workBuf.subarray(srcStart, srcStart + dstStride), py * dstStride);
  }

  for (let py = 0; py < rh; py += 1) {
    const wy = ry + py;
    const dy = wy - cy;
    const dySq = dy * dy;
    if (dySq >= radiusSq) continue;
    const rowOff = wy * rowStride;
    const sRowOff = py * dstStride;

    for (let px = 0; px < rw; px += 1) {
      const wx = rx + px;
      const dx = wx - cx;
      const distSq = dx * dx + dySq;
      if (distSq >= radiusSq) continue;

      const weight = Math.pow(1 - distSq * invRadiusSq, falloffExp) * strength;
      const wIdx = rowOff + wx * 4;
      const sIdx = sRowOff + px * 4;

      if (mode === 'smooth') {
        let sumR = 0; let sumG = 0; let sumB = 0; let sumA = 0; let count = 0;
        const y0 = wy > 0 ? -1 : 0; const y1 = wy < maxY ? 1 : 0;
        const x0 = wx > 0 ? -1 : 0; const x1 = wx < maxX ? 1 : 0;
        for (let oy = y0; oy <= y1; oy += 1) {
          const nRow = (wy + oy) * rowStride;
          for (let ox = x0; ox <= x1; ox += 1) {
            const ni = nRow + (wx + ox) * 4;
            sumR += workBuf[ni] ?? 0;
            sumG += workBuf[ni + 1] ?? 0;
            sumB += workBuf[ni + 2] ?? 0;
            sumA += workBuf[ni + 3] ?? 0;
            count += 1;
          }
        }
        const invC = 1 / count;
        const blend = weight * 0.45;
        const invB = 1 - blend;
        const sr = sumR * invC * 0.7 + (baseBuf[wIdx] ?? 0) * 0.3;
        const sg = sumG * invC * 0.7 + (baseBuf[wIdx + 1] ?? 0) * 0.3;
        const sb = sumB * invC * 0.7 + (baseBuf[wIdx + 2] ?? 0) * 0.3;
        const sa = sumA * invC * 0.7 + (baseBuf[wIdx + 3] ?? 0) * 0.3;
        scratch[sIdx] = (workBuf[wIdx] ?? 0) * invB + sr * blend;
        scratch[sIdx + 1] = (workBuf[wIdx + 1] ?? 0) * invB + sg * blend;
        scratch[sIdx + 2] = (workBuf[wIdx + 2] ?? 0) * invB + sb * blend;
        scratch[sIdx + 3] = (workBuf[wIdx + 3] ?? 0) * invB + sa * blend;
        continue;
      }

      let fx = wx; let fy = wy;
      if (mode === 'push') {
        fx = wx - moveDx * weight * 0.85;
        fy = wy - moveDy * weight * 0.85;
      } else if (mode === 'bloat') {
        const sc = 1 - weight * 0.14;
        fx = cx + dx * sc; fy = cy + dy * sc;
      } else if (mode === 'pinch') {
        const sc = 1 + weight * 0.18;
        fx = cx + dx * sc; fy = cy + dy * sc;
      } else {
        const angle = (mode === 'swirlCw' ? -1 : 1) * weight * 0.18;
        const ca = Math.cos(angle); const sa = Math.sin(angle);
        fx = cx + dx * ca - dy * sa; fy = cy + dx * sa + dy * ca;
      }

      if (fx < 0) fx = 0; else if (fx > maxX) fx = maxX;
      if (fy < 0) fy = 0; else if (fy > maxY) fy = maxY;
      const sx0 = fx | 0; const sy0 = fy | 0;
      const sx1 = sx0 < maxX ? sx0 + 1 : sx0;
      const sy1 = sy0 < maxY ? sy0 + 1 : sy0;
      const tx = fx - sx0; const ty = fy - sy0;
      const itx = 1 - tx; const ity = 1 - ty;
      const i00 = sy0 * rowStride + sx0 * 4;
      const i10 = sy0 * rowStride + sx1 * 4;
      const i01 = sy1 * rowStride + sx0 * 4;
      const i11 = sy1 * rowStride + sx1 * 4;
      const w00 = itx * ity; const w10 = tx * ity; const w01 = itx * ty; const w11 = tx * ty;

      scratch[sIdx] = (workBuf[i00] ?? 0) * w00 + (workBuf[i10] ?? 0) * w10 + (workBuf[i01] ?? 0) * w01 + (workBuf[i11] ?? 0) * w11;
      scratch[sIdx + 1] = (workBuf[i00 + 1] ?? 0) * w00 + (workBuf[i10 + 1] ?? 0) * w10 + (workBuf[i01 + 1] ?? 0) * w01 + (workBuf[i11 + 1] ?? 0) * w11;
      scratch[sIdx + 2] = (workBuf[i00 + 2] ?? 0) * w00 + (workBuf[i10 + 2] ?? 0) * w10 + (workBuf[i01 + 2] ?? 0) * w01 + (workBuf[i11 + 2] ?? 0) * w11;
      scratch[sIdx + 3] = (workBuf[i00 + 3] ?? 0) * w00 + (workBuf[i10 + 3] ?? 0) * w10 + (workBuf[i01 + 3] ?? 0) * w01 + (workBuf[i11 + 3] ?? 0) * w11;
    }
  }

  for (let py = 0; py < rh; py += 1) {
    const dstStart = (ry + py) * rowStride + rx * 4;
    const sStart = py * dstStride;
    workBuf.set(scratch.subarray(sStart, sStart + dstStride), dstStart);
  }

  if (rx < state.dirtyMinX) state.dirtyMinX = rx;
  if (ry < state.dirtyMinY) state.dirtyMinY = ry;
  if (rxEnd > state.dirtyMaxX) state.dirtyMaxX = rxEnd;
  if (ryEnd > state.dirtyMaxY) state.dirtyMaxY = ryEnd;
  if (rx < state.frameMinX) state.frameMinX = rx;
  if (ry < state.frameMinY) state.frameMinY = ry;
  if (rxEnd > state.frameMaxX) state.frameMaxX = rxEnd;
  if (ryEnd > state.frameMaxY) state.frameMaxY = ryEnd;
}

export function isMorphStrokeActive(): boolean {
  return activeMorph !== null;
}

export function beginMorphStroke(options: MorphStrokeOptions, start: CanvasPoint): boolean {
  const { width, height } = getRasterDimensions();
  const targetCanvas = ensureRasterCanvas(options.layerId);
  const targetCtx = targetCanvas.getContext('2d', { willReadFrequently: true });
  if (!targetCtx) return false;

  const workImageData = targetCtx.getImageData(0, 0, width, height);
  const workBuf = workImageData.data;
  const baseBuf = new Uint8ClampedArray(workBuf);

  activeMorph = {
    options: { ...options }, targetCtx, width, height, workImageData, workBuf, baseBuf,
    lastPoint: { ...start },
    dirtyMinX: Infinity, dirtyMinY: Infinity, dirtyMaxX: -Infinity, dirtyMaxY: -Infinity,
    frameMinX: Infinity, frameMinY: Infinity, frameMaxX: -Infinity, frameMaxY: -Infinity,
  };

  if (options.mode !== 'push') {
    applyMorphDab(activeMorph, start.x, start.y, 0, 0);
    flushMorphFrame();
  }
  return true;
}

export function continueMorphStroke(point: CanvasPoint): void {
  const state = activeMorph;
  if (!state) return;
  const dx = point.x - state.lastPoint.x;
  const dy = point.y - state.lastPoint.y;
  const distSq = dx * dx + dy * dy;
  if (distSq < 2.25) return;

  const dist = Math.sqrt(distSq);
  const spacing = Math.max(2, state.options.size * 0.14);
  const steps = Math.max(1, Math.min(24, Math.ceil(dist / spacing)));
  const stepDx = dx / steps;
  const stepDy = dy / steps;

  for (let i = 1; i <= steps; i += 1) {
    applyMorphDab(state, state.lastPoint.x + stepDx * i, state.lastPoint.y + stepDy * i, stepDx * 1.4, stepDy * 1.4);
  }
  state.lastPoint = { ...point };
}

export function flushMorphFrame(): boolean {
  const state = activeMorph;
  if (!state || state.frameMinX >= state.frameMaxX || state.frameMinY >= state.frameMaxY) return false;
  const fx = state.frameMinX; const fy = state.frameMinY;
  const fw = state.frameMaxX - fx; const fh = state.frameMaxY - fy;
  state.targetCtx.putImageData(state.workImageData, 0, 0, fx, fy, fw, fh);
  state.frameMinX = Infinity; state.frameMinY = Infinity;
  state.frameMaxX = -Infinity; state.frameMaxY = -Infinity;
  return true;
}

export function endMorphStroke(): CompletedMorphPatch | null {
  const state = activeMorph;
  if (!state) return null;
  flushMorphFrame();
  activeMorph = null;
  if (state.dirtyMinX >= state.dirtyMaxX || state.dirtyMinY >= state.dirtyMaxY) return null;
  const rect = clampDirtyRect({
    x: state.dirtyMinX, y: state.dirtyMinY,
    width: state.dirtyMaxX - state.dirtyMinX, height: state.dirtyMaxY - state.dirtyMinY,
  });
  if (!rect) return null;
  const before = sliceRegionImageData(state.baseBuf, state.width, rect);
  const after = sliceRegionImageData(state.workBuf, state.width, rect);
  return { layerId: state.options.layerId, rect, before, after };
}

export function cancelActiveMorphStroke(): void {
  const state = activeMorph;
  activeMorph = null;
  if (!state || state.dirtyMinX >= state.dirtyMaxX || state.dirtyMinY >= state.dirtyMaxY) return;
  const rect = clampDirtyRect({
    x: state.dirtyMinX, y: state.dirtyMinY,
    width: state.dirtyMaxX - state.dirtyMinX, height: state.dirtyMaxY - state.dirtyMinY,
  });
  if (!rect) return;
  const rowBytes = rect.width * 4;
  for (let row = 0; row < rect.height; row += 1) {
    const start = ((rect.y + row) * state.width + rect.x) * 4;
    state.workBuf.set(state.baseBuf.subarray(start, start + rowBytes), start);
  }
  state.targetCtx.putImageData(state.workImageData, 0, 0, rect.x, rect.y, rect.width, rect.height);
}

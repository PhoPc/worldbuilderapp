import type { CanvasPoint, DirtyRect } from '../types';
import { getSymmetricPoints, type SymmetryMode } from '../cartography/symmetryMath';
import { stampDab, type DabOptions } from './brushDab';
import { getTintedBrushCanvas } from './customBrushRegistry';
import { clampDirtyRect, ensureRasterCanvas, getRasterDimensions } from './rasterRegistry';
import { getTextureCanvas } from './textureRegistry';

export interface StrokeOptions extends DabOptions {
  layerId: string;
  opacity: number; // 0..100
  textureId: string;
  symmetryMode?: SymmetryMode;
}

export interface CompletedStrokePatch {
  layerId: string;
  rect: DirtyRect;
  before: ImageData;
  after: ImageData;
}

interface ActiveStrokeState {
  options: StrokeOptions;
  width: number;
  height: number;
  targetCtx: CanvasRenderingContext2D;
  lastPoint: CanvasPoint;
  pattern: CanvasPattern | null;
  customBrushCanvas: HTMLCanvasElement | null;
  dirtyMinX: number;
  dirtyMinY: number;
  dirtyMaxX: number;
  dirtyMaxY: number;
}

let baseCanvas: HTMLCanvasElement | null = null;
let strokeCanvas: HTMLCanvasElement | null = null;
let activeStroke: ActiveStrokeState | null = null;

function ensureScratchCanvases(width: number, height: number): {
  base: HTMLCanvasElement;
  stroke: HTMLCanvasElement;
} {
  if (!baseCanvas) baseCanvas = document.createElement('canvas');
  if (!strokeCanvas) strokeCanvas = document.createElement('canvas');
  if (baseCanvas.width !== width || baseCanvas.height !== height) {
    baseCanvas.width = width;
    baseCanvas.height = height;
  }
  if (strokeCanvas.width !== width || strokeCanvas.height !== height) {
    strokeCanvas.width = width;
    strokeCanvas.height = height;
  }
  return { base: baseCanvas, stroke: strokeCanvas };
}

function compositeDirtyRect(state: ActiveStrokeState, rect: DirtyRect): void {
  const clamped = clampDirtyRect(rect);
  if (!clamped || !baseCanvas || !strokeCanvas) return;

  const { targetCtx, options } = state;
  targetCtx.save();
  targetCtx.clearRect(clamped.x, clamped.y, clamped.width, clamped.height);
  targetCtx.drawImage(
    baseCanvas,
    clamped.x,
    clamped.y,
    clamped.width,
    clamped.height,
    clamped.x,
    clamped.y,
    clamped.width,
    clamped.height,
  );
  if (options.mode === 'eraser') {
    targetCtx.globalCompositeOperation = 'destination-out';
  }
  targetCtx.globalAlpha = Math.min(1, Math.max(0, options.opacity / 100));
  targetCtx.drawImage(
    strokeCanvas,
    clamped.x,
    clamped.y,
    clamped.width,
    clamped.height,
    clamped.x,
    clamped.y,
    clamped.width,
    clamped.height,
  );
  targetCtx.restore();
}

function expandDirtyBounds(state: ActiveStrokeState, rect: DirtyRect): void {
  state.dirtyMinX = Math.min(state.dirtyMinX, rect.x);
  state.dirtyMinY = Math.min(state.dirtyMinY, rect.y);
  state.dirtyMaxX = Math.max(state.dirtyMaxX, rect.x + rect.width);
  state.dirtyMaxY = Math.max(state.dirtyMaxY, rect.y + rect.height);
}

export function isStrokeActive(): boolean {
  return activeStroke !== null;
}

export function beginStroke(options: StrokeOptions, start: CanvasPoint): boolean {
  const { width, height } = getRasterDimensions();
  const targetCanvas = ensureRasterCanvas(options.layerId);
  const targetCtx = targetCanvas.getContext('2d');
  if (!targetCtx) return false;

  const { base, stroke } = ensureScratchCanvases(width, height);
  const baseCtx = base.getContext('2d');
  const strokeCtx = stroke.getContext('2d');
  if (!baseCtx || !strokeCtx) return false;

  baseCtx.clearRect(0, 0, width, height);
  baseCtx.drawImage(targetCanvas, 0, 0);
  strokeCtx.clearRect(0, 0, width, height);

  let pattern: CanvasPattern | null = null;
  if (options.mode === 'brush' && options.brushTip === 'textured') {
    const textureCanvas = getTextureCanvas(options.textureId);
    if (textureCanvas) {
      pattern = strokeCtx.createPattern(textureCanvas, 'repeat');
    }
  }

  let customBrushCanvas: HTMLCanvasElement | null = null;
  if (options.mode === 'brush' && options.brushTip === 'custom') {
    customBrushCanvas = getTintedBrushCanvas(options.customBrushId, options.colorHex);
  }

  const state: ActiveStrokeState = {
    options: { ...options, size: Math.max(1, options.size) },
    width,
    height,
    targetCtx,
    lastPoint: { ...start },
    pattern,
    customBrushCanvas,
    dirtyMinX: Infinity,
    dirtyMinY: Infinity,
    dirtyMaxX: -Infinity,
    dirtyMaxY: -Infinity,
  };
  activeStroke = state;

  const pad = Math.ceil(state.options.size / 2) + 2;
  const symPoints = getSymmetricPoints(start, width, height, state.options.symmetryMode ?? 'off');
  for (const pt of symPoints) {
    stampDab(strokeCtx, state.options, pt.x, pt.y, pattern, customBrushCanvas);
    const rect: DirtyRect = { x: pt.x - pad, y: pt.y - pad, width: pad * 2, height: pad * 2 };
    expandDirtyBounds(state, rect);
    compositeDirtyRect(state, rect);
  }
  return true;
}

export function continueStroke(point: CanvasPoint): void {
  const state = activeStroke;
  if (!state || !strokeCanvas) return;
  const strokeCtx = strokeCanvas.getContext('2d');
  if (!strokeCtx) return;

  const dx = point.x - state.lastPoint.x;
  const dy = point.y - state.lastPoint.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 0.5) return;

  const symMode = state.options.symmetryMode ?? 'off';
  const prevSym = getSymmetricPoints(state.lastPoint, state.width, state.height, symMode);
  const nextSym = getSymmetricPoints(point, state.width, state.height, symMode);
  const spacing = Math.max(1, state.options.size * 0.18);
  const steps = Math.max(1, Math.ceil(distance / spacing));
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const basePts = getSymmetricPoints(
      { x: state.lastPoint.x + dx * t, y: state.lastPoint.y + dy * t },
      state.width,
      state.height,
      symMode,
    );
    for (const pt of basePts) {
      stampDab(strokeCtx, state.options, pt.x, pt.y, state.pattern, state.customBrushCanvas);
    }
  }

  const pad = Math.ceil(state.options.size / 2) + 2;
  for (let k = 0; k < nextSym.length; k += 1) {
    const a = prevSym[k] ?? nextSym[k]!;
    const b = nextSym[k]!;
    const minX = Math.min(a.x, b.x) - pad;
    const minY = Math.min(a.y, b.y) - pad;
    const maxX = Math.max(a.x, b.x) + pad;
    const maxY = Math.max(a.y, b.y) + pad;
    const rect: DirtyRect = { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
    expandDirtyBounds(state, rect);
    compositeDirtyRect(state, rect);
  }
  state.lastPoint = { ...point };
}

export function endStroke(): CompletedStrokePatch | null {
  const state = activeStroke;
  activeStroke = null;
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

export function cancelActiveStroke(): void {
  const state = activeStroke;
  activeStroke = null;
  if (!state || !baseCanvas) return;
  const rect = clampDirtyRect({
    x: state.dirtyMinX,
    y: state.dirtyMinY,
    width: state.dirtyMaxX - state.dirtyMinX,
    height: state.dirtyMaxY - state.dirtyMinY,
  });
  if (!rect) return;
  state.targetCtx.clearRect(rect.x, rect.y, rect.width, rect.height);
  state.targetCtx.drawImage(
    baseCanvas,
    rect.x,
    rect.y,
    rect.width,
    rect.height,
    rect.x,
    rect.y,
    rect.width,
    rect.height,
  );
}

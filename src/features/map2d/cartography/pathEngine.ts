import type { CompletedStrokePatch } from '../canvas/brushEngine';
import { captureRegion, clampDirtyRect, ensureRasterCanvas } from '../canvas/rasterRegistry';
import type { CanvasPoint, DirtyRect } from '../types';
import { sampleCartographyPath } from './pathSampling';

export { sampleCartographyPath };

export type CartoPathPreset = 'road' | 'river' | 'dashed' | 'solid';

export interface CartoPathSettings {
  preset: CartoPathPreset;
  width: number;
  primaryColor: string;
  borderColor: string;
  borderWidth: number;
  smooth: boolean;
  taper: boolean;
  closed: boolean;
  showArrow: boolean;
}

export const PATH_PRESET_DEFAULTS: Record<CartoPathPreset, CartoPathSettings> = {
  road: {
    preset: 'road',
    width: 14,
    primaryColor: '#e5d4b3',
    borderColor: '#4a3b2c',
    borderWidth: 3,
    smooth: true,
    taper: false,
    closed: false,
    showArrow: false,
  },
  river: {
    preset: 'river',
    width: 18,
    primaryColor: '#3b82f6',
    borderColor: '#1e3a8a',
    borderWidth: 2,
    smooth: true,
    taper: true,
    closed: false,
    showArrow: false,
  },
  dashed: {
    preset: 'dashed',
    width: 5,
    primaryColor: '#d97706',
    borderColor: '#1f2937',
    borderWidth: 0,
    smooth: true,
    taper: false,
    closed: false,
    showArrow: true,
  },
  solid: {
    preset: 'solid',
    width: 4,
    primaryColor: '#1f2937',
    borderColor: '#ffffff',
    borderWidth: 0,
    smooth: true,
    taper: false,
    closed: false,
    showArrow: false,
  },
};

function buildPolylinePath(ctx: CanvasRenderingContext2D, sampled: readonly CanvasPoint[], closed: boolean): void {
  if (sampled.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(sampled[0]!.x, sampled[0]!.y);
  for (let i = 1; i < sampled.length; i += 1) {
    ctx.lineTo(sampled[i]!.x, sampled[i]!.y);
  }
  if (closed) ctx.closePath();
}

function buildTaperedRibbon(
  ctx: CanvasRenderingContext2D,
  sampled: readonly CanvasPoint[],
  maxWidth: number,
  extraExpand: number,
): void {
  const n = sampled.length;
  if (n < 2) return;
  const cumLen = new Float32Array(n);
  for (let i = 1; i < n; i += 1) {
    cumLen[i] = (cumLen[i - 1] ?? 0) + Math.hypot(sampled[i]!.x - sampled[i - 1]!.x, sampled[i]!.y - sampled[i - 1]!.y);
  }
  const totalLen = Math.max(1, cumLen[n - 1] ?? 1);
  const left: CanvasPoint[] = [];
  const right: CanvasPoint[] = [];

  for (let i = 0; i < n; i += 1) {
    const prev = sampled[Math.max(0, i - 1)]!;
    const next = sampled[Math.min(n - 1, i + 1)]!;
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    const nx = -ty / len;
    const ny = tx / len;
    const frac = (cumLen[i] ?? 0) / totalLen;
    const hw = Math.max(1.5, maxWidth * 0.5 * (0.22 + 0.78 * frac)) + extraExpand;
    const pt = sampled[i]!;
    left.push({ x: pt.x + nx * hw, y: pt.y + ny * hw });
    right.push({ x: pt.x - nx * hw, y: pt.y - ny * hw });
  }

  ctx.beginPath();
  ctx.moveTo(left[0]!.x, left[0]!.y);
  for (let i = 1; i < left.length; i += 1) ctx.lineTo(left[i]!.x, left[i]!.y);
  for (let i = right.length - 1; i >= 0; i -= 1) ctx.lineTo(right[i]!.x, right[i]!.y);
  ctx.closePath();
}

function drawArrowhead(ctx: CanvasRenderingContext2D, sampled: readonly CanvasPoint[], width: number, color: string): void {
  if (sampled.length < 2) return;
  const end = sampled[sampled.length - 1]!;
  const prev = sampled[Math.max(0, sampled.length - 3)]!;
  const angle = Math.atan2(end.y - prev.y, end.x - prev.x);
  const headLen = Math.max(12, width * 3.0);
  const spread = Math.PI / 6;
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(end.x + Math.cos(angle) * (width * 0.6), end.y + Math.sin(angle) * (width * 0.6));
  ctx.lineTo(end.x - Math.cos(angle - spread) * headLen, end.y - Math.sin(angle - spread) * headLen);
  ctx.lineTo(end.x - Math.cos(angle + spread) * headLen, end.y - Math.sin(angle + spread) * headLen);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawCartographyPath(
  ctx: CanvasRenderingContext2D,
  points: readonly CanvasPoint[],
  settings: CartoPathSettings,
): void {
  if (points.length < 2) return;
  const isClosed = settings.closed && points.length >= 3;
  const sampled = sampleCartographyPath(points, settings.smooth, isClosed);
  const width = Math.max(1, settings.width);
  const borderW = Math.max(0, settings.borderWidth);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (settings.preset === 'river' && settings.taper && !isClosed) {
    if (borderW > 0) {
      buildTaperedRibbon(ctx, sampled, width, borderW);
      ctx.fillStyle = settings.borderColor;
      ctx.fill();
    }
    buildTaperedRibbon(ctx, sampled, width, 0);
    ctx.fillStyle = settings.primaryColor;
    ctx.fill();
    ctx.restore();
    return;
  }

  if (settings.preset === 'dashed') {
    buildPolylinePath(ctx, sampled, isClosed);
    ctx.setLineDash([Math.max(8, width * 2.4), Math.max(6, width * 1.6)]);
    ctx.strokeStyle = settings.primaryColor;
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.setLineDash([]);
    if (settings.showArrow && !isClosed) drawArrowhead(ctx, sampled, width, settings.primaryColor);
    ctx.restore();
    return;
  }

  if (borderW > 0) {
    buildPolylinePath(ctx, sampled, isClosed);
    ctx.strokeStyle = settings.borderColor;
    ctx.lineWidth = width + borderW * 2;
    ctx.stroke();
  }
  buildPolylinePath(ctx, sampled, isClosed);
  ctx.strokeStyle = settings.primaryColor;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.restore();
}

export function computePathDirtyRect(
  points: readonly CanvasPoint[],
  settings: CartoPathSettings,
  canvasW: number,
  canvasH: number,
): DirtyRect | null {
  if (points.length < 2) return null;
  const sampled = sampleCartographyPath(points, settings.smooth, settings.closed && points.length >= 3);
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
  for (const pt of sampled) {
    if (pt.x < minX) minX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y > maxY) maxY = pt.y;
  }
  const pad = Math.ceil(settings.width * 1.8 + settings.borderWidth * 2 + 24);
  const clamped = { x: minX - pad, y: minY - pad, width: maxX - minX + pad * 2, height: maxY - minY + pad * 2 };
  const rx = Math.max(0, Math.floor(clamped.x));
  const ry = Math.max(0, Math.floor(clamped.y));
  const rw = Math.min(canvasW, Math.ceil(clamped.x + clamped.width)) - rx;
  const rh = Math.min(canvasH, Math.ceil(clamped.y + clamped.height)) - ry;
  return rw > 0 && rh > 0 ? { x: rx, y: ry, width: rw, height: rh } : null;
}

export function commitPathToRasterLayer(
  layerId: string,
  points: readonly CanvasPoint[],
  settings: CartoPathSettings,
): CompletedStrokePatch | null {
  const canvas = ensureRasterCanvas(layerId);
  const rect = clampDirtyRect(computePathDirtyRect(points, settings, canvas.width, canvas.height) ?? { x: 0, y: 0, width: 0, height: 0 });
  if (!rect) return null;
  const before = captureRegion(layerId, rect);
  const ctx = canvas.getContext('2d');
  if (!before || !ctx) return null;
  drawCartographyPath(ctx, points, settings);
  const after = captureRegion(layerId, rect);
  return after ? { layerId, rect, before, after } : null;
}

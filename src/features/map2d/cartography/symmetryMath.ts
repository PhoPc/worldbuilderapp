import type { CanvasPoint } from '../types';

export type SymmetryMode = 'off' | 'vertical' | 'horizontal' | 'quad' | 'radial6' | 'radial8';

export interface SymmetryGuideSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export const SYMMETRY_MODES: ReadonlyArray<SymmetryMode> = [
  'off',
  'vertical',
  'horizontal',
  'quad',
  'radial6',
  'radial8',
];

export function getSymmetricPoints(
  pt: CanvasPoint,
  width: number,
  height: number,
  mode: SymmetryMode,
): CanvasPoint[] {
  if (mode === 'off') return [pt];
  if (mode === 'vertical') return [pt, { x: width - pt.x, y: pt.y }];
  if (mode === 'horizontal') return [pt, { x: pt.x, y: height - pt.y }];
  if (mode === 'quad') {
    return [
      pt,
      { x: width - pt.x, y: pt.y },
      { x: pt.x, y: height - pt.y },
      { x: width - pt.x, y: height - pt.y },
    ];
  }

  const n = mode === 'radial6' ? 6 : 8;
  const cx = width * 0.5;
  const cy = height * 0.5;
  const dx = pt.x - cx;
  const dy = pt.y - cy;
  const out: CanvasPoint[] = [pt];
  for (let k = 1; k < n; k += 1) {
    const angle = (k * Math.PI * 2) / n;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    out.push({ x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos });
  }
  return out;
}

function clipLineThroughCenter(
  width: number,
  height: number,
  angleRad: number,
): SymmetryGuideSegment {
  const cx = width * 0.5;
  const cy = height * 0.5;
  const dx = Math.cos(angleRad);
  const dy = Math.sin(angleRad);
  let tMin = -Infinity;
  let tMax = Infinity;

  if (Math.abs(dx) > 1e-6) {
    const tx0 = -cx / dx;
    const tx1 = (width - cx) / dx;
    tMin = Math.max(tMin, Math.min(tx0, tx1));
    tMax = Math.min(tMax, Math.max(tx0, tx1));
  }
  if (Math.abs(dy) > 1e-6) {
    const ty0 = -cy / dy;
    const ty1 = (height - cy) / dy;
    tMin = Math.max(tMin, Math.min(ty0, ty1));
    tMax = Math.min(tMax, Math.max(ty0, ty1));
  }
  if (!Number.isFinite(tMin) || !Number.isFinite(tMax)) {
    return { x1: cx, y1: 0, x2: cx, y2: height };
  }
  return {
    x1: cx + dx * tMin,
    y1: cy + dy * tMin,
    x2: cx + dx * tMax,
    y2: cy + dy * tMax,
  };
}

export function getSymmetryGuideLines(
  width: number,
  height: number,
  mode: SymmetryMode,
): SymmetryGuideSegment[] {
  if (mode === 'off') return [];
  const cx = width * 0.5;
  const cy = height * 0.5;
  if (mode === 'vertical') return [{ x1: cx, y1: 0, x2: cx, y2: height }];
  if (mode === 'horizontal') return [{ x1: 0, y1: cy, x2: width, y2: cy }];
  if (mode === 'quad') {
    return [
      { x1: cx, y1: 0, x2: cx, y2: height },
      { x1: 0, y1: cy, x2: width, y2: cy },
    ];
  }
  const n = mode === 'radial6' ? 6 : 8;
  const lines: SymmetryGuideSegment[] = [];
  for (let i = 0; i < n / 2; i += 1) {
    lines.push(clipLineThroughCenter(width, height, Math.PI / 2 + (i * Math.PI) / (n / 2)));
  }
  return lines;
}

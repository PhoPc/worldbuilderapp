import type { CanvasPoint } from '../types';

function tj(ti: number, p0: CanvasPoint, p1: CanvasPoint): number {
  return ti + Math.pow(Math.max(0.01, Math.hypot(p1.x - p0.x, p1.y - p0.y)), 0.5);
}

function catmullRomPoint(
  p0: CanvasPoint,
  p1: CanvasPoint,
  p2: CanvasPoint,
  p3: CanvasPoint,
  t: number,
  t0: number,
  t1: number,
  t2: number,
  t3: number,
): CanvasPoint {
  const lerpPt = (a: CanvasPoint, b: CanvasPoint, ta: number, tb: number): CanvasPoint => {
    const denom = tb - ta || 1e-4;
    const w0 = (tb - t) / denom;
    const w1 = (t - ta) / denom;
    return { x: a.x * w0 + b.x * w1, y: a.y * w0 + b.y * w1 };
  };
  const a1 = lerpPt(p0, p1, t0, t1);
  const a2 = lerpPt(p1, p2, t1, t2);
  const a3 = lerpPt(p2, p3, t2, t3);
  const b1 = lerpPt(a1, a2, t0, t2);
  const b2 = lerpPt(a2, a3, t1, t3);
  return lerpPt(b1, b2, t1, t2);
}

export function sampleCartographyPath(
  points: readonly CanvasPoint[],
  smooth: boolean,
  closed: boolean,
): CanvasPoint[] {
  const n = points.length;
  if (n < 2) return [...points];
  const isClosed = closed && n >= 3;

  if (!smooth) {
    const out: CanvasPoint[] = [];
    const spanCount = isClosed ? n : n - 1;
    for (let i = 0; i < spanCount; i += 1) {
      const a = points[i]!;
      const b = points[(i + 1) % n]!;
      const steps = Math.max(1, Math.min(24, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 10)));
      for (let s = 0; s < steps; s += 1) {
        const t = s / steps;
        out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      }
    }
    const endPt = isClosed ? points[0]! : points[n - 1]!;
    out.push({ x: endPt.x, y: endPt.y });
    return out;
  }

  const out: CanvasPoint[] = [];
  const spanCount = isClosed ? n : n - 1;
  const getPt = (idx: number): CanvasPoint => {
    if (isClosed) return points[((idx % n) + n) % n]!;
    if (idx < 0) return { x: 2 * points[0]!.x - points[1]!.x, y: 2 * points[0]!.y - points[1]!.y };
    if (idx >= n) {
      return {
        x: 2 * points[n - 1]!.x - points[n - 2]!.x,
        y: 2 * points[n - 1]!.y - points[n - 2]!.y,
      };
    }
    return points[idx]!;
  };

  for (let i = 0; i < spanCount; i += 1) {
    const p0 = getPt(i - 1);
    const p1 = getPt(i);
    const p2 = getPt(i + 1);
    const p3 = getPt(i + 2);
    const steps = Math.max(6, Math.min(36, Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y) / 6)));
    const t0 = 0;
    const t1 = tj(t0, p0, p1);
    const t2 = tj(t1, p1, p2);
    const t3 = tj(t2, p2, p3);
    for (let s = 0; s < steps; s += 1) {
      out.push(catmullRomPoint(p0, p1, p2, p3, t1 + ((t2 - t1) * s) / steps, t0, t1, t2, t3));
    }
  }
  const endPt = isClosed ? points[0]! : points[n - 1]!;
  out.push({ x: endPt.x, y: endPt.y });
  return out;
}

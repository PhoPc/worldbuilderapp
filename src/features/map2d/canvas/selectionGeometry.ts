import type {
  CanvasPoint,
  DirtyRect,
  Map2dAreaSelection,
  Map2dObjectNode,
} from '../types';

export function rectFromPoints(a: CanvasPoint, b: CanvasPoint): DirtyRect {
  const minX = Math.min(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  return {
    x: minX,
    y: minY,
    width: Math.abs(b.x - a.x),
    height: Math.abs(b.y - a.y),
  };
}

export function clampRectToBounds(
  rect: DirtyRect,
  maxWidth: number,
  maxHeight: number,
): DirtyRect | null {
  const minX = Math.max(0, Math.floor(rect.x));
  const minY = Math.max(0, Math.floor(rect.y));
  const maxX = Math.min(maxWidth, Math.ceil(rect.x + rect.width));
  const maxY = Math.min(maxHeight, Math.ceil(rect.y + rect.height));
  const width = maxX - minX;
  const height = maxY - minY;
  if (width <= 0 || height <= 0) return null;
  return { x: minX, y: minY, width, height };
}

export function polygonBounds(points: readonly CanvasPoint[]): DirtyRect | null {
  if (points.length < 3) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const pt of points) {
    if (pt.x < minX) minX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y > maxY) maxY = pt.y;
  }
  const width = maxX - minX;
  const height = maxY - minY;
  if (width <= 0 || height <= 0) return null;
  return { x: minX, y: minY, width, height };
}

export function pointInPolygon(pt: CanvasPoint, polygon: readonly CanvasPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const pi = polygon[i];
    const pj = polygon[j];
    if (!pi || !pj) continue;
    const intersects =
      pi.y > pt.y !== pj.y > pt.y &&
      pt.x < ((pj.x - pi.x) * (pt.y - pi.y)) / (pj.y - pi.y || Number.EPSILON) + pi.x;
    if (intersects) inside = !inside;
  }
  return inside;
}

export function pointInAreaSelection(
  pt: CanvasPoint,
  selection: Map2dAreaSelection,
): boolean {
  if (selection.kind === 'rect') {
    return (
      pt.x >= selection.x &&
      pt.y >= selection.y &&
      pt.x <= selection.x + selection.width &&
      pt.y <= selection.y + selection.height
    );
  }
  return pointInPolygon(pt, selection.points);
}

export function rectsIntersect(a: DirtyRect, b: DirtyRect): boolean {
  return (
    a.x <= b.x + b.width &&
    a.x + a.width >= b.x &&
    a.y <= b.y + b.height &&
    a.y + a.height >= b.y
  );
}

function getRotatedBoxBounds(
  x: number,
  y: number,
  width: number,
  height: number,
  rotationDeg: number,
): DirtyRect {
  const rad = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const corners: CanvasPoint[] = [
    { x, y },
    { x: x + width * cos, y: y + width * sin },
    { x: x - height * sin, y: y + height * cos },
    { x: x + width * cos - height * sin, y: y + width * sin + height * cos },
  ];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const pt of corners) {
    if (pt.x < minX) minX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y > maxY) maxY = pt.y;
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

export function getNodeApproximateBounds(node: Map2dObjectNode): DirtyRect {
  if (node.type === 'stamp') {
    return getRotatedBoxBounds(
      node.x,
      node.y,
      node.width * node.scaleX,
      node.height * node.scaleY,
      node.rotation,
    );
  }
  const lines = node.text.split('\n');
  const maxChars = Math.max(1, ...lines.map((line) => line.length));
  const estWidth = maxChars * node.fontSize * 0.6 * node.scaleX;
  const estHeight = lines.length * node.fontSize * 1.2 * node.scaleY;
  return getRotatedBoxBounds(node.x, node.y, estWidth, estHeight, node.rotation);
}

export function nodeIntersectsPolygon(
  nodeBounds: DirtyRect,
  polygon: readonly CanvasPoint[],
): boolean {
  const samples: CanvasPoint[] = [
    { x: nodeBounds.x + nodeBounds.width / 2, y: nodeBounds.y + nodeBounds.height / 2 },
    { x: nodeBounds.x, y: nodeBounds.y },
    { x: nodeBounds.x + nodeBounds.width, y: nodeBounds.y },
    { x: nodeBounds.x, y: nodeBounds.y + nodeBounds.height },
    { x: nodeBounds.x + nodeBounds.width, y: nodeBounds.y + nodeBounds.height },
  ];
  if (samples.some((pt) => pointInPolygon(pt, polygon))) {
    return true;
  }
  return polygon.some(
    (pt) =>
      pt.x >= nodeBounds.x &&
      pt.x <= nodeBounds.x + nodeBounds.width &&
      pt.y >= nodeBounds.y &&
      pt.y <= nodeBounds.y + nodeBounds.height,
  );
}

import type { CanvasPoint, DirtyRect, FillMode, Map2dAreaSelection } from '../types';
import type { CompletedStrokePatch } from './brushEngine';
import { clampDirtyRect, ensureRasterCanvas, getRasterDimensions } from './rasterRegistry';
import { pointInAreaSelection, polygonBounds } from './selectionGeometry';
import { getTextureCanvas } from './textureRegistry';

export interface LassoFillOptions {
  layerId: string;
  points: readonly CanvasPoint[];
  mode: FillMode;
  colorHex: string;
  textureId: string;
  opacity: number; // 0..100
}

export interface BucketFillOptions {
  layerId: string;
  seedPoint: CanvasPoint;
  tolerance: number; // 0..100
  mode: FillMode;
  colorHex: string;
  textureId: string;
  opacity: number; // 0..100
  areaSelection: Map2dAreaSelection | null;
}

function clampAlpha(opacity: number): number {
  return Math.min(1, Math.max(0, opacity / 100));
}

function buildSelectionMask(
  width: number,
  height: number,
  selection: Map2dAreaSelection,
): Uint8Array | null {
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = width;
  maskCanvas.height = height;
  const ctx = maskCanvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  if (selection.kind === 'rect') {
    ctx.fillRect(selection.x, selection.y, selection.width, selection.height);
  } else {
    const first = selection.points[0];
    if (!first) return null;
    ctx.beginPath();
    ctx.moveTo(first.x, first.y);
    for (let i = 1; i < selection.points.length; i += 1) {
      const pt = selection.points[i];
      if (pt) ctx.lineTo(pt.x, pt.y);
    }
    ctx.closePath();
    ctx.fill();
  }

  const data = ctx.getImageData(0, 0, width, height).data;
  const mask = new Uint8Array(width * height);
  for (let i = 0; i < mask.length; i += 1) {
    mask[i] = (data[i * 4 + 3] ?? 0) > 127 ? 1 : 0;
  }
  return mask;
}

function fillContextWithPaint(
  ctx: CanvasRenderingContext2D,
  rect: DirtyRect,
  mode: FillMode,
  colorHex: string,
  textureId: string,
): void {
  if (mode === 'textured') {
    const tex = getTextureCanvas(textureId);
    if (tex) {
      const pattern = ctx.createPattern(tex, 'repeat');
      if (pattern) {
        ctx.save();
        ctx.translate(-rect.x, -rect.y);
        ctx.fillStyle = pattern;
        ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
        ctx.restore();
        return;
      }
    }
  }
  ctx.fillStyle = colorHex;
  ctx.fillRect(0, 0, rect.width, rect.height);
}

export function executeLassoFill(options: LassoFillOptions): CompletedStrokePatch | null {
  const rawBounds = polygonBounds(options.points);
  if (!rawBounds) return null;
  const rect = clampDirtyRect({
    x: rawBounds.x - 1,
    y: rawBounds.y - 1,
    width: rawBounds.width + 2,
    height: rawBounds.height + 2,
  });
  if (!rect) return null;

  const targetCanvas = ensureRasterCanvas(options.layerId);
  const targetCtx = targetCanvas.getContext('2d');
  if (!targetCtx) return null;

  const before = targetCtx.getImageData(rect.x, rect.y, rect.width, rect.height);

  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = rect.width;
  tempCanvas.height = rect.height;
  const tempCtx = tempCanvas.getContext('2d');
  if (!tempCtx) return null;

  const first = options.points[0];
  if (!first) return null;
  tempCtx.save();
  tempCtx.beginPath();
  tempCtx.moveTo(first.x - rect.x, first.y - rect.y);
  for (let i = 1; i < options.points.length; i += 1) {
    const pt = options.points[i];
    if (pt) tempCtx.lineTo(pt.x - rect.x, pt.y - rect.y);
  }
  tempCtx.closePath();
  tempCtx.clip();
  fillContextWithPaint(tempCtx, rect, options.mode, options.colorHex, options.textureId);
  tempCtx.restore();

  targetCtx.save();
  targetCtx.globalAlpha = clampAlpha(options.opacity);
  targetCtx.drawImage(tempCanvas, rect.x, rect.y);
  targetCtx.restore();

  const after = targetCtx.getImageData(rect.x, rect.y, rect.width, rect.height);
  return { layerId: options.layerId, rect, before, after };
}

export function executeBucketFill(options: BucketFillOptions): CompletedStrokePatch | null {
  const { width, height } = getRasterDimensions();
  const sx = Math.floor(options.seedPoint.x);
  const sy = Math.floor(options.seedPoint.y);
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) return null;

  const targetCanvas = ensureRasterCanvas(options.layerId);
  const targetCtx = targetCanvas.getContext('2d');
  if (!targetCtx) return null;

  const constrain =
    options.areaSelection !== null && pointInAreaSelection(options.seedPoint, options.areaSelection);
  const selMask =
    constrain && options.areaSelection
      ? buildSelectionMask(width, height, options.areaSelection)
      : null;

  const srcData = targetCtx.getImageData(0, 0, width, height).data;
  const seedPos = sy * width + sx;
  if (selMask && selMask[seedPos] === 0) return null;

  const seedIdx = seedPos * 4;
  const sr = srcData[seedIdx] ?? 0;
  const sg = srcData[seedIdx + 1] ?? 0;
  const sb = srcData[seedIdx + 2] ?? 0;
  const sa = srcData[seedIdx + 3] ?? 0;
  const tol = Math.round((Math.min(100, Math.max(0, options.tolerance)) / 100) * 255);

  const matches = (pos: number): boolean => {
    if (selMask && selMask[pos] === 0) return false;
    const i = pos * 4;
    const a = srcData[i + 3] ?? 0;
    if (sa === 0) return a <= tol;
    return (
      Math.abs((srcData[i] ?? 0) - sr) <= tol &&
      Math.abs((srcData[i + 1] ?? 0) - sg) <= tol &&
      Math.abs((srcData[i + 2] ?? 0) - sb) <= tol &&
      Math.abs(a - sa) <= tol
    );
  };

  // Pass 1: iterative scanline flood fill into mask (source pixels untouched)
  const fillMask = new Uint8Array(width * height);
  const stack: number[] = [sx, sy];
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  while (stack.length >= 2) {
    const y = stack.pop()!;
    let x = stack.pop()!;
    if (y < 0 || y >= height) continue;

    const rowOffset = y * width;
    if (fillMask[rowOffset + x] === 1 || !matches(rowOffset + x)) continue;

    while (x > 0 && fillMask[rowOffset + x - 1] === 0 && matches(rowOffset + x - 1)) {
      x -= 1;
    }

    let pushAbove = true;
    let pushBelow = true;
    while (x < width && fillMask[rowOffset + x] === 0 && matches(rowOffset + x)) {
      fillMask[rowOffset + x] = 1;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      if (y > 0) {
        const upMatch = fillMask[rowOffset - width + x] === 0 && matches(rowOffset - width + x);
        if (upMatch && pushAbove) {
          stack.push(x, y - 1);
          pushAbove = false;
        } else if (!upMatch) {
          pushAbove = true;
        }
      }
      if (y < height - 1) {
        const downMatch = fillMask[rowOffset + width + x] === 0 && matches(rowOffset + width + x);
        if (downMatch && pushBelow) {
          stack.push(x, y + 1);
          pushBelow = false;
        } else if (!downMatch) {
          pushBelow = true;
        }
      }
      x += 1;
    }
  }

  if (maxX < minX || maxY < minY) return null;

  const rect: DirtyRect = {
    x: minX,
    y: minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
  };
  const before = targetCtx.getImageData(rect.x, rect.y, rect.width, rect.height);

  // Pass 2: build alpha mask canvas for dirty rect, composite paint via source-in
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = rect.width;
  maskCanvas.height = rect.height;
  const maskCtx = maskCanvas.getContext('2d');
  if (!maskCtx) return null;

  const maskImg = maskCtx.createImageData(rect.width, rect.height);
  const md = maskImg.data;
  for (let py = 0; py < rect.height; py += 1) {
    const srcRow = (rect.y + py) * width + rect.x;
    const dstRow = py * rect.width;
    for (let px = 0; px < rect.width; px += 1) {
      if (fillMask[srcRow + px] === 1) {
        md[(dstRow + px) * 4 + 3] = 255;
      }
    }
  }
  maskCtx.putImageData(maskImg, 0, 0);

  const fillCanvas = document.createElement('canvas');
  fillCanvas.width = rect.width;
  fillCanvas.height = rect.height;
  const fillCtx = fillCanvas.getContext('2d');
  if (!fillCtx) return null;

  fillCtx.drawImage(maskCanvas, 0, 0);
  fillCtx.globalCompositeOperation = 'source-in';
  fillContextWithPaint(fillCtx, rect, options.mode, options.colorHex, options.textureId);

  targetCtx.save();
  targetCtx.globalAlpha = clampAlpha(options.opacity);
  targetCtx.drawImage(fillCanvas, rect.x, rect.y);
  targetCtx.restore();

  const after = targetCtx.getImageData(rect.x, rect.y, rect.width, rect.height);
  return { layerId: options.layerId, rect, before, after };
}

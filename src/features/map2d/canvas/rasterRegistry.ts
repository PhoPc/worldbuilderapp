import type { DirtyRect } from '../types';

const rasterCanvases = new Map<string, HTMLCanvasElement>();
let currentWidth = 1920;
let currentHeight = 1080;

function createOffscreenCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

export function getRasterDimensions(): { width: number; height: number } {
  return { width: currentWidth, height: currentHeight };
}

export function resetRasterRegistry(
  width: number,
  height: number,
  rasterLayerIds: readonly string[],
): void {
  currentWidth = Math.max(1, Math.round(width));
  currentHeight = Math.max(1, Math.round(height));
  rasterCanvases.clear();
  for (const layerId of rasterLayerIds) {
    rasterCanvases.set(layerId, createOffscreenCanvas(currentWidth, currentHeight));
  }
}

export function ensureRasterCanvas(layerId: string): HTMLCanvasElement {
  const existing = rasterCanvases.get(layerId);
  if (existing && existing.width === currentWidth && existing.height === currentHeight) {
    return existing;
  }
  const canvas = createOffscreenCanvas(currentWidth, currentHeight);
  rasterCanvases.set(layerId, canvas);
  return canvas;
}

export function getRasterCanvas(layerId: string): HTMLCanvasElement | undefined {
  return rasterCanvases.get(layerId);
}

export function removeRasterCanvas(layerId: string): void {
  rasterCanvases.delete(layerId);
}

export function clampDirtyRect(rect: DirtyRect): DirtyRect | null {
  if (
    !Number.isFinite(rect.x) ||
    !Number.isFinite(rect.y) ||
    !Number.isFinite(rect.width) ||
    !Number.isFinite(rect.height)
  ) {
    return null;
  }
  const minX = Math.max(0, Math.floor(rect.x));
  const minY = Math.max(0, Math.floor(rect.y));
  const maxX = Math.min(currentWidth, Math.ceil(rect.x + rect.width));
  const maxY = Math.min(currentHeight, Math.ceil(rect.y + rect.height));
  const width = maxX - minX;
  const height = maxY - minY;
  if (width <= 0 || height <= 0) return null;
  return { x: minX, y: minY, width, height };
}

export function captureRegion(layerId: string, rect: DirtyRect): ImageData | null {
  const canvas = rasterCanvases.get(layerId);
  if (!canvas) return null;
  const clamped = clampDirtyRect(rect);
  if (!clamped) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return ctx.getImageData(clamped.x, clamped.y, clamped.width, clamped.height);
}

export function captureFullLayer(layerId: string): ImageData | null {
  const canvas = rasterCanvases.get(layerId);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

export function restoreRegion(layerId: string, rect: DirtyRect, data: ImageData): void {
  const canvas = ensureRasterCanvas(layerId);
  const clamped = clampDirtyRect(rect);
  if (!clamped) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.putImageData(data, clamped.x, clamped.y);
}

export function restoreFullLayer(layerId: string, data: ImageData): void {
  const canvas = ensureRasterCanvas(layerId);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.putImageData(data, 0, 0);
}

export function createCheckerboardCanvas(
  colorA: string,
  colorB: string,
  cellSize = 16,
): HTMLCanvasElement {
  const size = Math.max(4, Math.round(cellSize));
  const canvas = document.createElement('canvas');
  canvas.width = size * 2;
  canvas.height = size * 2;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = colorA;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = colorB;
  ctx.fillRect(size, 0, size, size);
  ctx.fillRect(0, size, size, size);
  return canvas;
}

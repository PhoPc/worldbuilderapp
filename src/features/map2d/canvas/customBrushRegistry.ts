import type { CustomBrushItem } from '../types';

const MAX_BRUSH_MASK_SIZE = 256;
const PREVIEW_SIZE = 64;

interface CachedTint {
  colorHex: string;
  canvas: HTMLCanvasElement;
}

const maskCanvases = new Map<string, HTMLCanvasElement>();
const maskRatios = new Map<string, number>();
const tintedCache = new Map<string, CachedTint>();

async function decodeBrushImage(
  file: File,
): Promise<{
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  close: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    return {
      width: bitmap.width,
      height: bitmap.height,
      draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
      close: () => bitmap.close(),
    };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to load custom brush image'));
      el.src = objectUrl;
    });
    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      close: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
}

function buildNormalizedMask(source: HTMLCanvasElement): HTMLCanvasElement {
  const { width, height } = source;
  const ctx = source.getContext('2d');
  if (!ctx) return source;

  const imgData = ctx.getImageData(0, 0, width, height);
  const { data } = imgData;

  let minAlpha = 255;
  for (let i = 3; i < data.length; i += 4) {
    const alpha = data[i] ?? 255;
    if (alpha < minAlpha) minAlpha = alpha;
  }

  const hasTransparency = minAlpha < 245;

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = width;
  maskCanvas.height = height;
  const maskCtx = maskCanvas.getContext('2d');
  if (!maskCtx) return maskCanvas;

  const maskData = maskCtx.createImageData(width, height);
  const out = maskData.data;

  for (let i = 0; i < data.length; i += 4) {
    let maskAlpha: number;
    if (hasTransparency) {
      maskAlpha = data[i + 3] ?? 0;
    } else {
      const r = data[i] ?? 255;
      const g = data[i + 1] ?? 255;
      const b = data[i + 2] ?? 255;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      maskAlpha = lum > 248 ? 0 : Math.max(0, Math.min(255, Math.round(255 - lum)));
    }
    out[i] = 255;
    out[i + 1] = 255;
    out[i + 2] = 255;
    out[i + 3] = maskAlpha;
  }

  maskCtx.putImageData(maskData, 0, 0);
  return maskCanvas;
}

function createBrushPreviewUrl(mask: HTMLCanvasElement): string {
  const preview = document.createElement('canvas');
  preview.width = PREVIEW_SIZE;
  preview.height = PREVIEW_SIZE;
  const ctx = preview.getContext('2d');
  if (!ctx) return '';

  const pad = 6;
  const maxDim = PREVIEW_SIZE - pad * 2;
  const scale = Math.min(maxDim / Math.max(1, mask.width), maxDim / Math.max(1, mask.height));
  const dw = Math.max(1, Math.round(mask.width * scale));
  const dh = Math.max(1, Math.round(mask.height * scale));
  const dx = Math.round((PREVIEW_SIZE - dw) / 2);
  const dy = Math.round((PREVIEW_SIZE - dh) / 2);

  // Dark ink silhouette for crisp legibility inside checkerboard preview wells
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, PREVIEW_SIZE, PREVIEW_SIZE);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(mask, dx, dy, dw, dh);
  ctx.globalCompositeOperation = 'source-over';
  return preview.toDataURL('image/png');
}

export async function registerCustomBrushFromFile(file: File): Promise<CustomBrushItem> {
  const lowerName = file.name.toLowerCase();
  const isValidMime = file.type === 'image/png' || file.type === 'image/webp';
  const isValidExt = lowerName.endsWith('.png') || lowerName.endsWith('.webp');
  if (!isValidMime && !isValidExt) {
    throw new Error('Unsupported custom brush file type');
  }

  const source = await decodeBrushImage(file);
  try {
    const scale = Math.min(1, MAX_BRUSH_MASK_SIZE / Math.max(source.width, source.height, 1));
    const targetW = Math.max(1, Math.round(source.width * scale));
    const targetH = Math.max(1, Math.round(source.height * scale));

    const temp = document.createElement('canvas');
    temp.width = targetW;
    temp.height = targetH;
    const tempCtx = temp.getContext('2d');
    if (!tempCtx) throw new Error('Unable to create 2D context for custom brush');
    source.draw(tempCtx, targetW, targetH);

    const mask = buildNormalizedMask(temp);
    const id = `brush-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const aspectRatio = targetW / Math.max(1, targetH);
    maskCanvases.set(id, mask);
    maskRatios.set(id, aspectRatio);

    return {
      id,
      name: file.name,
      previewUrl: createBrushPreviewUrl(mask),
      aspectRatio,
    };
  } finally {
    source.close();
  }
}

export function getCustomBrushDimensions(
  brushId: string | null | undefined,
  brushSize: number,
): { width: number; height: number } {
  const size = Math.max(1, brushSize);
  const ratio = (brushId ? maskRatios.get(brushId) : undefined) ?? 1;
  if (ratio >= 1) {
    return { width: size, height: Math.max(1, size / ratio) };
  }
  return { width: Math.max(1, size * ratio), height: size };
}

export function getTintedBrushCanvas(
  brushId: string | null | undefined,
  colorHex: string,
): HTMLCanvasElement | null {
  if (!brushId) return null;
  const mask = maskCanvases.get(brushId);
  if (!mask) return null;

  const cached = tintedCache.get(brushId);
  if (cached && cached.colorHex === colorHex) {
    return cached.canvas;
  }

  const canvas = document.createElement('canvas');
  canvas.width = mask.width;
  canvas.height = mask.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = colorHex;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(mask, 0, 0);
  ctx.globalCompositeOperation = 'source-over';

  tintedCache.set(brushId, { colorHex, canvas });
  return canvas;
}

export function getCustomBrushMaskCanvas(brushId: string): HTMLCanvasElement | null {
  return maskCanvases.get(brushId) ?? null;
}

export function clearCustomBrushes(): void {
  maskCanvases.clear();
  maskRatios.clear();
  tintedCache.clear();
}

export async function restoreCustomBrushFromBlob(
  id: string,
  name: string,
  blob: Blob,
): Promise<CustomBrushItem> {
  const file = new File([blob], name, { type: blob.type || 'image/png' });
  const source = await decodeBrushImage(file);
  try {
    const mask = document.createElement('canvas');
    mask.width = Math.max(1, Math.round(source.width));
    mask.height = Math.max(1, Math.round(source.height));
    const ctx = mask.getContext('2d');
    if (ctx) source.draw(ctx, mask.width, mask.height);
    const aspectRatio = mask.width / Math.max(1, mask.height);
    maskCanvases.set(id, mask);
    maskRatios.set(id, aspectRatio);
    return { id, name, previewUrl: createBrushPreviewUrl(mask), aspectRatio };
  } finally {
    source.close();
  }
}

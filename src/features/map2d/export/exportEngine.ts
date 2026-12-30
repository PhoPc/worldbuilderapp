import { getRasterCanvas } from '../canvas/rasterRegistry';
import { getStampCanvas } from '../canvas/stampRegistry';
import type {
  DirtyRect,
  Map2dAreaSelection,
  Map2dLayerItem,
  Map2dObjectNode,
} from '../types';
import type { Export2dSettings, ExportImageFormat, ExportRenderResult } from './exportTypes';

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

function drawObjectNode(ctx: CanvasRenderingContext2D, node: Map2dObjectNode): void {
  ctx.save();
  ctx.globalAlpha *= Math.min(1, Math.max(0, node.opacity / 100));
  ctx.translate(node.x, node.y);
  ctx.rotate((node.rotation * Math.PI) / 180);
  ctx.scale(node.scaleX, node.scaleY);

  if (node.type === 'stamp') {
    const stamp = getStampCanvas(node.stampId);
    if (stamp) {
      ctx.drawImage(stamp, 0, 0, node.width, node.height);
    }
  } else {
    ctx.font = `${node.fontSize}px ${node.fontFamily}`;
    ctx.fillStyle = node.fill;
    ctx.textBaseline = 'top';
    const lines = node.text.split('\n');
    const lineHeight = node.fontSize * 1.2;
    lines.forEach((line, idx) => {
      ctx.fillText(line, 0, idx * lineHeight);
    });
  }
  ctx.restore();
}

export function compositeMapLayers(
  width: number,
  height: number,
  layers: readonly Map2dLayerItem[],
  objectNodes: readonly Map2dObjectNode[],
  includedLayerIds: ReadonlySet<string>,
): HTMLCanvasElement {
  const out = createCanvas(width, height);
  const ctx = out.getContext('2d');
  if (!ctx) return out;

  for (const layer of layers) {
    if (!includedLayerIds.has(layer.id)) continue;
    ctx.save();
    ctx.globalAlpha = Math.min(1, Math.max(0, layer.opacity / 100));
    if (layer.kind === 'raster') {
      const raster = getRasterCanvas(layer.id);
      if (raster) ctx.drawImage(raster, 0, 0, width, height);
    } else {
      const layerNodes = objectNodes.filter((n) => n.layerId === layer.id);
      for (const node of layerNodes) {
        drawObjectNode(ctx, node);
      }
    }
    ctx.restore();
  }
  return out;
}

export function computeFilledBounds(canvas: HTMLCanvasElement): DirtyRect | null {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y += 1) {
    const row = y * width * 4;
    for (let x = 0; x < width; x += 1) {
      if ((data[row + x * 4 + 3] ?? 0) > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return null;
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

export function extractScopedCanvas(
  composite: HTMLCanvasElement,
  scope: Export2dSettings['scope'],
  areaSelection: Map2dAreaSelection | null,
): { canvas: HTMLCanvasElement; isEmpty: boolean } {
  if (scope === 'filledArea') {
    const bounds = computeFilledBounds(composite);
    if (!bounds) {
      return { canvas: createCanvas(composite.width, composite.height), isEmpty: true };
    }
    const cropped = createCanvas(bounds.width, bounds.height);
    const ctx = cropped.getContext('2d');
    ctx?.drawImage(
      composite,
      bounds.x,
      bounds.y,
      bounds.width,
      bounds.height,
      0,
      0,
      bounds.width,
      bounds.height,
    );
    return { canvas: cropped, isEmpty: false };
  }

  if (scope === 'selectedArea' && areaSelection) {
    const b = areaSelection.bounds;
    const minX = Math.max(0, Math.floor(b.x));
    const minY = Math.max(0, Math.floor(b.y));
    const maxX = Math.min(composite.width, Math.ceil(b.x + b.width));
    const maxY = Math.min(composite.height, Math.ceil(b.y + b.height));
    const cw = Math.max(1, maxX - minX);
    const ch = Math.max(1, maxY - minY);
    const cropped = createCanvas(cw, ch);
    const ctx = cropped.getContext('2d');
    if (ctx) {
      if (areaSelection.kind === 'polygon' && areaSelection.points.length >= 3) {
        const first = areaSelection.points[0]!;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(first.x - minX, first.y - minY);
        for (let i = 1; i < areaSelection.points.length; i += 1) {
          const pt = areaSelection.points[i];
          if (pt) ctx.lineTo(pt.x - minX, pt.y - minY);
        }
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(composite, minX, minY, cw, ch, 0, 0, cw, ch);
        ctx.restore();
      } else {
        ctx.drawImage(composite, minX, minY, cw, ch, 0, 0, cw, ch);
      }
    }
    return { canvas: cropped, isEmpty: false };
  }

  return { canvas: composite, isEmpty: false };
}

function formatMimeType(format: ExportImageFormat): string {
  if (format === 'jpg') return 'image/jpeg';
  if (format === 'webp') return 'image/webp';
  return 'image/png';
}

export async function renderExportOutput(
  sourceCanvas: HTMLCanvasElement,
  settings: Export2dSettings,
  isEmpty: boolean,
): Promise<ExportRenderResult> {
  const targetW = Math.min(16384, Math.max(1, Math.round(settings.width)));
  const targetH = Math.min(16384, Math.max(1, Math.round(settings.height)));
  const out = createCanvas(targetW, targetH);
  const ctx = out.getContext('2d');
  if (!ctx) throw new Error('Unable to acquire export canvas context');

  const needsOpaqueBg = settings.format === 'jpg' || !settings.transparentBackground;
  if (needsOpaqueBg) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
  }

  ctx.imageSmoothingEnabled = settings.resampling === 'soft';
  ctx.imageSmoothingQuality = settings.resampling === 'soft' ? 'high' : 'low';

  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;

  if (settings.lockRatio || settings.fitMode === 'stretch') {
    ctx.drawImage(sourceCanvas, 0, 0, srcW, srcH, 0, 0, targetW, targetH);
  } else if (settings.fitMode === 'crop') {
    const scale = Math.max(targetW / srcW, targetH / srcH);
    const cropW = targetW / scale;
    const cropH = targetH / scale;
    const cropX = (srcW - cropW) / 2;
    const cropY = (srcH - cropH) / 2;
    ctx.drawImage(sourceCanvas, cropX, cropY, cropW, cropH, 0, 0, targetW, targetH);
  } else {
    const scale = Math.min(targetW / srcW, targetH / srcH);
    const drawW = srcW * scale;
    const drawH = srcH * scale;
    const drawX = (targetW - drawW) / 2;
    const drawY = (targetH - drawH) / 2;
    ctx.drawImage(sourceCanvas, 0, 0, srcW, srcH, drawX, drawY, drawW, drawH);
  }

  const mime = formatMimeType(settings.format);
  const qualityParam =
    settings.format === 'png'
      ? undefined
      : settings.lossless
        ? 1
        : Math.min(1, Math.max(0.01, settings.quality / 100));

  const blob = await new Promise<Blob>((resolve, reject) => {
    out.toBlob(
      (result) => {
        if (result) resolve(result);
        else reject(new Error('Canvas blob export failed'));
      },
      mime,
      qualityParam,
    );
  });

  return {
    blob,
    previewUrl: URL.createObjectURL(blob),
    byteSize: blob.size,
    sourceWidth: srcW,
    sourceHeight: srcH,
    outputWidth: targetW,
    outputHeight: targetH,
    isEmpty,
  };
}

export function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function triggerBlobDownload(
  blob: Blob,
  fileName: string,
  format: ExportImageFormat,
): void {
  const safeBase = fileName.trim().replace(/[<>:"/\\|?*]+/g, '_') || 'map-export';
  const ext = format === 'jpg' ? 'jpg' : format;
  const fullName = safeBase.toLowerCase().endsWith(`.${ext}`) ? safeBase : `${safeBase}.${ext}`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fullName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

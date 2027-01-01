import type { Map2dTo3dHeightmapData, Map2dTo3dMode } from '../../../shared/bridge/mapTo3dBridgeTypes';
import type { WallPreviewRect } from './map2dTo3dSampler';

export interface ElevatePreviewParams {
  mode: Map2dTo3dMode;
  aspectWidth: number;
  aspectHeight: number;
  heightmap: Map2dTo3dHeightmapData | null;
  wallSourceCanvas: HTMLCanvasElement | null;
  previewRects: readonly WallPreviewRect[];
  gridCols: number;
  gridRows: number;
}

function drawHeightmapLayer(
  ctx: CanvasRenderingContext2D,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  heightmap: Map2dTo3dHeightmapData,
): void {
  const { cols, rows, heights, maxHeight } = heightmap;
  const off = document.createElement('canvas');
  off.width = cols;
  off.height = rows;
  const octx = off.getContext('2d');
  if (!octx) return;

  const img = octx.createImageData(cols, rows);
  const invMax = maxHeight > 0.001 ? 1 / maxHeight : 0;
  for (let i = 0; i < cols * rows; i += 1) {
    const t = Math.max(0, Math.min(1, (heights[i] ?? 0) * invMax));
    const r = Math.round(20 + t * 224);
    const g = Math.round(22 + t * 222);
    const b = Math.round(26 + t * 219);
    const p = i * 4;
    img.data[p] = r;
    img.data[p + 1] = g;
    img.data[p + 2] = b;
    img.data[p + 3] = 255;
  }
  octx.putImageData(img, 0, 0);

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(off, dx, dy, dw, dh);
  ctx.restore();
}

function drawWallRects(
  ctx: CanvasRenderingContext2D,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  gridCols: number,
  gridRows: number,
  rects: readonly WallPreviewRect[],
): void {
  if (gridCols <= 0 || gridRows <= 0 || rects.length === 0) return;
  const cellW = dw / gridCols;
  const cellH = dh / gridRows;

  ctx.save();
  ctx.fillStyle = 'rgba(245, 158, 11, 0.42)';
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 1;
  for (const rect of rects) {
    const rx = dx + rect.c * cellW;
    const ry = dy + rect.r * cellH;
    const rw = rect.w * cellW;
    const rh = rect.h * cellH;
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeRect(rx + 0.5, ry + 0.5, Math.max(0, rw - 1), Math.max(0, rh - 1));
  }
  ctx.restore();
}

export function renderElevatePreview(
  canvas: HTMLCanvasElement,
  params: ElevatePreviewParams,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const cw = canvas.width;
  const ch = canvas.height;
  ctx.clearRect(0, 0, cw, ch);
  ctx.fillStyle = '#0e1013';
  ctx.fillRect(0, 0, cw, ch);

  const pad = 12;
  const availW = Math.max(10, cw - pad * 2);
  const availH = Math.max(10, ch - pad * 2);
  const aspect = Math.max(0.1, params.aspectWidth / Math.max(1, params.aspectHeight));

  let dw = availW;
  let dh = dw / aspect;
  if (dh > availH) {
    dh = availH;
    dw = dh * aspect;
  }
  const dx = Math.round((cw - dw) * 0.5);
  const dy = Math.round((ch - dh) * 0.5);
  dw = Math.round(dw);
  dh = Math.round(dh);

  ctx.fillStyle = '#14161a';
  ctx.fillRect(dx, dy, dw, dh);

  if ((params.mode === 'heightmap' || params.mode === 'both') && params.heightmap) {
    drawHeightmapLayer(ctx, dx, dy, dw, dh, params.heightmap);
  } else if (params.mode === 'walls' && params.wallSourceCanvas) {
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.drawImage(params.wallSourceCanvas, dx, dy, dw, dh);
    ctx.restore();
  }

  if (params.mode === 'walls' || params.mode === 'both') {
    drawWallRects(ctx, dx, dy, dw, dh, params.gridCols, params.gridRows, params.previewRects);
  }

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1;
  ctx.strokeRect(dx + 0.5, dy + 0.5, Math.max(0, dw - 1), Math.max(0, dh - 1));
}

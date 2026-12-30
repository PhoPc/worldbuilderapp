import type { BrushTip, EraserStyle } from '../types';
import { getCustomBrushDimensions } from './customBrushRegistry';

export interface DabOptions {
  mode: 'brush' | 'eraser';
  brushTip: BrushTip;
  eraserStyle: EraserStyle;
  size: number;
  colorHex: string;
  customBrushId?: string | null;
}

export function stampDab(
  ctx: CanvasRenderingContext2D,
  options: DabOptions,
  x: number,
  y: number,
  pattern: CanvasPattern | null,
  customBrushCanvas: HTMLCanvasElement | null = null,
): void {
  const size = Math.max(1, options.size);
  const radius = size / 2;

  if (options.mode === 'eraser') {
    if (options.eraserStyle === 'square') {
      ctx.fillStyle = '#000000';
      ctx.fillRect(x - radius, y - radius, size, size);
      return;
    }
    if (options.eraserStyle === 'hard') {
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    const grad = ctx.createRadialGradient(x, y, radius * 0.1, x, y, radius);
    grad.addColorStop(0, 'rgba(0,0,0,1)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (options.brushTip === 'square') {
    ctx.fillStyle = options.colorHex;
    ctx.fillRect(x - radius, y - radius, size, size);
    return;
  }

  if (options.brushTip === 'soft') {
    const grad = ctx.createRadialGradient(x, y, radius * 0.08, x, y, radius);
    grad.addColorStop(0, options.colorHex);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (options.brushTip === 'custom' && customBrushCanvas) {
    const dims = getCustomBrushDimensions(options.customBrushId, size);
    ctx.drawImage(
      customBrushCanvas,
      x - dims.width / 2,
      y - dims.height / 2,
      dims.width,
      dims.height,
    );
    return;
  }

  if (options.brushTip === 'textured' && pattern) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = pattern;
    ctx.fillRect(x - radius - 1, y - radius - 1, size + 2, size + 2);
    ctx.restore();
    return;
  }

  ctx.fillStyle = options.colorHex;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

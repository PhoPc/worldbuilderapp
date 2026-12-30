import * as THREE from 'three';
import type { SceneText3d } from '../types';
import { DEFAULT_3D_FONT_FAMILY } from './text3dFontRegistry';

export interface Text3dTextureResult {
  texture: THREE.CanvasTexture;
  widthMeters: number;
  heightMeters: number;
}

export function buildText3dTexture(item: SceneText3d): Text3dTextureResult {
  const display = item.text.trim() || 'Label';
  const lines = display.split(/\r?\n/);
  const fontPx = Math.max(24, Math.min(128, Math.round(item.fontSize * 2)));
  const padX = Math.round(fontPx * 0.65);
  const padY = Math.round(fontPx * 0.42);
  const lineH = Math.round(fontPx * 1.24);
  const weight = item.fontWeight === 'normal' ? '400' : '700';
  const family = item.fontFamily?.trim() || DEFAULT_3D_FONT_FAMILY;
  const fontSpec = `${weight} ${fontPx}px ${family}`;

  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  let maxLineW = fontPx * 2;
  if (mCtx) {
    mCtx.font = fontSpec;
    for (const line of lines) {
      maxLineW = Math.max(maxLineW, mCtx.measureText(line).width);
    }
  }

  const canvasW = Math.min(2048, Math.max(64, Math.ceil(maxLineW + padX * 2)));
  const canvasH = Math.min(1024, Math.max(64, Math.ceil(lines.length * lineH + padY * 2)));

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const hasOutline = item.showOutline !== false && Boolean(item.outlineColor);
    ctx.clearRect(0, 0, canvasW, canvasH);
    if (item.showBackground) {
      const r = Math.min(18, canvasH * 0.22);
      ctx.fillStyle = item.bgColor;
      ctx.beginPath();
      ctx.roundRect(4, 4, canvasW - 8, canvasH - 8, r);
      ctx.fill();
      if (hasOutline) {
        ctx.strokeStyle = item.outlineColor;
        ctx.lineWidth = Math.max(3, Math.round(fontPx * 0.08));
        ctx.stroke();
      }
    }

    ctx.font = fontSpec;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const startY = canvasH * 0.5 - ((lines.length - 1) * lineH) * 0.5;
    lines.forEach((line, idx) => {
      const y = startY + idx * lineH;
      if (!item.showBackground && hasOutline) {
        ctx.strokeStyle = item.outlineColor;
        ctx.lineWidth = Math.max(4, Math.round(fontPx * 0.14));
        ctx.lineJoin = 'round';
        ctx.strokeText(line, canvasW * 0.5, y);
      }
      ctx.fillStyle = item.color;
      ctx.fillText(line, canvasW * 0.5, y);
    });
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;

  const pixelsPerMeter = 128;
  return {
    texture,
    widthMeters: Math.max(0.4, canvasW / pixelsPerMeter),
    heightMeters: Math.max(0.25, canvasH / pixelsPerMeter),
  };
}

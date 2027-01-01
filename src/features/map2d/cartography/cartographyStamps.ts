import type { CompletedStrokePatch } from '../canvas/brushEngine';
import { captureRegion, clampDirtyRect, ensureRasterCanvas } from '../canvas/rasterRegistry';
import type { CanvasPoint } from '../types';

export type CartoStampKind = 'compass' | 'scaleBar';
export type CompassStyle = 'classic8' | 'minimalNorth' | 'antique';
export type ScaleBarStyle = 'checker' | 'ruler';
export type CardinalLang = 'en' | 'tr';

export interface CartoStampSettings {
  kind: CartoStampKind;
  compassStyle: CompassStyle;
  compassSize: number;
  compassRotation: number;
  cardinalLang: CardinalLang;
  scaleBarStyle: ScaleBarStyle;
  scaleBarWidth: number;
  scaleBarLabel: string;
  scaleBarDivisions: number;
  primaryColor: string;
  accentColor: string;
}

function drawSplitDiamondPoint(
  ctx: CanvasRenderingContext2D,
  angleRad: number,
  outerR: number,
  innerR: number,
  leftColor: string,
  rightColor: string,
): void {
  ctx.save();
  ctx.rotate(angleRad);
  ctx.beginPath();
  ctx.moveTo(0, -outerR);
  ctx.lineTo(innerR, 0);
  ctx.lineTo(0, 0);
  ctx.closePath();
  ctx.fillStyle = rightColor;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(0, -outerR);
  ctx.lineTo(-innerR, 0);
  ctx.lineTo(0, 0);
  ctx.closePath();
  ctx.fillStyle = leftColor;
  ctx.fill();
  ctx.restore();
}

function renderCompass(ctx: CanvasRenderingContext2D, settings: CartoStampSettings, dim: number): void {
  const cx = dim * 0.5;
  const cy = dim * 0.5;
  const r = Math.max(24, settings.compassSize * 0.5);
  const labels = settings.cardinalLang === 'tr' ? ['K', 'D', 'G', 'B'] : ['N', 'E', 'S', 'W'];
  const primary = settings.primaryColor;
  const accent = settings.accentColor;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((settings.compassRotation * Math.PI) / 180);

  if (settings.compassStyle === 'minimalNorth') {
    ctx.strokeStyle = primary;
    ctx.lineWidth = Math.max(1.2, r * 0.025);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.52, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-r * 0.72, 0);
    ctx.lineTo(r * 0.72, 0);
    ctx.moveTo(0, -r * 0.25);
    ctx.lineTo(0, r * 0.72);
    ctx.stroke();

    drawSplitDiamondPoint(ctx, 0, r * 0.82, r * 0.22, primary, accent);

    ctx.fillStyle = primary;
    ctx.font = `700 ${Math.max(12, Math.round(r * 0.28))}px "IBM Plex Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(labels[0]!, 0, -r * 0.86);
    ctx.restore();
    return;
  }

  if (settings.compassStyle === 'antique') {
    ctx.strokeStyle = primary;
    ctx.lineWidth = Math.max(1.2, r * 0.024);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = Math.max(0.9, r * 0.016);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 36; i += 1) {
      const a = (i * Math.PI * 2) / 36;
      const major = i % 9 === 0;
      const inner = major ? r * 0.57 : r * 0.64;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
      ctx.lineTo(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72);
      ctx.stroke();
    }
  } else {
    ctx.strokeStyle = primary;
    ctx.lineWidth = Math.max(1.4, r * 0.028);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (let i = 0; i < 4; i += 1) {
    drawSplitDiamondPoint(ctx, (i * Math.PI) / 2 + Math.PI / 4, r * 0.58, r * 0.14, primary, '#f8fafc');
  }
  for (let i = 0; i < 4; i += 1) {
    const isNorth = i === 0;
    drawSplitDiamondPoint(
      ctx,
      (i * Math.PI) / 2,
      isNorth ? r * 0.88 : r * 0.78,
      r * 0.2,
      primary,
      isNorth ? accent : '#e2e8f0',
    );
  }

  ctx.strokeStyle = primary;
  ctx.lineWidth = Math.max(0.8, r * 0.014);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.07, 0, Math.PI * 2);
  ctx.fillStyle = accent;
  ctx.fill();
  ctx.stroke();

  const fontFamily = settings.compassStyle === 'antique' ? 'Georgia, serif' : '"IBM Plex Sans", sans-serif';
  const fontSize = Math.max(11, Math.round(r * 0.24));
  ctx.font = `700 ${fontSize}px ${fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const labelOffset = r * 1.04;
  for (let i = 0; i < 4; i += 1) {
    const angle = (i * Math.PI) / 2 - Math.PI / 2;
    const lx = Math.cos(angle) * labelOffset;
    const ly = Math.sin(angle) * labelOffset;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate((-settings.compassRotation * Math.PI) / 180);
    ctx.fillStyle = i === 0 ? accent : primary;
    ctx.fillText(labels[i]!, 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

function renderScaleBar(ctx: CanvasRenderingContext2D, settings: CartoStampSettings, w: number, h: number): void {
  const barW = Math.max(100, Math.min(600, Math.round(settings.scaleBarWidth)));
  const divs = Math.max(2, Math.min(5, Math.round(settings.scaleBarDivisions)));
  const x0 = Math.round((w - barW) * 0.5);
  const barH = Math.max(8, Math.round(Math.min(16, barW * 0.045)));
  const y0 = Math.round(h * 0.56);
  const segW = barW / divs;
  const labelText = settings.scaleBarLabel.trim() || '500 m';
  const fontSize = Math.max(11, Math.min(16, Math.round(barW * 0.055)));

  ctx.save();
  ctx.strokeStyle = settings.primaryColor;
  ctx.fillStyle = settings.primaryColor;
  ctx.lineWidth = 1.6;

  if (settings.scaleBarStyle === 'checker') {
    for (let i = 0; i < divs; i += 1) {
      const sx = x0 + i * segW;
      ctx.fillStyle = i % 2 === 0 ? settings.primaryColor : '#f8fafc';
      ctx.fillRect(sx, y0, segW, barH);
      if (i % 2 === 1) {
        ctx.fillStyle = settings.accentColor;
        ctx.globalAlpha = 0.25;
        ctx.fillRect(sx, y0, segW, barH);
        ctx.globalAlpha = 1;
      }
    }
    ctx.strokeStyle = settings.primaryColor;
    ctx.strokeRect(x0, y0, barW, barH);
    for (let i = 1; i < divs; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x0 + i * segW, y0);
      ctx.lineTo(x0 + i * segW, y0 + barH);
      ctx.stroke();
    }
  } else {
    const baseY = y0 + barH * 0.65;
    ctx.beginPath();
    ctx.moveTo(x0, baseY);
    ctx.lineTo(x0 + barW, baseY);
    ctx.stroke();
    for (let i = 0; i <= divs; i += 1) {
      const tx = x0 + i * segW;
      const tickH = i === 0 || i === divs ? barH * 1.25 : barH * 0.85;
      ctx.beginPath();
      ctx.moveTo(tx, baseY - tickH);
      ctx.lineTo(tx, baseY + 2);
      ctx.stroke();
      if (i < divs) {
        ctx.beginPath();
        ctx.moveTo(tx + segW * 0.5, baseY - tickH * 0.45);
        ctx.lineTo(tx + segW * 0.5, baseY);
        ctx.stroke();
      }
    }
    ctx.fillStyle = settings.accentColor;
    ctx.fillRect(x0, baseY - 2, segW, 4);
  }

  ctx.font = `600 ${fontSize}px "IBM Plex Mono", monospace`;
  ctx.fillStyle = settings.primaryColor;
  ctx.textBaseline = 'bottom';
  ctx.textAlign = 'left';
  ctx.fillText('0', x0, y0 - 5);
  ctx.textAlign = 'right';
  ctx.fillText(labelText, x0 + barW, y0 - 5);
  ctx.restore();
}

export function renderCartoStampToCanvas(settings: CartoStampSettings): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  if (settings.kind === 'compass') {
    const dim = Math.ceil(Math.max(64, settings.compassSize) * 1.38);
    canvas.width = dim;
    canvas.height = dim;
    const ctx = canvas.getContext('2d');
    if (ctx) renderCompass(ctx, settings, dim);
    return canvas;
  }

  const barW = Math.max(100, Math.min(600, Math.round(settings.scaleBarWidth)));
  const w = barW + 64;
  const h = Math.max(54, Math.round(barW * 0.22));
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) renderScaleBar(ctx, settings, w, h);
  return canvas;
}

export function stampCartographyToLayer(
  layerId: string,
  center: CanvasPoint,
  settings: CartoStampSettings,
): CompletedStrokePatch | null {
  const stamp = renderCartoStampToCanvas(settings);
  const left = Math.round(center.x - stamp.width * 0.5);
  const top = Math.round(center.y - stamp.height * 0.5);
  const rect = clampDirtyRect({ x: left, y: top, width: stamp.width, height: stamp.height });
  if (!rect) return null;
  const canvas = ensureRasterCanvas(layerId);
  const ctx = canvas.getContext('2d');
  const before = captureRegion(layerId, rect);
  if (!ctx || !before) return null;
  ctx.drawImage(stamp, left, top);
  const after = captureRegion(layerId, rect);
  return after ? { layerId, rect, before, after } : null;
}

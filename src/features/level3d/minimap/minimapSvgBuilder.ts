import { getCustomAssetMeta } from '../customAssets/customAssetRegistry';
import { clampScale3d } from '../primitives/primitiveGeometry';
import { buildMinimapSvgMarkers } from '../markers/markerMinimapHelper';
import { buildMinimapSvgScatters } from '../scatter/scatterExportHelper';
import type { SceneMarker3d, SceneObject3d, SceneScatter3d, SceneSpline3d, SceneText3d } from '../types';
import { buildMinimapSvgSplines } from './minimapSplineHelper';
import { MINIMAP_TAG_ORDER, type MinimapBounds, type MinimapSettings } from './minimapTypes';

export interface MinimapProjection {
  cx: number;
  cz: number;
  spanW: number;
  spanH: number;
  widthPx: number;
  heightPx: number;
  pixelsPerMeter: number;
  cosR: number;
  sinR: number;
}

export function createMinimapProjection(
  bounds: MinimapBounds,
  resolution: number,
  rotationDeg: number,
): MinimapProjection {
  const rad = (rotationDeg * Math.PI) / 180;
  const cosR = Math.cos(rad);
  const sinR = Math.sin(rad);
  const bw = Math.max(0.5, bounds.maxX - bounds.minX);
  const bh = Math.max(0.5, bounds.maxZ - bounds.minZ);
  const spanW = Math.abs(bw * cosR) + Math.abs(bh * sinR);
  const spanH = Math.abs(bw * sinR) + Math.abs(bh * cosR);

  const clampedRes = Math.max(128, Math.min(4096, Math.round(resolution)));
  const pixelsPerMeter = clampedRes / Math.max(spanW, spanH, 0.5);
  const widthPx = Math.max(64, Math.round(spanW * pixelsPerMeter));
  const heightPx = Math.max(64, Math.round(spanH * pixelsPerMeter));

  return {
    cx: (bounds.minX + bounds.maxX) * 0.5,
    cz: (bounds.minZ + bounds.maxZ) * 0.5,
    spanW,
    spanH,
    widthPx,
    heightPx,
    pixelsPerMeter,
    cosR,
    sinR,
  };
}

export function projectWorldXZ(
  wx: number,
  wz: number,
  proj: MinimapProjection,
): { x: number; y: number } {
  const dx = wx - proj.cx;
  const dz = wz - proj.cz;
  const rx = dx * proj.cosR - dz * proj.sinR;
  const rz = dx * proj.sinR + dz * proj.cosR;
  return {
    x: proj.widthPx * 0.5 + rx * proj.pixelsPerMeter,
    y: proj.heightPx * 0.5 + rz * proj.pixelsPerMeter,
  };
}

export function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function objectIntersectsSlice(
  obj: SceneObject3d,
  minY: number,
  maxY: number,
): boolean {
  const sy = clampScale3d(obj.scale.y);
  let bottomY: number;
  let topY: number;

  if (obj.kind === 'floor') {
    bottomY = obj.position.y - 0.05;
    topY = obj.position.y + 0.05;
  } else if (obj.kind === 'terrain') {
    let minH = 0;
    let maxH = 0;
    if (obj.terrainHeights && obj.terrainHeights.length > 0) {
      for (const h of obj.terrainHeights) {
        if (h < minH) minH = h;
        if (h > maxH) maxH = h;
      }
    }
    bottomY = obj.position.y + minH * sy - 0.05;
    topY = obj.position.y + maxH * sy + 0.05;
  } else if (obj.kind === 'custom') {
    const baseH = getCustomAssetMeta(obj.customAssetId)?.baseSize.y ?? 1;
    bottomY = obj.position.y;
    topY = obj.position.y + baseH * sy;
  } else {
    bottomY = obj.position.y - sy * 0.5;
    topY = obj.position.y + sy * 0.5;
  }

  return topY >= minY && bottomY <= maxY;
}

function getFootprintSize(obj: SceneObject3d): { w: number; d: number } {
  const sx = clampScale3d(obj.scale.x);
  const sz = clampScale3d(obj.scale.z);
  if (obj.kind === 'custom') {
    const base = getCustomAssetMeta(obj.customAssetId)?.baseSize;
    return { w: (base?.x ?? 1) * sx, d: (base?.z ?? 1) * sz };
  }
  return { w: sx, d: sz };
}

function getGridSegments(
  bounds: MinimapBounds,
  spacing: 1 | 5,
  proj: MinimapProjection,
): Array<{ x1: number; y1: number; x2: number; y2: number; major: boolean }> {
  const pad = Math.max(proj.spanW, proj.spanH) * 0.6;
  const minX = Math.floor((proj.cx - pad) / spacing) * spacing;
  const maxX = Math.ceil((proj.cx + pad) / spacing) * spacing;
  const minZ = Math.floor((proj.cz - pad) / spacing) * spacing;
  const maxZ = Math.ceil((proj.cz + pad) / spacing) * spacing;
  const segments: Array<{ x1: number; y1: number; x2: number; y2: number; major: boolean }> = [];
  const limit = 160;
  let count = 0;

  for (let x = minX; x <= maxX && count < limit; x += spacing) {
    const p1 = projectWorldXZ(x, minZ, proj);
    const p2 = projectWorldXZ(x, maxZ, proj);
    segments.push({ x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, major: Math.abs(x % 5) < 0.001 });
    count += 1;
  }
  count = 0;
  for (let z = minZ; z <= maxZ && count < limit; z += spacing) {
    const p1 = projectWorldXZ(minX, z, proj);
    const p2 = projectWorldXZ(maxX, z, proj);
    segments.push({ x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, major: Math.abs(z % 5) < 0.001 });
    count += 1;
  }
  void bounds;
  return segments;
}

export function drawCanvasGridOverlay(
  ctx: CanvasRenderingContext2D,
  bounds: MinimapBounds,
  settings: MinimapSettings,
  proj: MinimapProjection,
): void {
  if (!settings.showGrid) return;
  const isMask = settings.renderStyle === 'mask';
  const minorColor = isMask ? 'rgba(128,128,128,0.28)' : 'rgba(100,116,139,0.22)';
  const majorColor = isMask ? 'rgba(128,128,128,0.52)' : 'rgba(71,85,105,0.42)';
  const segments = getGridSegments(bounds, settings.gridSpacing, proj);

  ctx.save();
  for (const seg of segments) {
    ctx.beginPath();
    ctx.strokeStyle = seg.major ? majorColor : minorColor;
    ctx.lineWidth = seg.major ? 1.5 : 1;
    ctx.moveTo(seg.x1, seg.y1);
    ctx.lineTo(seg.x2, seg.y2);
    ctx.stroke();
  }
  ctx.restore();
}

export function buildMinimapSvg(
  objects: readonly SceneObject3d[],
  bounds: MinimapBounds,
  settings: MinimapSettings,
  proj: MinimapProjection,
  texts: readonly SceneText3d[] = [],
  splines: readonly SceneSpline3d[] = [],
  scatters: readonly SceneScatter3d[] = [],
  markers: readonly SceneMarker3d[] = [],
): string {
  const isMask = settings.renderStyle === 'mask';
  const bgFill = isMask ? '#ffffff' : settings.bgColor;
  const lines: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${proj.widthPx}" height="${proj.heightPx}" viewBox="0 0 ${proj.widthPx} ${proj.heightPx}">`,
  ];

  if (!settings.transparentBg) {
    lines.push(`<rect x="0" y="0" width="${proj.widthPx}" height="${proj.heightPx}" fill="${escapeXml(bgFill)}"/>`);
  }

  if (settings.showGrid) {
    lines.push('<g id="grid" fill="none">');
    for (const seg of getGridSegments(bounds, settings.gridSpacing, proj)) {
      const color = seg.major ? 'rgba(71,85,105,0.42)' : 'rgba(100,116,139,0.22)';
      const sw = seg.major ? 1.5 : 1;
      lines.push(
        `<line x1="${seg.x1.toFixed(1)}" y1="${seg.y1.toFixed(1)}" x2="${seg.x2.toFixed(1)}" y2="${seg.y2.toFixed(1)}" stroke="${color}" stroke-width="${sw}"/>`,
      );
    }
    lines.push('</g>');
  }

  const ordered = objects
    .filter((obj) => {
      if (!settings.tags[obj.minimapTag].visible) return false;
      if (!settings.sliceEnabled) return true;
      if (obj.kind === 'terrain' && !settings.clipTerrain) return true;
      return objectIntersectsSlice(obj, settings.minY, settings.maxY);
    })
    .sort((a, b) => MINIMAP_TAG_ORDER.indexOf(a.minimapTag) - MINIMAP_TAG_ORDER.indexOf(b.minimapTag));

  lines.push('<g id="scene-objects">');
  for (const obj of ordered) {
    const tagCfg = settings.tags[obj.minimapTag];
    const { w, d } = getFootprintSize(obj);
    const fill = isMask ? (obj.minimapTag === 'floor' ? '#ffffff' : '#000000') : tagCfg.fillColor;
    const stroke = isMask ? fill : tagCfg.strokeColor;
    const strokeWidth = isMask ? 0 : Math.max(0, tagCfg.strokeWidth);

    if (obj.kind === 'cylinder' || obj.kind === 'sphere') {
      const center = projectWorldXZ(obj.position.x, obj.position.z, proj);
      const rx = Math.max(0.5, (w * 0.5) * proj.pixelsPerMeter);
      const ry = Math.max(0.5, (d * 0.5) * proj.pixelsPerMeter);
      const deg = settings.rotationDeg - obj.rotation.y;
      lines.push(
        `<ellipse cx="${center.x.toFixed(1)}" cy="${center.y.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" transform="rotate(${deg.toFixed(1)} ${center.x.toFixed(1)} ${center.y.toFixed(1)})" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="${strokeWidth}"/>`,
      );
      continue;
    }

    const hw = w * 0.5;
    const hd = d * 0.5;
    const yawRad = (-obj.rotation.y * Math.PI) / 180;
    const cosY = Math.cos(yawRad);
    const sinY = Math.sin(yawRad);
    const corners = [
      [-hw, -hd],
      [hw, -hd],
      [hw, hd],
      [-hw, hd],
    ].map(([lx = 0, lz = 0]) => {
      const wx = obj.position.x + lx * cosY - lz * sinY;
      const wz = obj.position.z + lx * sinY + lz * cosY;
      const pt = projectWorldXZ(wx, wz, proj);
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    });

    lines.push(
      `<polygon points="${corners.join(' ')}" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="${strokeWidth}" stroke-linejoin="round"/>`,
    );
  }
  lines.push('</g>');
  if (splines.length > 0) lines.push(...buildMinimapSvgSplines(splines, objects.filter((o) => o.kind === 'terrain'), settings, proj));
  if (scatters.length > 0) lines.push(...buildMinimapSvgScatters(scatters, settings, proj));
  if (settings.includeTacticalMarkers && markers.length > 0) lines.push(...buildMinimapSvgMarkers(markers, settings, proj));
  const visibleTexts = settings.show3dLabels
    ? texts.filter(
        (item) =>
          item.showOnMinimap !== false &&
          (!settings.sliceEnabled || (item.position.y >= settings.minY && item.position.y <= settings.maxY)),
      )
    : [];
  if (visibleTexts.length > 0) {
    lines.push('<g id="scene-texts">');
    for (const item of visibleTexts) {
      const pt = projectWorldXZ(item.position.x, item.position.z, proj);
      const pxSize = Math.max(10, Math.round(item.fontSize * 0.55 * clampScale3d(item.scale.x)));
      const label = escapeXml(item.text.split(/\r?\n/)[0] ?? item.name);
      const strokeAttr =
        item.showOutline !== false && item.outlineColor
          ? ` stroke="${escapeXml(item.outlineColor)}" stroke-width="2" paint-order="stroke"`
          : '';
      lines.push(
        `<text x="${pt.x.toFixed(1)}" y="${pt.y.toFixed(1)}" fill="${escapeXml(item.color)}" font-size="${pxSize}" font-weight="${item.fontWeight === 'normal' ? '400' : '700'}" text-anchor="middle" dominant-baseline="central"${strokeAttr}>${label}</text>`,
      );
    }
    lines.push('</g>');
  }
  lines.push('</svg>');
  return lines.join('\n');
}

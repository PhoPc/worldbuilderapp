import * as THREE from 'three';
import type { SceneObject3d, TerrainPaintBrushState } from '../types';
import { clampScale3d, MIN_UV_TILE_SCALE } from './primitiveGeometry';

export const TERRAIN_PAINT_RES = 512;

export interface TerrainPaintPreset {
  id: 'grass' | 'dirt' | 'sand' | 'rock' | 'snow';
  labelKey:
    | 'level3d.paintGrass'
    | 'level3d.paintDirt'
    | 'level3d.paintSand'
    | 'level3d.paintRock'
    | 'level3d.paintSnow';
  color: string;
}

export const TERRAIN_PAINT_PRESETS: ReadonlyArray<TerrainPaintPreset> = [
  { id: 'grass', labelKey: 'level3d.paintGrass', color: '#4d8b31' },
  { id: 'dirt', labelKey: 'level3d.paintDirt', color: '#8b6343' },
  { id: 'sand', labelKey: 'level3d.paintSand', color: '#d6be8a' },
  { id: 'rock', labelKey: 'level3d.paintRock', color: '#7b818a' },
  { id: 'snow', labelKey: 'level3d.paintSnow', color: '#eef2f6' },
];

export const DEFAULT_TERRAIN_PAINT_BRUSH: TerrainPaintBrushState = {
  color: '#8b6343', erase: false, radius: 3.5, strength: 65, falloff: 55,
};

interface TerrainPaintEntry {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  loadedUrl: string | null;
  loadToken: number;
}

const paintCache = new Map<string, TerrainPaintEntry>();

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3
    ? `${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`
    : clean.padEnd(6, '0').slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (!Number.isFinite(num)) return [139, 99, 67];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function getOrCreateTerrainPaint(terrainId: string): TerrainPaintEntry {
  const existing = paintCache.get(terrainId);
  if (existing) return existing;
  const canvas = document.createElement('canvas');
  canvas.width = TERRAIN_PAINT_RES;
  canvas.height = TERRAIN_PAINT_RES;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Unable to create 2D context for terrain paint layer');
  ctx.clearRect(0, 0, TERRAIN_PAINT_RES, TERRAIN_PAINT_RES);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.flipY = true;
  texture.needsUpdate = true;
  const entry: TerrainPaintEntry = { canvas, ctx, texture, loadedUrl: null, loadToken: 0 };
  paintCache.set(terrainId, entry);
  return entry;
}

export function syncTerrainPaintFromDataUrl(terrainId: string, dataUrl: string | null): void {
  const entry = getOrCreateTerrainPaint(terrainId);
  if (entry.loadedUrl === dataUrl) return;
  entry.loadedUrl = dataUrl;
  const token = (entry.loadToken += 1);
  if (!dataUrl) {
    entry.ctx.clearRect(0, 0, TERRAIN_PAINT_RES, TERRAIN_PAINT_RES);
    entry.texture.needsUpdate = true;
    return;
  }
  const img = new Image();
  img.onload = () => {
    if (entry.loadToken !== token) return;
    entry.ctx.clearRect(0, 0, TERRAIN_PAINT_RES, TERRAIN_PAINT_RES);
    entry.ctx.drawImage(img, 0, 0, TERRAIN_PAINT_RES, TERRAIN_PAINT_RES);
    entry.texture.needsUpdate = true;
  };
  img.src = dataUrl;
}

export function markTerrainPaintCurrent(terrainId: string, dataUrl: string | null): void {
  const entry = paintCache.get(terrainId);
  if (entry) { entry.loadedUrl = dataUrl; entry.loadToken += 1; }
}

export function paintTerrainBrushDab(
  terrainId: string, worldScaleX: number, worldScaleZ: number,
  localX: number, localZ: number, brush: TerrainPaintBrushState, dt: number,
): boolean {
  const { ctx, texture } = getOrCreateTerrainPaint(terrainId);
  const px = (localX + 0.5) * TERRAIN_PAINT_RES;
  const py = (localZ + 0.5) * TERRAIN_PAINT_RES;
  const rx = Math.max(1.5, (Math.max(0.3, brush.radius) / Math.max(0.1, worldScaleX)) * TERRAIN_PAINT_RES);
  const ry = Math.max(1.5, (Math.max(0.3, brush.radius) / Math.max(0.1, worldScaleZ)) * TERRAIN_PAINT_RES);
  const strength = Math.max(0.05, Math.min(1, brush.strength / 100));
  const falloff01 = Math.max(0, Math.min(1, brush.falloff / 100));
  const alpha = Math.min(1, strength * Math.min(1, Math.max(0.12, dt * 16)));
  const innerStop = Math.max(0, Math.min(0.95, 1 - falloff01));

  ctx.save();
  ctx.globalCompositeOperation = brush.erase ? 'destination-out' : 'source-over';
  ctx.translate(px, py);
  ctx.scale(rx, ry);
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  const rgb = brush.erase ? '0,0,0' : hexToRgb(brush.color).join(',');
  grad.addColorStop(0, `rgba(${rgb},${alpha})`);
  grad.addColorStop(innerStop, `rgba(${rgb},${alpha})`);
  grad.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  texture.needsUpdate = true;
  return true;
}

export function exportTerrainPaintDataUrl(terrainId: string): string | null {
  const entry = paintCache.get(terrainId);
  if (!entry) return null;
  const img = entry.ctx.getImageData(0, 0, TERRAIN_PAINT_RES, TERRAIN_PAINT_RES).data;
  for (let i = 3; i < img.length; i += 4) {
    if ((img[i] ?? 0) > 1) return entry.canvas.toDataURL('image/png');
  }
  return null;
}

export function clearTerrainPaint(terrainId: string): void {
  const entry = paintCache.get(terrainId);
  if (!entry) return;
  entry.ctx.clearRect(0, 0, TERRAIN_PAINT_RES, TERRAIN_PAINT_RES);
  entry.loadedUrl = null;
  entry.loadToken += 1;
  entry.texture.needsUpdate = true;
}

export function disposeTerrainPaint(terrainId: string): void {
  const entry = paintCache.get(terrainId);
  if (!entry) return;
  entry.texture.dispose();
  paintCache.delete(terrainId);
}

export function disposeAllTerrainPaints(): void {
  paintCache.forEach((entry) => entry.texture.dispose());
  paintCache.clear();
}

export function applyTerrainPaintShader(
  material: THREE.MeshStandardMaterial,
  paintTexture: THREE.CanvasTexture,
): void {
  material.customProgramCacheKey = () => 'wb-terrain-paint-v1';
  const uniform = { value: paintTexture };
  material.userData.terrainPaintUniform = uniform;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTerrainPaintMap = uniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vTerrainPaintUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTerrainPaintUv = vec2(position.x + 0.5, 0.5 - position.z);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uTerrainPaintMap;\nvarying vec2 vTerrainPaintUv;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
vec4 wbPaint = texture2D(uTerrainPaintMap, clamp(vTerrainPaintUv, 0.0, 1.0));
if (wbPaint.a > 0.001) {
  float wbLuma = clamp(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)) * 1.35 + 0.32, 0.55, 1.25);
  diffuseColor.rgb = mix(diffuseColor.rgb, wbPaint.rgb * wbLuma, wbPaint.a);
}`,
      );
  };
  material.needsUpdate = true;
}

function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function bakeTerrainPaintTexture(
  obj: SceneObject3d,
  baseTexture: THREE.Texture | null,
): Promise<THREE.CanvasTexture | null> {
  if (!obj.terrainPaintDataUrl) return null;
  const paintImg = await loadImageElement(obj.terrainPaintDataUrl);
  if (!paintImg) return null;
  const size = 1024;
  const out = document.createElement('canvas');
  out.width = size;
  out.height = size;
  const ctx = out.getContext('2d');
  if (!ctx) return null;

  const isDefaultTint = obj.colorTint.toLowerCase() === '#ffffff';
  ctx.fillStyle = baseTexture ? obj.colorTint : isDefaultTint ? '#9aa5b4' : obj.colorTint;
  ctx.fillRect(0, 0, size, size);

  const baseImg = baseTexture?.image;
  if (baseImg instanceof HTMLImageElement || baseImg instanceof HTMLCanvasElement) {
    const pat = ctx.createPattern(baseImg, 'repeat');
    if (pat) {
      const tile = Math.max(MIN_UV_TILE_SCALE, obj.uvTileScale || 4);
      const sx = clampScale3d(obj.scale.x);
      const sz = clampScale3d(obj.scale.z);
      pat.setTransform(new DOMMatrix().scale(
        (size / Math.max(0.1, sx / tile)) / Math.max(1, baseImg.width),
        (size / Math.max(0.1, sz / tile)) / Math.max(1, baseImg.height),
      ));
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, size, size);
    }
  }

  const baseData = ctx.getImageData(0, 0, size, size);
  const pCanvas = document.createElement('canvas');
  pCanvas.width = size;
  pCanvas.height = size;
  const pCtx = pCanvas.getContext('2d');
  if (pCtx) {
    pCtx.drawImage(paintImg, 0, 0, size, size);
    const pData = pCtx.getImageData(0, 0, size, size).data;
    const dst = baseData.data;
    for (let i = 0; i < dst.length; i += 4) {
      const a = (pData[i + 3] ?? 0) / 255;
      if (a <= 0.001) continue;
      const luma = Math.max(0.55, Math.min(1.25, ((dst[i] ?? 0) * 0.299 + (dst[i + 1] ?? 0) * 0.587 + (dst[i + 2] ?? 0) * 0.114) / 255 * 1.35 + 0.32));
      dst[i] = Math.min(255, Math.round((dst[i] ?? 0) * (1 - a) + (pData[i] ?? 0) * luma * a));
      dst[i + 1] = Math.min(255, Math.round((dst[i + 1] ?? 0) * (1 - a) + (pData[i + 1] ?? 0) * luma * a));
      dst[i + 2] = Math.min(255, Math.round((dst[i + 2] ?? 0) * (1 - a) + (pData[i + 2] ?? 0) * luma * a));
    }
    ctx.putImageData(baseData, 0, 0);
  }

  const tex = new THREE.CanvasTexture(out);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = true;
  tex.needsUpdate = true;
  return tex;
}

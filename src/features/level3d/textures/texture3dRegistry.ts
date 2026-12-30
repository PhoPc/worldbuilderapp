import * as THREE from 'three';
import type { TextureAsset3d } from '../types';

const TILE_SIZE = 256;
const MAX_CUSTOM_TEXTURE_SIZE = 1024;
const PREVIEW_SIZE = 64;

const textureMap = new Map<string, THREE.Texture>();
const customSourceCanvases = new Map<string, HTMLCanvasElement>();
let builtInAssets: TextureAsset3d[] | null = null;
const builtInIds = new Set(['grass', 'sand', 'brick']);

function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 0xffffffff; };
}

function drawWrapped(size: number, drawFn: (ox: number, oy: number) => void): void {
  for (let ox = -1; ox <= 1; ox += 1) {
    for (let oy = -1; oy <= 1; oy += 1) drawFn(ox * size, oy * size);
  }
}

function configureTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping; texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4; texture.needsUpdate = true;
  return texture;
}

function makePreviewUrl(source: HTMLCanvasElement): string {
  const preview = document.createElement('canvas');
  preview.width = PREVIEW_SIZE; preview.height = PREVIEW_SIZE;
  const ctx = preview.getContext('2d');
  if (ctx) ctx.drawImage(source, 0, 0, PREVIEW_SIZE, PREVIEW_SIZE);
  return preview.toDataURL('image/png');
}

function generateGrassCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = TILE_SIZE;
  canvas.height = TILE_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const rand = createSeededRandom(12031);
  ctx.fillStyle = '#4e7f3a';
  ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);

  for (let i = 0; i < 64; i += 1) {
    const x = rand() * TILE_SIZE;
    const y = rand() * TILE_SIZE;
    const r = 10 + rand() * 24;
    const color = rand() > 0.48 ? 'rgba(104, 152, 66, 0.25)' : 'rgba(54, 92, 38, 0.26)';
    drawWrapped(TILE_SIZE, (ox, oy) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  ctx.lineCap = 'round';
  for (let i = 0; i < 480; i += 1) {
    const x = rand() * TILE_SIZE;
    const y = rand() * TILE_SIZE;
    const h = 5 + rand() * 11;
    const sway = (rand() - 0.5) * 6;
    const pick = rand();
    ctx.strokeStyle =
      pick < 0.35
        ? 'rgba(42, 74, 30, 0.55)'
        : pick < 0.72
          ? 'rgba(116, 168, 68, 0.55)'
          : 'rgba(154, 198, 92, 0.4)';
    ctx.lineWidth = 1 + rand() * 1.3;
    drawWrapped(TILE_SIZE, (ox, oy) => {
      ctx.beginPath();
      ctx.moveTo(x + ox, y + oy);
      ctx.lineTo(x + ox + sway, y + oy - h);
      ctx.stroke();
    });
  }

  return canvas;
}

function generateSandCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = TILE_SIZE;
  canvas.height = TILE_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const rand = createSeededRandom(55109);
  ctx.fillStyle = '#d3b682';
  ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);

  // Seamless sine ripples
  for (let y = 0; y < TILE_SIZE; y += 2) {
    const wave = Math.sin((y / TILE_SIZE) * Math.PI * 10);
    ctx.fillStyle =
      wave > 0
        ? `rgba(244, 224, 180, ${(wave * 0.16).toFixed(3)})`
        : `rgba(156, 122, 72, ${(-wave * 0.14).toFixed(3)})`;
    ctx.fillRect(0, y, TILE_SIZE, 2);
  }

  for (let i = 0; i < 40; i += 1) {
    const x = rand() * TILE_SIZE;
    const y = rand() * TILE_SIZE;
    const rx = 18 + rand() * 30;
    const ry = 6 + rand() * 12;
    const color = rand() > 0.5 ? 'rgba(235, 212, 165, 0.18)' : 'rgba(150, 118, 68, 0.14)';
    drawWrapped(TILE_SIZE, (ox, oy) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x + ox, y + oy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  for (let i = 0; i < 1600; i += 1) {
    const x = rand() * TILE_SIZE;
    const y = rand() * TILE_SIZE;
    const s = 1 + rand() * 1.4;
    ctx.fillStyle =
      rand() > 0.5 ? 'rgba(255, 245, 218, 0.3)' : 'rgba(130, 98, 54, 0.24)';
    ctx.fillRect(x, y, s, s);
  }

  return canvas;
}

function generateBrickCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = TILE_SIZE;
  canvas.height = TILE_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const rand = createSeededRandom(88412);
  // Mortar bed
  ctx.fillStyle = '#c4bdb2';
  ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);

  const rows = 8;
  const cols = 4;
  const brickH = TILE_SIZE / rows;
  const brickW = TILE_SIZE / cols;
  const mortar = 3;

  for (let r = 0; r < rows; r += 1) {
    const offset = r % 2 === 1 ? brickW * 0.5 : 0;
    for (let c = -1; c <= cols; c += 1) {
      const x = c * brickW + offset + mortar * 0.5;
      const y = r * brickH + mortar * 0.5;
      const w = brickW - mortar;
      const h = brickH - mortar;

      const shade = Math.floor((rand() - 0.5) * 32);
      const red = Math.max(100, Math.min(205, 162 + shade));
      const green = Math.max(48, Math.min(115, 76 + Math.floor(shade * 0.6)));
      const blue = Math.max(40, Math.min(95, 62 + Math.floor(shade * 0.5)));

      ctx.fillStyle = `rgb(${red}, ${green}, ${blue})`;
      ctx.fillRect(x, y, w, h);

      // Subtle bevel highlight & shadow
      ctx.fillStyle = 'rgba(255, 232, 210, 0.14)';
      ctx.fillRect(x, y, w, 2);
      ctx.fillStyle = 'rgba(40, 18, 12, 0.18)';
      ctx.fillRect(x, y + h - 2, w, 2);

      // Fine mineral speckle
      for (let s = 0; s < 14; s += 1) {
        ctx.fillStyle =
          rand() > 0.5 ? 'rgba(255, 235, 220, 0.12)' : 'rgba(35, 16, 12, 0.14)';
        ctx.fillRect(x + rand() * w, y + rand() * h, 2, 2);
      }
    }
  }

  return canvas;
}

function ensureBuiltIns(): TextureAsset3d[] {
  if (builtInAssets) return builtInAssets;
  const grass = generateGrassCanvas();
  const sand = generateSandCanvas();
  const brick = generateBrickCanvas();

  textureMap.set('grass', configureTexture(grass));
  textureMap.set('sand', configureTexture(sand));
  textureMap.set('brick', configureTexture(brick));

  builtInAssets = [
    { id: 'grass', name: 'Grass', previewUrl: makePreviewUrl(grass), builtIn: true },
    { id: 'sand', name: 'Sand', previewUrl: makePreviewUrl(sand), builtIn: true },
    { id: 'brick', name: 'Brick', previewUrl: makePreviewUrl(brick), builtIn: true },
  ];
  return builtInAssets;
}

export function getBuiltIn3dTextures(): TextureAsset3d[] {
  return [...ensureBuiltIns()];
}

export function get3dTexture(id: string | null): THREE.Texture | null {
  if (!id) return null;
  ensureBuiltIns();
  return textureMap.get(id) ?? null;
}

function loadImageElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to load texture image'));
    el.src = url;
  });
}

export async function registerCustom3dTextureFromFile(file: File): Promise<TextureAsset3d> {
  if (!file.type.startsWith('image/')) throw new Error('Unsupported 3D texture file type');
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const natW = img.naturalWidth || img.width;
    const natH = img.naturalHeight || img.height;
    const ratio = Math.min(1, MAX_CUSTOM_TEXTURE_SIZE / Math.max(natW, natH, 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(natW * ratio));
    canvas.height = Math.max(1, Math.round(natH * ratio));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Unable to create 2D context for 3D texture');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const id = `tex3d-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    textureMap.set(id, configureTexture(canvas));
    customSourceCanvases.set(id, canvas);
    return { id, name: file.name, previewUrl: makePreviewUrl(canvas), builtIn: false };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function disposeCustom3dTexture(id: string): void {
  if (builtInIds.has(id)) return;
  textureMap.get(id)?.dispose();
  textureMap.delete(id);
  customSourceCanvases.delete(id);
}

export function disposeAllCustom3dTextures(): void {
  for (const [id, texture] of textureMap.entries()) {
    if (!builtInIds.has(id)) { texture.dispose(); textureMap.delete(id); }
  }
  customSourceCanvases.clear();
}

export function getCustom3dTextureBlob(id: string): Promise<Blob | null> {
  const canvas = customSourceCanvases.get(id);
  return canvas ? new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png')) : Promise.resolve(null);
}

export async function restoreCustom3dTextureFromBlob(id: string, name: string, blob: Blob): Promise<TextureAsset3d> {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await loadImageElement(objectUrl);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, img.naturalWidth || img.width);
    canvas.height = Math.max(1, img.naturalHeight || img.height);
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    textureMap.set(id, configureTexture(canvas));
    customSourceCanvases.set(id, canvas);
    return { id, name, previewUrl: makePreviewUrl(canvas), builtIn: false };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

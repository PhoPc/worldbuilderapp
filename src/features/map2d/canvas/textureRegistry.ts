import type { BrushTextureItem } from '../types';

const TILE_SIZE = 128;
const MAX_CUSTOM_TEXTURE_SIZE = 512;
const textureCanvases = new Map<string, HTMLCanvasElement>();
const builtInTextureIds = new Set(['grass', 'rock']);
let builtInItems: BrushTextureItem[] | null = null;

function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

function drawWrapped(
  size: number,
  drawFn: (offsetX: number, offsetY: number) => void,
): void {
  for (let ox = -1; ox <= 1; ox += 1) {
    for (let oy = -1; oy <= 1; oy += 1) {
      drawFn(ox * size, oy * size);
    }
  }
}

function generateGrassTile(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = TILE_SIZE;
  canvas.height = TILE_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const rand = createSeededRandom(4219);
  ctx.fillStyle = '#4e7f3a';
  ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);

  // Soft mossy patches
  for (let i = 0; i < 42; i += 1) {
    const x = rand() * TILE_SIZE;
    const y = rand() * TILE_SIZE;
    const r = 6 + rand() * 14;
    const color = rand() > 0.48 ? 'rgba(104, 152, 66, 0.28)' : 'rgba(54, 92, 38, 0.26)';
    drawWrapped(TILE_SIZE, (ox, oy) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // Fine blades
  ctx.lineCap = 'round';
  for (let i = 0; i < 240; i += 1) {
    const x = rand() * TILE_SIZE;
    const y = rand() * TILE_SIZE;
    const h = 4 + rand() * 8;
    const sway = (rand() - 0.5) * 5;
    const pick = rand();
    const color =
      pick < 0.35
        ? 'rgba(42, 74, 30, 0.65)'
        : pick < 0.72
          ? 'rgba(116, 168, 68, 0.6)'
          : 'rgba(154, 198, 92, 0.45)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.8 + rand() * 1.1;
    drawWrapped(TILE_SIZE, (ox, oy) => {
      ctx.beginPath();
      ctx.moveTo(x + ox, y + oy);
      ctx.lineTo(x + ox + sway, y + oy - h);
      ctx.stroke();
    });
  }

  return canvas;
}

function generateRockTile(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = TILE_SIZE;
  canvas.height = TILE_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const rand = createSeededRandom(9873);
  ctx.fillStyle = '#6f757e';
  ctx.fillRect(0, 0, TILE_SIZE, TILE_SIZE);

  // Layered stone facets
  for (let i = 0; i < 48; i += 1) {
    const cx = rand() * TILE_SIZE;
    const cy = rand() * TILE_SIZE;
    const sides = 5 + Math.floor(rand() * 3);
    const radius = 8 + rand() * 16;
    const shade = 82 + Math.floor(rand() * 58);
    const color = `rgba(${shade}, ${shade + 2}, ${shade + 6}, 0.35)`;
    const points: Array<{ x: number; y: number }> = [];
    for (let s = 0; s < sides; s += 1) {
      const angle = (Math.PI * 2 * s) / sides + (rand() - 0.5) * 0.4;
      const dist = radius * (0.72 + rand() * 0.35);
      points.push({ x: Math.cos(angle) * dist, y: Math.sin(angle) * dist });
    }
    drawWrapped(TILE_SIZE, (ox, oy) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(cx + ox + pt.x, cy + oy + pt.y);
        else ctx.lineTo(cx + ox + pt.x, cy + oy + pt.y);
      });
      ctx.closePath();
      ctx.fill();
    });
  }

  // Subtle crevices
  for (let i = 0; i < 24; i += 1) {
    const x = rand() * TILE_SIZE;
    const y = rand() * TILE_SIZE;
    const dx = (rand() - 0.5) * 26;
    const dy = (rand() - 0.5) * 18;
    ctx.strokeStyle = 'rgba(42, 46, 52, 0.38)';
    ctx.lineWidth = 0.8 + rand() * 1.1;
    drawWrapped(TILE_SIZE, (ox, oy) => {
      ctx.beginPath();
      ctx.moveTo(x + ox, y + oy);
      ctx.lineTo(x + ox + dx * 0.5, y + oy + dy * 0.4 + 2);
      ctx.lineTo(x + ox + dx, y + oy + dy);
      ctx.stroke();
    });
  }

  // Mineral grain speckles
  for (let i = 0; i < 220; i += 1) {
    const x = rand() * TILE_SIZE;
    const y = rand() * TILE_SIZE;
    const size = 1 + rand() * 1.8;
    ctx.fillStyle =
      rand() > 0.5 ? 'rgba(220, 226, 234, 0.24)' : 'rgba(34, 38, 44, 0.28)';
    ctx.fillRect(x, y, size, size);
  }

  return canvas;
}

function makePreviewUrl(source: HTMLCanvasElement): string {
  const preview = document.createElement('canvas');
  preview.width = 64;
  preview.height = 64;
  const ctx = preview.getContext('2d');
  if (ctx) {
    ctx.drawImage(source, 0, 0, 64, 64);
  }
  return preview.toDataURL('image/png');
}

function ensureBuiltIns(): BrushTextureItem[] {
  if (builtInItems) return builtInItems;
  const grass = generateGrassTile();
  const rock = generateRockTile();
  textureCanvases.set('grass', grass);
  textureCanvases.set('rock', rock);
  builtInItems = [
    {
      id: 'grass',
      name: 'grass.png',
      previewUrl: makePreviewUrl(grass),
      builtIn: true,
    },
    {
      id: 'rock',
      name: 'rock.png',
      previewUrl: makePreviewUrl(rock),
      builtIn: true,
    },
  ];
  return builtInItems;
}

export function getBuiltInTextures(): BrushTextureItem[] {
  return [...ensureBuiltIns()];
}

export function getTextureCanvas(id: string): HTMLCanvasElement | null {
  ensureBuiltIns();
  return textureCanvases.get(id) ?? null;
}

export function clearCustomTextures(): void {
  ensureBuiltIns();
  for (const id of Array.from(textureCanvases.keys())) {
    if (!builtInTextureIds.has(id)) textureCanvases.delete(id);
  }
}

export async function restoreCustomTextureFromBlob(
  id: string,
  name: string,
  blob: Blob,
): Promise<BrushTextureItem> {
  ensureBuiltIns();
  const file = new File([blob], name, { type: blob.type || 'image/png' });
  const source = await decodeImageSource(file);
  try {
    const tile = document.createElement('canvas');
    tile.width = Math.max(1, Math.round(source.width));
    tile.height = Math.max(1, Math.round(source.height));
    const ctx = tile.getContext('2d');
    if (ctx) source.draw(ctx, tile.width, tile.height);
    textureCanvases.set(id, tile);
    return { id, name, previewUrl: makePreviewUrl(tile), builtIn: false };
  } finally {
    source.close();
  }
}

async function decodeImageSource(
  file: File,
): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; close: () => void }> {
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
      el.onerror = () => reject(new Error('Failed to load texture image'));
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

export async function registerCustomTextureFromFile(file: File): Promise<BrushTextureItem> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Unsupported texture file type');
  }
  const source = await decodeImageSource(file);
  try {
    const scale = Math.min(1, MAX_CUSTOM_TEXTURE_SIZE / Math.max(source.width, source.height, 1));
    const targetW = Math.max(1, Math.round(source.width * scale));
    const targetH = Math.max(1, Math.round(source.height * scale));
    const tile = document.createElement('canvas');
    tile.width = targetW;
    tile.height = targetH;
    const ctx = tile.getContext('2d');
    if (!ctx) throw new Error('Unable to create 2D context for texture');
    source.draw(ctx, targetW, targetH);

    const id = `tex-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    textureCanvases.set(id, tile);

    return {
      id,
      name: file.name,
      previewUrl: makePreviewUrl(tile),
      builtIn: false,
    };
  } finally {
    source.close();
  }
}

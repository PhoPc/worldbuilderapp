import type { StampAssetItem } from '../types';

const MAX_STAMP_DIMENSION = 1024;
const stampCanvases = new Map<string, HTMLCanvasElement>();
const builtInStampIds = new Set(['house', 'forge', 'factory']);
let builtInItems: StampAssetItem[] | null = null;

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

function makePreviewUrl(source: HTMLCanvasElement): string {
  const preview = createCanvas(64, 64);
  const ctx = preview.getContext('2d');
  if (ctx) {
    const scale = Math.min(56 / source.width, 56 / source.height);
    const drawW = source.width * scale;
    const drawH = source.height * scale;
    ctx.drawImage(source, (64 - drawW) / 2, (64 - drawH) / 2, drawW, drawH);
  }
  return preview.toDataURL('image/png');
}

function createHouseStamp(): HTMLCanvasElement {
  const c = createCanvas(128, 128);
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#2d1f14';
  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(66, 108, 40, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  // Walls
  ctx.fillStyle = '#e8dcc4';
  ctx.fillRect(30, 56, 68, 48);
  ctx.strokeRect(30, 56, 68, 48);
  // Roof
  ctx.fillStyle = '#a34031';
  ctx.beginPath();
  ctx.moveTo(20, 60);
  ctx.lineTo(64, 22);
  ctx.lineTo(108, 60);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Door & windows
  ctx.fillStyle = '#6e4425';
  ctx.fillRect(56, 74, 16, 30);
  ctx.strokeRect(56, 74, 16, 30);
  ctx.fillStyle = '#f2c15a';
  ctx.fillRect(38, 68, 12, 12);
  ctx.strokeRect(38, 68, 12, 12);
  ctx.fillRect(78, 68, 12, 12);
  ctx.strokeRect(78, 68, 12, 12);
  return c;
}

function createForgeStamp(): HTMLCanvasElement {
  const c = createCanvas(128, 128);
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#1f2329';
  ctx.fillStyle = 'rgba(0,0,0,0.24)';
  ctx.beginPath();
  ctx.ellipse(64, 106, 44, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  // Base & anvil
  ctx.fillStyle = '#5c636e';
  ctx.fillRect(32, 86, 64, 16);
  ctx.strokeRect(32, 86, 64, 16);
  ctx.fillStyle = '#3f454f';
  ctx.beginPath();
  ctx.moveTo(24, 58);
  ctx.lineTo(96, 58);
  ctx.lineTo(110, 66);
  ctx.lineTo(84, 72);
  ctx.lineTo(80, 86);
  ctx.lineTo(48, 86);
  ctx.lineTo(44, 72);
  ctx.lineTo(24, 66);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Flame glow
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.moveTo(64, 18);
  ctx.quadraticCurveTo(84, 34, 74, 50);
  ctx.quadraticCurveTo(64, 42, 54, 50);
  ctx.quadraticCurveTo(44, 34, 64, 18);
  ctx.fill();
  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.arc(64, 40, 6, 0, Math.PI * 2);
  ctx.fill();
  return c;
}

function createFactoryStamp(): HTMLCanvasElement {
  const c = createCanvas(128, 128);
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#1f2329';
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(64, 108, 46, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  // Chimney
  ctx.fillStyle = '#82433b';
  ctx.fillRect(84, 24, 18, 60);
  ctx.strokeRect(84, 24, 18, 60);
  // Smoke puffs
  ctx.fillStyle = 'rgba(203, 213, 225, 0.85)';
  ctx.beginPath();
  ctx.arc(96, 16, 8, 0, Math.PI * 2);
  ctx.arc(108, 12, 6, 0, Math.PI * 2);
  ctx.fill();
  // Sawtooth body
  ctx.fillStyle = '#6b7280';
  ctx.beginPath();
  ctx.moveTo(20, 104);
  ctx.lineTo(20, 60);
  ctx.lineTo(44, 48);
  ctx.lineTo(44, 62);
  ctx.lineTo(68, 48);
  ctx.lineTo(68, 62);
  ctx.lineTo(106, 62);
  ctx.lineTo(106, 104);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Windows
  ctx.fillStyle = '#fbbf24';
  for (let i = 0; i < 3; i += 1) {
    ctx.fillRect(30 + i * 24, 76, 12, 16);
    ctx.strokeRect(30 + i * 24, 76, 12, 16);
  }
  return c;
}

function ensureBuiltIns(): StampAssetItem[] {
  if (builtInItems) return builtInItems;
  const defs: ReadonlyArray<{ id: string; name: string; canvas: HTMLCanvasElement }> = [
    { id: 'house', name: 'house.png', canvas: createHouseStamp() },
    { id: 'forge', name: 'forge.png', canvas: createForgeStamp() },
    { id: 'factory', name: 'factory.png', canvas: createFactoryStamp() },
  ];
  builtInItems = defs.map((def) => {
    stampCanvases.set(def.id, def.canvas);
    return {
      id: def.id,
      name: def.name,
      previewUrl: makePreviewUrl(def.canvas),
      naturalWidth: def.canvas.width,
      naturalHeight: def.canvas.height,
      builtIn: true,
    };
  });
  return builtInItems;
}

export function getBuiltInStamps(): StampAssetItem[] {
  return [...ensureBuiltIns()];
}

export function getStampCanvas(id: string): HTMLCanvasElement | null {
  ensureBuiltIns();
  return stampCanvases.get(id) ?? null;
}

export function clearCustomStamps(): void {
  ensureBuiltIns();
  for (const id of Array.from(stampCanvases.keys())) {
    if (!builtInStampIds.has(id)) stampCanvases.delete(id);
  }
}

export async function restoreCustomStampFromBlob(
  id: string,
  name: string,
  blob: Blob,
): Promise<StampAssetItem> {
  ensureBuiltIns();
  const file = new File([blob], name, { type: blob.type || 'image/png' });
  const source = await decodeStampFile(file);
  try {
    const canvas = createCanvas(source.width, source.height);
    const ctx = canvas.getContext('2d');
    if (ctx) source.draw(ctx, canvas.width, canvas.height);
    stampCanvases.set(id, canvas);
    return { id, name, previewUrl: makePreviewUrl(canvas), naturalWidth: canvas.width, naturalHeight: canvas.height, builtIn: false };
  } finally {
    source.close();
  }
}

async function decodeStampFile(file: File): Promise<{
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
      el.onerror = () => reject(new Error('Failed to load stamp image'));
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

export async function registerCustomStampsFromFiles(
  files: readonly File[],
): Promise<StampAssetItem[]> {
  const results: StampAssetItem[] = [];
  for (const file of files) {
    if (!file.type.startsWith('image/')) continue;
    const source = await decodeStampFile(file);
    try {
      const scale = Math.min(1, MAX_STAMP_DIMENSION / Math.max(source.width, source.height, 1));
      const w = Math.max(1, Math.round(source.width * scale));
      const h = Math.max(1, Math.round(source.height * scale));
      const canvas = createCanvas(w, h);
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      source.draw(ctx, w, h);

      const id = `stamp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      stampCanvases.set(id, canvas);
      results.push({
        id,
        name: file.name,
        previewUrl: makePreviewUrl(canvas),
        naturalWidth: w,
        naturalHeight: h,
        builtIn: false,
      });
    } finally {
      source.close();
    }
  }
  if (results.length === 0) {
    throw new Error('No valid stamp images loaded');
  }
  return results;
}

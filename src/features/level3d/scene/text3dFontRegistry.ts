import type { FontAsset3d } from '../types';

export const DEFAULT_3D_FONT_FAMILY = 'Inter, ui-sans-serif, system-ui, sans-serif';

export const BUILT_IN_3D_FONTS: ReadonlyArray<FontAsset3d> = [
  { id: 'sans', label: 'Inter (Sans)', family: DEFAULT_3D_FONT_FAMILY, builtIn: true },
  { id: 'serif', label: 'Georgia (Serif)', family: 'Georgia, "Times New Roman", serif', builtIn: true },
  { id: 'display', label: 'Cinzel (Display)', family: 'Cinzel, "Palatino Linotype", Georgia, serif', builtIn: true },
  { id: 'mono', label: 'JetBrains Mono', family: '"JetBrains Mono", ui-monospace, Consolas, monospace', builtIn: true },
  { id: 'condensed', label: 'Impact (Condensed)', family: 'Impact, "Arial Narrow", sans-serif', builtIn: true },
];

interface CustomFontRecord {
  asset: FontAsset3d;
  fontFace: FontFace;
  buffer: ArrayBuffer;
  ext: 'ttf' | 'otf' | 'woff2';
}

const customFontRecords = new Map<string, CustomFontRecord>();

export function getBuiltIn3dFonts(): FontAsset3d[] {
  return BUILT_IN_3D_FONTS.map((f) => ({ ...f }));
}

function getFontExtension(fileName: string): 'ttf' | 'otf' | 'woff2' {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.otf')) return 'otf';
  if (lower.endsWith('.woff2')) return 'woff2';
  if (lower.endsWith('.ttf')) return 'ttf';
  throw new Error('Unsupported font file extension');
}

function sanitizeFontLabel(fileName: string): string {
  const base = fileName.replace(/\.(ttf|otf|woff2)$/i, '').replace(/[-_]+/g, ' ').trim();
  return base || 'Custom Font';
}

function sanitizeFontFamilyName(label: string, id: string): string {
  const clean = label.replace(/[^a-zA-Z0-9 ]/g, '').trim() || 'CustomFont';
  return `WB3D_${clean.replace(/\s+/g, '_')}_${id.slice(-4)}`;
}

export async function loadCustom3dFontFromFile(file: File): Promise<FontAsset3d> {
  const ext = getFontExtension(file.name);
  const buffer = await file.arrayBuffer();
  const id = `font3d-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const label = sanitizeFontLabel(file.name);
  const family = sanitizeFontFamilyName(label, id);
  return registerFontBuffer(id, label, family, file.name, ext, buffer);
}

export async function restoreCustom3dFontFromBuffer(
  id: string,
  label: string,
  family: string,
  fileName: string,
  buffer: ArrayBuffer,
): Promise<FontAsset3d> {
  const ext = getFontExtension(fileName);
  return registerFontBuffer(id, label, family, fileName, ext, buffer);
}

async function registerFontBuffer(
  id: string,
  label: string,
  family: string,
  fileName: string,
  ext: 'ttf' | 'otf' | 'woff2',
  buffer: ArrayBuffer,
): Promise<FontAsset3d> {
  const copy = buffer.slice(0);
  const face = new FontFace(family, copy);
  const loaded = await face.load();
  document.fonts.add(loaded);

  const asset: FontAsset3d = {
    id,
    label,
    family,
    builtIn: false,
    fileName,
  };
  customFontRecords.set(id, { asset, fontFace: loaded, buffer: copy, ext });
  return asset;
}

export function getCustom3dFontBinary(
  id: string,
): { buffer: ArrayBuffer; ext: 'ttf' | 'otf' | 'woff2' } | null {
  const rec = customFontRecords.get(id);
  if (!rec) return null;
  return { buffer: rec.buffer, ext: rec.ext };
}

export function disposeAllCustom3dFonts(): void {
  for (const rec of customFontRecords.values()) {
    try {
      document.fonts.delete(rec.fontFace);
    } catch {
      // Ignore if font face was already removed
    }
  }
  customFontRecords.clear();
}

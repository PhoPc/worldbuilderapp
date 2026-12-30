import type { Map2dFontItem } from '../types';

const BUILT_IN_FONTS: readonly Map2dFontItem[] = [
  { family: 'Georgia', label: 'Georgia', builtIn: true },
  { family: 'Inter', label: 'Inter', builtIn: true },
  { family: 'Cinzel', label: 'Cinzel', builtIn: true },
  { family: 'Garamond', label: 'Garamond', builtIn: true },
  { family: 'Trebuchet MS', label: 'Trebuchet MS', builtIn: true },
];

const SUPPORTED_EXTENSIONS = ['.ttf', '.otf', '.woff2'] as const;
const builtInSet = new Set<string>(BUILT_IN_FONTS.map((item) => item.family.toLowerCase()));
const loadedFamilies = new Set<string>(builtInSet);
const customFontBinaries = new Map<string, { label: string; ext: string; buffer: ArrayBuffer }>();

export function getBuiltInFonts(): Map2dFontItem[] {
  return [...BUILT_IN_FONTS];
}

function getExtension(fileName: string): string {
  const lower = fileName.toLowerCase();
  return SUPPORTED_EXTENSIONS.find((ext) => lower.endsWith(ext)) ?? '.ttf';
}

function stripExtension(fileName: string): string {
  return fileName.replace(/\.(ttf|otf|woff2)$/i, '');
}

function sanitizeFontLabel(raw: string): string {
  const cleaned = raw.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned || 'Custom Font';
}

function createUniqueFamily(baseLabel: string): string {
  const safeBase = baseLabel.replace(/[^a-zA-Z0-9\s-]/g, '').trim() || 'CustomFont';
  let candidate = safeBase;
  let suffix = 2;
  while (loadedFamilies.has(candidate.toLowerCase())) {
    candidate = `${safeBase} ${suffix}`;
    suffix += 1;
  }
  loadedFamilies.add(candidate.toLowerCase());
  return candidate;
}

export async function loadCustomFontFromFile(file: File): Promise<Map2dFontItem> {
  const lowerName = file.name.toLowerCase();
  if (!SUPPORTED_EXTENSIONS.some((ext) => lowerName.endsWith(ext))) {
    throw new Error('Unsupported font extension');
  }

  const label = sanitizeFontLabel(stripExtension(file.name));
  const family = createUniqueFamily(label);
  const ext = getExtension(file.name);
  const buffer = await file.arrayBuffer();
  const face = new FontFace(family, buffer.slice(0));
  await face.load();
  document.fonts.add(face);
  customFontBinaries.set(family, { label: family, ext, buffer });

  return { family, label: family, builtIn: false };
}

export function getCustomFontBinary(
  family: string,
): { label: string; ext: string; buffer: ArrayBuffer } | null {
  return customFontBinaries.get(family) ?? null;
}

export function clearCustomFonts(): void {
  customFontBinaries.clear();
  loadedFamilies.clear();
  for (const name of builtInSet) loadedFamilies.add(name);
}

export async function restoreCustomFontFromBuffer(
  family: string,
  label: string,
  ext: string,
  buffer: ArrayBuffer,
): Promise<Map2dFontItem> {
  const face = new FontFace(family, buffer.slice(0));
  await face.load();
  document.fonts.add(face);
  loadedFamilies.add(family.toLowerCase());
  customFontBinaries.set(family, { label, ext, buffer });
  return { family, label, builtIn: false };
}

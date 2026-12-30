import {
  clearCustomBrushes,
  getCustomBrushMaskCanvas,
  restoreCustomBrushFromBlob,
} from '../canvas/customBrushRegistry';
import {
  clearCustomFonts,
  getBuiltInFonts,
  getCustomFontBinary,
  restoreCustomFontFromBuffer,
} from '../canvas/fontRegistry';
import {
  ensureRasterCanvas,
  getRasterCanvas,
  resetRasterRegistry,
} from '../canvas/rasterRegistry';
import {
  clearCustomStamps,
  getBuiltInStamps,
  getStampCanvas,
  restoreCustomStampFromBlob,
} from '../canvas/stampRegistry';
import {
  clearCustomTextures,
  getBuiltInTextures,
  getTextureCanvas,
  restoreCustomTextureFromBlob,
} from '../canvas/textureRegistry';
import {
  createProjectZip,
  openProjectZip,
  PROJECT_SCHEMA_VERSION,
  readZipArrayBuffer,
  readZipBlob,
  type ArchiveEntry,
  type ProjectManifestBase,
} from '../../../shared/storage/projectArchive';
import { useMap2dStore } from '../store/useMap2dStore';
import type {
  BrushTip,
  EraserStyle,
  FillMode,
  Map2dLayerItem,
  Map2dObjectNode,
} from '../types';

interface Map2dManifest extends ProjectManifestBase {
  projectType: 'map2d';
  width: number;
  height: number;
  layers: Map2dLayerItem[];
  activeLayerId: string;
  objectNodes: Map2dObjectNode[];
  toolState: {
    brushTip: BrushTip;
    brushOpacity: number;
    brushSize: number;
    eraserStyle: EraserStyle;
    eraserOpacity: number;
    eraserSize: number;
    fillMode: FillMode;
    fillOpacity: number;
    bucketTolerance: number;
    selectedColorHex: string;
    selectedTextureId: string;
    selectedCustomBrushId: string | null;
    selectedStampId: string;
    writeFont: string;
    writeOpacity: number;
    writeSize: number;
  };
  customStamps: Array<{ id: string; name: string }>;
  customTextures: Array<{ id: string; name: string }>;
  customBrushes: Array<{ id: string; name: string }>;
  customFonts: Array<{ family: string; label: string; ext: string }>;
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
}

export async function serializeMap2dProject(): Promise<{
  blob: Blob;
  projectId: string;
  projectName: string;
  width: number;
  height: number;
}> {
  const s = useMap2dStore.getState();
  const entries: ArchiveEntry[] = [];

  for (const layer of s.layers) {
    if (layer.kind !== 'raster') continue;
    const canvas = getRasterCanvas(layer.id);
    if (!canvas) continue;
    const png = await canvasToPngBlob(canvas);
    if (png) entries.push({ path: `layers/${layer.id}.png`, data: png });
  }

  const customStamps: Map2dManifest['customStamps'] = [];
  for (const item of s.stamps) {
    if (item.builtIn) continue;
    const canvas = getStampCanvas(item.id);
    if (!canvas) continue;
    const png = await canvasToPngBlob(canvas);
    if (png) {
      entries.push({ path: `assets/stamps/${item.id}.png`, data: png });
      customStamps.push({ id: item.id, name: item.name });
    }
  }

  const customTextures: Map2dManifest['customTextures'] = [];
  for (const item of s.textures) {
    if (item.builtIn) continue;
    const canvas = getTextureCanvas(item.id);
    if (!canvas) continue;
    const png = await canvasToPngBlob(canvas);
    if (png) {
      entries.push({ path: `assets/textures/${item.id}.png`, data: png });
      customTextures.push({ id: item.id, name: item.name });
    }
  }

  const customBrushes: Map2dManifest['customBrushes'] = [];
  for (const item of s.customBrushes) {
    const mask = getCustomBrushMaskCanvas(item.id);
    if (!mask) continue;
    const png = await canvasToPngBlob(mask);
    if (png) {
      entries.push({ path: `assets/brushes/${item.id}.png`, data: png });
      customBrushes.push({ id: item.id, name: item.name });
    }
  }

  const customFonts: Map2dManifest['customFonts'] = [];
  for (const item of s.fonts) {
    if (item.builtIn) continue;
    const bin = getCustomFontBinary(item.family);
    if (!bin) continue;
    entries.push({ path: `assets/fonts/${item.family}${bin.ext}`, data: bin.buffer });
    customFonts.push({ family: item.family, label: item.label, ext: bin.ext });
  }

  const manifest: Map2dManifest = {
    schemaVersion: PROJECT_SCHEMA_VERSION,
    projectType: 'map2d',
    projectId: s.projectId,
    projectName: s.projectName,
    savedAt: new Date().toISOString(),
    width: s.width,
    height: s.height,
    layers: s.layers,
    activeLayerId: s.activeLayerId,
    objectNodes: s.objectNodes,
    toolState: {
      brushTip: s.brushTip,
      brushOpacity: s.brushOpacity,
      brushSize: s.brushSize,
      eraserStyle: s.eraserStyle,
      eraserOpacity: s.eraserOpacity,
      eraserSize: s.eraserSize,
      fillMode: s.fillMode,
      fillOpacity: s.fillOpacity,
      bucketTolerance: s.bucketTolerance,
      selectedColorHex: s.selectedColorHex,
      selectedTextureId: s.selectedTextureId,
      selectedCustomBrushId: s.selectedCustomBrushId,
      selectedStampId: s.selectedStampId,
      writeFont: s.writeFont,
      writeOpacity: s.writeOpacity,
      writeSize: s.writeSize,
    },
    customStamps,
    customTextures,
    customBrushes,
    customFonts,
  };

  const blob = await createProjectZip(manifest, entries);
  return { blob, projectId: s.projectId, projectName: s.projectName, width: s.width, height: s.height };
}

async function drawBlobToCanvas(blob: Blob, canvas: HTMLCanvasElement): Promise<void> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode layer PNG'));
      el.src = url;
    });
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function deserializeMap2dProject(blob: Blob): Promise<{
  projectId: string;
  projectName: string;
  width: number;
  height: number;
}> {
  const { zip, manifest } = await openProjectZip<Map2dManifest>(blob, 'map2d');

  clearCustomStamps();
  clearCustomTextures();
  clearCustomBrushes();
  clearCustomFonts();

  const restoredStamps = [...getBuiltInStamps()];
  for (const meta of manifest.customStamps ?? []) {
    const fileBlob = await readZipBlob(zip, `assets/stamps/${meta.id}.png`);
    if (fileBlob) restoredStamps.push(await restoreCustomStampFromBlob(meta.id, meta.name, fileBlob));
  }

  const restoredTextures = [...getBuiltInTextures()];
  for (const meta of manifest.customTextures ?? []) {
    const fileBlob = await readZipBlob(zip, `assets/textures/${meta.id}.png`);
    if (fileBlob) restoredTextures.push(await restoreCustomTextureFromBlob(meta.id, meta.name, fileBlob));
  }

  const restoredBrushes = [];
  for (const meta of manifest.customBrushes ?? []) {
    const fileBlob = await readZipBlob(zip, `assets/brushes/${meta.id}.png`);
    if (fileBlob) restoredBrushes.push(await restoreCustomBrushFromBlob(meta.id, meta.name, fileBlob));
  }

  const restoredFonts = [...getBuiltInFonts()];
  for (const meta of manifest.customFonts ?? []) {
    const buffer = await readZipArrayBuffer(zip, `assets/fonts/${meta.family}${meta.ext}`);
    if (buffer) {
      try {
        restoredFonts.push(await restoreCustomFontFromBuffer(meta.family, meta.label, meta.ext, buffer));
      } catch {
        // Skip corrupt optional font gracefully
      }
    }
  }

  const rasterIds = manifest.layers.filter((l) => l.kind === 'raster').map((l) => l.id);
  resetRasterRegistry(manifest.width, manifest.height, rasterIds);
  for (const layerId of rasterIds) {
    const png = await readZipBlob(zip, `layers/${layerId}.png`);
    if (png) await drawBlobToCanvas(png, ensureRasterCanvas(layerId));
  }

  useMap2dStore.getState().hydrateProject({
    projectId: manifest.projectId,
    projectName: manifest.projectName,
    width: manifest.width,
    height: manifest.height,
    layers: manifest.layers,
    activeLayerId: manifest.activeLayerId,
    objectNodes: manifest.objectNodes ?? [],
    stamps: restoredStamps,
    textures: restoredTextures,
    customBrushes: restoredBrushes,
    fonts: restoredFonts,
    toolState: manifest.toolState,
  });

  return {
    projectId: manifest.projectId,
    projectName: manifest.projectName,
    width: manifest.width,
    height: manifest.height,
  };
}

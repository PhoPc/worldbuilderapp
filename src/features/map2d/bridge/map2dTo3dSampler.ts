import {
  BRIDGE_TERRAIN_PAINT_SIZE,
  BRIDGE_TERRAIN_RESOLUTION,
  type Map2dTo3dHeightmapData,
  type Map2dTo3dMode,
  type Map2dTo3dPayload,
  type WallDetectionRule,
} from '../../../shared/bridge/mapTo3dBridgeTypes';
import { compositeMapLayers } from '../export/exportEngine';
import type { Map2dLayerItem, Map2dObjectNode } from '../types';
import {
  findSafeWallGridResolution,
  sampleWallsFromCanvas,
  WALL_GRID_PRESETS,
  type SampledWallsResult,
  type WallPreviewRect,
} from './wallGreedyMerger';

export { findSafeWallGridResolution, sampleWallsFromCanvas, WALL_GRID_PRESETS };
export type { SampledWallsResult, WallPreviewRect };

export interface Elevate2dSettings {
  mode: Map2dTo3dMode;
  worldWidth: number;
  heightmapLayerId: string;
  maxHeight: number;
  smoothingPasses: number;
  invertHeight: boolean;
  bakeColorsToTerrain: boolean;
  wallsLayerId: string;
  wallDetectionRule: WallDetectionRule;
  wallThreshold: number;
  wallGridResolution: number;
  wallHeight: number;
  wallColor: string;
}

export interface ElevateBuildResult {
  payload: Map2dTo3dPayload;
  rawWallBlockCount: number;
  wallsExceedLimit: boolean;
  gridCols: number;
  gridRows: number;
  previewRects: WallPreviewRect[];
  heightmapPreview: Map2dTo3dHeightmapData | null;
  wallSourceCanvas: HTMLCanvasElement | null;
}

const round3 = (v: number): number => Math.round(v * 1000) / 1000;

export function computeWorldDepth(
  worldWidth: number,
  canvasWidth: number,
  canvasHeight: number,
): number {
  const safeW = Math.max(1, canvasWidth);
  const safeH = Math.max(1, canvasHeight);
  return Math.max(4, Math.round(worldWidth * (safeH / safeW) * 10) / 10);
}

export function buildSourceCanvas(
  width: number,
  height: number,
  layers: readonly Map2dLayerItem[],
  objectNodes: readonly Map2dObjectNode[],
  layerSelection: string,
): HTMLCanvasElement {
  const includedIds = new Set<string>();
  if (layerSelection === 'all') {
    for (const layer of layers) {
      if (layer.visible) includedIds.add(layer.id);
    }
  } else {
    includedIds.add(layerSelection);
  }
  return compositeMapLayers(width, height, layers, objectNodes, includedIds);
}

function applySmoothPass(src: Float32Array<ArrayBuffer>, cols: number, rows: number): Float32Array<ArrayBuffer> {
  const tmp = new Float32Array(src.length);
  const dst = new Float32Array(src.length);

  for (let r = 0; r < rows; r += 1) {
    const rowOff = r * cols;
    for (let c = 0; c < cols; c += 1) {
      const cL = Math.max(0, c - 1);
      const cR = Math.min(cols - 1, c + 1);
      tmp[rowOff + c] =
        (src[rowOff + cL] ?? 0) * 0.25 +
        (src[rowOff + c] ?? 0) * 0.5 +
        (src[rowOff + cR] ?? 0) * 0.25;
    }
  }

  for (let r = 0; r < rows; r += 1) {
    const rU = Math.max(0, r - 1) * cols;
    const rM = r * cols;
    const rD = Math.min(rows - 1, r + 1) * cols;
    for (let c = 0; c < cols; c += 1) {
      dst[rM + c] =
        (tmp[rU + c] ?? 0) * 0.25 +
        (tmp[rM + c] ?? 0) * 0.5 +
        (tmp[rD + c] ?? 0) * 0.25;
    }
  }
  return dst;
}

function samplePixelValue(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  ix: number,
  iy: number,
  invert: boolean,
): number {
  const cx = Math.min(w - 1, Math.max(0, ix));
  const cy = Math.min(h - 1, Math.max(0, iy));
  const off = (cy * w + cx) * 4;
  const r = data[off] ?? 0;
  const g = data[off + 1] ?? 0;
  const b = data[off + 2] ?? 0;
  const a = (data[off + 3] ?? 0) / 255;
  if (a <= 0.001) return 0;
  const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return invert ? (1 - luma) * a : luma * a;
}

function extractPaintDataUrl(sourceCanvas: HTMLCanvasElement): string | null {
  const out = document.createElement('canvas');
  out.width = BRIDGE_TERRAIN_PAINT_SIZE;
  out.height = BRIDGE_TERRAIN_PAINT_SIZE;
  const ctx = out.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, BRIDGE_TERRAIN_PAINT_SIZE, BRIDGE_TERRAIN_PAINT_SIZE);
  ctx.drawImage(sourceCanvas, 0, 0, BRIDGE_TERRAIN_PAINT_SIZE, BRIDGE_TERRAIN_PAINT_SIZE);

  const px = ctx.getImageData(0, 0, BRIDGE_TERRAIN_PAINT_SIZE, BRIDGE_TERRAIN_PAINT_SIZE).data;
  for (let i = 3; i < px.length; i += 4) {
    if ((px[i] ?? 0) > 1) return out.toDataURL('image/png');
  }
  return null;
}

export function sampleHeightmapFromCanvas(
  sourceCanvas: HTMLCanvasElement,
  colorCanvas: HTMLCanvasElement,
  opts: {
    maxHeight: number;
    smoothingPasses: number;
    invertHeight: boolean;
    bakeColorsToTerrain: boolean;
  },
): Map2dTo3dHeightmapData {
  const cols = BRIDGE_TERRAIN_RESOLUTION + 1;
  const rows = BRIDGE_TERRAIN_RESOLUTION + 1;
  const w = Math.max(1, sourceCanvas.width);
  const h = Math.max(1, sourceCanvas.height);
  const ctx = sourceCanvas.getContext('2d');
  const imgData = ctx?.getImageData(0, 0, w, h).data;
  let field: Float32Array<ArrayBuffer> = new Float32Array(cols * rows);

  if (imgData) {
    for (let rz = 0; rz < rows; rz += 1) {
      const py = (rz / (rows - 1)) * (h - 1);
      const y0 = Math.floor(py);
      const y1 = Math.min(h - 1, y0 + 1);
      const ty = py - y0;
      for (let cx = 0; cx < cols; cx += 1) {
        const px = (cx / (cols - 1)) * (w - 1);
        const x0 = Math.floor(px);
        const x1 = Math.min(w - 1, x0 + 1);
        const tx = px - x0;
        const v00 = samplePixelValue(imgData, w, h, x0, y0, opts.invertHeight);
        const v10 = samplePixelValue(imgData, w, h, x1, y0, opts.invertHeight);
        const v01 = samplePixelValue(imgData, w, h, x0, y1, opts.invertHeight);
        const v11 = samplePixelValue(imgData, w, h, x1, y1, opts.invertHeight);
        const top = v00 * (1 - tx) + v10 * tx;
        const bot = v01 * (1 - tx) + v11 * tx;
        field[rz * cols + cx] = top * (1 - ty) + bot * ty;
      }
    }
  }

  const passes = Math.max(0, Math.min(4, Math.round(opts.smoothingPasses)));
  for (let p = 0; p < passes; p += 1) {
    field = applySmoothPass(field, cols, rows);
  }

  const heights = new Array<number>(cols * rows);
  const maxH = Math.max(0.5, opts.maxHeight);
  for (let i = 0; i < field.length; i += 1) {
    heights[i] = round3(Math.max(0, Math.min(1, field[i] ?? 0)) * maxH);
  }

  return {
    cols,
    rows,
    heights,
    maxHeight: maxH,
    paintDataUrl: opts.bakeColorsToTerrain ? extractPaintDataUrl(colorCanvas) : null,
  };
}

export function buildMap2dTo3dPayload(params: {
  sourceProjectName: string;
  canvasWidth: number;
  canvasHeight: number;
  layers: readonly Map2dLayerItem[];
  objectNodes: readonly Map2dObjectNode[];
  settings: Elevate2dSettings;
}): ElevateBuildResult {
  const { sourceProjectName, canvasWidth, canvasHeight, layers, objectNodes, settings } = params;
  const worldWidth = Math.max(20, Math.min(120, Math.round(settings.worldWidth)));
  const worldDepth = computeWorldDepth(worldWidth, canvasWidth, canvasHeight);
  const needsHeightmap = settings.mode === 'heightmap' || settings.mode === 'both';
  const needsWalls = settings.mode === 'walls' || settings.mode === 'both';

  let heightmap: Map2dTo3dHeightmapData | undefined;
  let wallsResult: SampledWallsResult | null = null;
  let wallSourceCanvas: HTMLCanvasElement | null = null;

  if (needsHeightmap) {
    const hmCanvas = buildSourceCanvas(canvasWidth, canvasHeight, layers, objectNodes, settings.heightmapLayerId);
    heightmap = sampleHeightmapFromCanvas(hmCanvas, hmCanvas, {
      maxHeight: settings.maxHeight,
      smoothingPasses: settings.smoothingPasses,
      invertHeight: settings.invertHeight,
      bakeColorsToTerrain: settings.bakeColorsToTerrain,
    });
  }

  if (needsWalls) {
    wallSourceCanvas = buildSourceCanvas(canvasWidth, canvasHeight, layers, objectNodes, settings.wallsLayerId);
    wallsResult = sampleWallsFromCanvas(wallSourceCanvas, worldWidth, worldDepth, {
      rule: settings.wallDetectionRule,
      threshold: settings.wallThreshold,
      gridResolution: settings.wallGridResolution,
      wallHeight: settings.wallHeight,
    });
  }

  const payload: Map2dTo3dPayload = {
    sourceProjectName,
    mode: settings.mode,
    worldWidth,
    worldDepth,
    ...(heightmap ? { heightmap } : {}),
    ...(wallsResult
      ? {
          walls: {
            blocks: wallsResult.blocks,
            floorSize: [worldWidth, worldDepth],
            wallColor: settings.wallColor,
          },
        }
      : {}),
  };

  return {
    payload,
    rawWallBlockCount: wallsResult?.rawBlockCount ?? 0,
    wallsExceedLimit: wallsResult?.exceedsLimit ?? false,
    gridCols: wallsResult?.gridCols ?? 0,
    gridRows: wallsResult?.gridRows ?? 0,
    previewRects: wallsResult?.previewRects ?? [],
    heightmapPreview: heightmap ?? null,
    wallSourceCanvas,
  };
}

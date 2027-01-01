import {
  BRIDGE_MAX_WALL_BLOCKS,
  type Map2dTo3dWallBlock,
  type WallDetectionRule,
} from '../../../shared/bridge/mapTo3dBridgeTypes';

export const WALL_GRID_PRESETS = [32, 48, 64, 80, 96] as const;

export interface WallPreviewRect {
  c: number;
  r: number;
  w: number;
  h: number;
}

export interface SampledWallsResult {
  blocks: Map2dTo3dWallBlock[];
  rawBlockCount: number;
  exceedsLimit: boolean;
  gridCols: number;
  gridRows: number;
  previewRects: WallPreviewRect[];
}

const round3 = (v: number): number => Math.round(v * 1000) / 1000;

export function sampleWallsFromCanvas(
  sourceCanvas: HTMLCanvasElement,
  worldWidth: number,
  worldDepth: number,
  opts: {
    rule: WallDetectionRule;
    threshold: number;
    gridResolution: number;
    wallHeight: number;
  },
): SampledWallsResult {
  const gridCols = Math.max(16, Math.min(128, Math.round(opts.gridResolution)));
  const aspect = sourceCanvas.height / Math.max(1, sourceCanvas.width);
  const gridRows = Math.max(16, Math.min(128, Math.round(gridCols * aspect)));
  const down = document.createElement('canvas');
  down.width = gridCols;
  down.height = gridRows;
  const ctx = down.getContext('2d');
  const mask = new Uint8Array(gridCols * gridRows);

  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    ctx.clearRect(0, 0, gridCols, gridRows);
    ctx.drawImage(sourceCanvas, 0, 0, gridCols, gridRows);
    const data = ctx.getImageData(0, 0, gridCols, gridRows).data;
    const t = Math.max(0.05, Math.min(0.95, opts.threshold / 100));
    for (let i = 0; i < gridCols * gridRows; i += 1) {
      const off = i * 4;
      const a = (data[off + 3] ?? 0) / 255;
      if (opts.rule === 'alpha') {
        if (a >= t) mask[i] = 1;
      } else {
        const luma =
          (0.299 * (data[off] ?? 0) + 0.587 * (data[off + 1] ?? 0) + 0.114 * (data[off + 2] ?? 0)) / 255;
        if (a >= 0.2 && luma <= 1 - t) mask[i] = 1;
      }
    }
  }

  const visited = new Uint8Array(gridCols * gridRows);
  const rawItems: Array<{ block: Map2dTo3dWallBlock; rect: WallPreviewRect; area: number }> = [];
  const cellW = worldWidth / gridCols;
  const cellD = worldDepth / gridRows;
  const wallH = Math.max(0.5, opts.wallHeight);

  for (let r = 0; r < gridRows; r += 1) {
    for (let c = 0; c < gridCols; c += 1) {
      const idx = r * gridCols + c;
      if (!mask[idx] || visited[idx]) continue;
      let w = 1;
      while (c + w < gridCols && mask[r * gridCols + c + w] && !visited[r * gridCols + c + w]) {
        w += 1;
      }
      let h = 1;
      outer: while (r + h < gridRows) {
        for (let cx = c; cx < c + w; cx += 1) {
          const checkIdx = (r + h) * gridCols + cx;
          if (!mask[checkIdx] || visited[checkIdx]) break outer;
        }
        h += 1;
      }
      for (let ry = r; ry < r + h; ry += 1) {
        for (let cx = c; cx < c + w; cx += 1) {
          visited[ry * gridCols + cx] = 1;
        }
      }
      const bw = w * cellW;
      const bd = h * cellD;
      const bx = (c + w * 0.5) * cellW - worldWidth * 0.5;
      const bz = (r + h * 0.5) * cellD - worldDepth * 0.5;
      rawItems.push({
        block: { x: round3(bx), z: round3(bz), width: round3(bw), depth: round3(bd), height: round3(wallH) },
        rect: { c, r, w, h },
        area: bw * bd,
      });
    }
  }

  const rawBlockCount = rawItems.length;
  const exceedsLimit = rawBlockCount > BRIDGE_MAX_WALL_BLOCKS;
  const finalItems = exceedsLimit
    ? [...rawItems].sort((a, b) => b.area - a.area).slice(0, BRIDGE_MAX_WALL_BLOCKS)
    : rawItems;

  return {
    blocks: finalItems.map((i) => i.block),
    rawBlockCount,
    exceedsLimit,
    gridCols,
    gridRows,
    previewRects: finalItems.map((i) => i.rect),
  };
}

export function findSafeWallGridResolution(
  sourceCanvas: HTMLCanvasElement,
  worldWidth: number,
  worldDepth: number,
  opts: { rule: WallDetectionRule; threshold: number; currentResolution: number; wallHeight: number },
): number {
  const candidates = [...WALL_GRID_PRESETS]
    .filter((res) => res < opts.currentResolution)
    .sort((a, b) => b - a);
  for (const res of candidates) {
    const resCheck = sampleWallsFromCanvas(sourceCanvas, worldWidth, worldDepth, {
      rule: opts.rule,
      threshold: opts.threshold,
      gridResolution: res,
      wallHeight: opts.wallHeight,
    });
    if (!resCheck.exceedsLimit) return res;
  }
  return WALL_GRID_PRESETS[0];
}

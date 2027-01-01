export const BRIDGE_TERRAIN_RESOLUTION = 48;
export const BRIDGE_TERRAIN_PAINT_SIZE = 512;
export const BRIDGE_MAX_WALL_BLOCKS = 180;

export type Map2dTo3dMode = 'heightmap' | 'walls' | 'both';

export type WallDetectionRule = 'alpha' | 'darkInk';

export interface Map2dTo3dHeightmapData {
  cols: number;
  rows: number;
  heights: number[];
  maxHeight: number;
  paintDataUrl?: string | null;
}

export interface Map2dTo3dWallBlock {
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
}

export interface Map2dTo3dWallsData {
  blocks: Map2dTo3dWallBlock[];
  floorSize: [number, number];
  wallColor: string;
}

export interface Map2dTo3dPayload {
  sourceProjectName: string;
  mode: Map2dTo3dMode;
  worldWidth: number;
  worldDepth: number;
  heightmap?: Map2dTo3dHeightmapData;
  walls?: Map2dTo3dWallsData;
}

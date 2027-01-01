import type { MinimapTag } from '../types';

export type MinimapRenderStyle = 'tactical' | 'shaded' | 'mask';

export type MinimapFormat = 'png' | 'svg';

export type MinimapBoundsMode = 'auto' | 'custom';

export type MinimapViewMode = 'topDown' | 'isometric';

export interface TagRenderConfig {
  visible: boolean;
  fillColor: string;
  strokeColor: string;
  strokeWidth: number;
}

export interface MinimapBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface MinimapSettings {
  viewMode: MinimapViewMode;
  boundsMode: MinimapBoundsMode;
  customBounds: MinimapBounds;
  paddingMeters: number;
  sliceEnabled: boolean;
  clipTerrain: boolean;
  minY: number;
  maxY: number;
  rotationDeg: number;
  renderStyle: MinimapRenderStyle;
  tags: Record<MinimapTag, TagRenderConfig>;
  showGrid: boolean;
  gridSpacing: 1 | 5;
  show3dLabels: boolean;
  includeTacticalMarkers: boolean;
  transparentBg: boolean;
  bgColor: string;
  resolution: number;
  format: MinimapFormat;
  exportMetadataJson: boolean;
  fileName: string;
}

export interface MinimapMetadata {
  schemaVersion: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
  sliceEnabled: boolean;
  widthPx: number;
  heightPx: number;
  pixelsPerMeter: number;
  rotationDeg: number;
  cameraElevationDeg: number;
  viewMode: MinimapViewMode;
  renderStyle: MinimapRenderStyle;
}

export interface MinimapRenderResult {
  previewUrl: string;
  blob: Blob;
  metadata: MinimapMetadata;
  byteSize: number;
}

export const MINIMAP_TAG_ORDER: ReadonlyArray<MinimapTag> = [
  'floor',
  'cover',
  'custom',
  'wall',
  'door',
  'ceiling',
];

export function createDefaultMinimapSettings(baseName: string): MinimapSettings {
  return {
    viewMode: 'topDown',
    boundsMode: 'auto',
    customBounds: { minX: -12, maxX: 12, minZ: -12, maxZ: 12 },
    paddingMeters: 2,
    sliceEnabled: false,
    clipTerrain: false,
    minY: -0.5,
    maxY: 3.5,
    rotationDeg: 0,
    renderStyle: 'tactical',
    tags: {
      wall: { visible: true, fillColor: '#1e293b', strokeColor: '#0f172a', strokeWidth: 2 },
      cover: { visible: true, fillColor: '#64748b', strokeColor: '#334155', strokeWidth: 1.5 },
      floor: { visible: true, fillColor: '#e2e8f0', strokeColor: '#cbd5e1', strokeWidth: 1 },
      door: { visible: true, fillColor: '#f59e0b', strokeColor: '#b45309', strokeWidth: 1.5 },
      ceiling: { visible: false, fillColor: '#94a3b8', strokeColor: '#475569', strokeWidth: 1 },
      custom: { visible: true, fillColor: '#3b82f6', strokeColor: '#1d4ed8', strokeWidth: 1.5 },
    },
    showGrid: true,
    gridSpacing: 1,
    show3dLabels: true,
    includeTacticalMarkers: false,
    transparentBg: false,
    bgColor: '#f8fafc',
    resolution: 1024,
    format: 'png',
    exportMetadataJson: true,
    fileName: baseName ? `${baseName}-minimap` : 'level-minimap',
  };
}

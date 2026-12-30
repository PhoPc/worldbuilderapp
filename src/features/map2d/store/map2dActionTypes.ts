import type {
  Map2dAreaSelection,
  Map2dLayerItem,
  Map2dObjectNode,
  Map2dTextNode,
} from '../types';

export interface Map2dStoreSlice {
  layers: Map2dLayerItem[];
  activeLayerId: string;
  objectNodes: Map2dObjectNode[];
  selectedNodeIds: string[];
  activeAreaSelection: Map2dAreaSelection | null;
  rasterVersion: number;
  writeFont: string;
  writeSize: number;
  writeOpacity: number;
  selectedColorHex: string;
  canUndo: boolean;
  canRedo: boolean;
}

export interface NewTextNodeInput {
  layerId: string;
  text: string;
  x: number;
  y: number;
  fontFamily: string;
  fontSize: number;
  fill: string;
  opacity: number;
}

export interface NewStampNodeInput {
  layerId: string;
  stampId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
  rotation: number;
}

export type Map2dSetFn = (
  partial: Partial<Map2dStoreSlice> | ((state: Map2dStoreSlice) => Partial<Map2dStoreSlice>),
) => void;
export type Map2dGetFn = () => Map2dStoreSlice;

export function clampActionInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function createActionUid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export type { Map2dTextNode };

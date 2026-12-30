import type { CanvasPoint, DirtyRect, Map2dLayerItem, Map2dObjectNode } from '../types';
import {
  getNodeApproximateBounds,
  nodeIntersectsPolygon,
  rectsIntersect,
} from './selectionGeometry';
import { getStampCanvas } from './stampRegistry';

export function getStampPlacementDimensions(
  stampId: string,
  targetSize: number,
): { width: number; height: number } {
  const canvas = getStampCanvas(stampId);
  const natW = canvas?.width ?? targetSize;
  const natH = canvas?.height ?? targetSize;
  const maxDim = Math.max(natW, natH, 1);
  const ratio = Math.max(16, targetSize) / maxDim;
  return {
    width: Math.max(8, Math.round(natW * ratio)),
    height: Math.max(8, Math.round(natH * ratio)),
  };
}

export function findSelectableNodeIdsInRect(
  objectNodes: readonly Map2dObjectNode[],
  layers: readonly Map2dLayerItem[],
  rect: DirtyRect,
): string[] {
  const layerMap = new Map(layers.map((layer) => [layer.id, layer]));
  const ids: string[] = [];
  for (const node of objectNodes) {
    const layer = layerMap.get(node.layerId);
    if (!layer || !layer.visible || layer.locked) continue;
    if (rectsIntersect(getNodeApproximateBounds(node), rect)) {
      ids.push(node.id);
    }
  }
  return ids;
}

export function findSelectableNodeIdsInPolygon(
  objectNodes: readonly Map2dObjectNode[],
  layers: readonly Map2dLayerItem[],
  polygon: readonly CanvasPoint[],
): string[] {
  const layerMap = new Map(layers.map((layer) => [layer.id, layer]));
  const ids: string[] = [];
  for (const node of objectNodes) {
    const layer = layerMap.get(node.layerId);
    if (!layer || !layer.visible || layer.locked) continue;
    if (nodeIntersectsPolygon(getNodeApproximateBounds(node), polygon)) {
      ids.push(node.id);
    }
  }
  return ids;
}

export function computeRotatedTopLeft(
  centerX: number,
  centerY: number,
  width: number,
  height: number,
  rotationDeg: number,
): { x: number; y: number } {
  const rad = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const halfW = width / 2;
  const halfH = height / 2;
  return {
    x: Math.round(centerX - (halfW * cos - halfH * sin)),
    y: Math.round(centerY - (halfW * sin + halfH * cos)),
  };
}

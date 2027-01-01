import type { Map2dLayerItem, Map2dObjectNode, NodeChangeEntry } from '../types';
import {
  ensureRasterCanvas,
  removeRasterCanvas,
  restoreFullLayer,
  restoreRegion,
} from '../canvas/rasterRegistry';
import type { Map2dHistoryCommand } from './map2dHistory';

export interface HistoryApplyState {
  layers: Map2dLayerItem[];
  activeLayerId: string;
  objectNodes: Map2dObjectNode[];
  selectedNodeIds: string[];
  rasterVersion: number;
}

function reorderArray<T>(items: readonly T[], fromIndex: number, toIndex: number): T[] {
  if (fromIndex === toIndex) return [...items];
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  if (moved === undefined) return [...items];
  next.splice(toIndex, 0, moved);
  return next;
}

function applyNodeChanges(
  nodes: readonly Map2dObjectNode[],
  changes: readonly NodeChangeEntry[],
  direction: 'undo' | 'redo',
): Map2dObjectNode[] {
  const changeMap = new Map<string, Partial<Map2dObjectNode>>();
  for (const entry of changes) {
    changeMap.set(entry.nodeId, direction === 'undo' ? entry.before : entry.after);
  }
  return nodes.map((node) => {
    const patch = changeMap.get(node.id);
    if (!patch) return node;
    return { ...node, ...patch } as Map2dObjectNode;
  });
}

function applyLayerPatch(
  layers: readonly Map2dLayerItem[],
  layerId: string,
  patch: Partial<Map2dLayerItem>,
): Map2dLayerItem[] {
  return layers.map((layer) => (layer.id === layerId ? { ...layer, ...patch } : layer));
}

export function applyHistoryCommand(
  state: HistoryApplyState,
  command: Map2dHistoryCommand,
  direction: 'undo' | 'redo',
): Partial<HistoryApplyState> {
  switch (command.type) {
    case 'raster-patch': {
      const data = direction === 'undo' ? command.before : command.after;
      restoreRegion(command.layerId, command.rect, data);
      return { rasterVersion: state.rasterVersion + 1 };
    }
    case 'layer-add': {
      if (direction === 'undo') {
        const layers = state.layers.filter((l) => l.id !== command.layer.id);
        if (command.layer.kind === 'raster') removeRasterCanvas(command.layer.id);
        const activeLayerId = layers.some((l) => l.id === command.prevActiveLayerId)
          ? command.prevActiveLayerId
          : (layers[layers.length - 1]?.id ?? '');
        return {
          layers,
          activeLayerId,
          objectNodes: state.objectNodes.filter((n) => n.layerId !== command.layer.id),
          selectedNodeIds: [],
          rasterVersion: state.rasterVersion + 1,
        };
      }
      const next = [...state.layers];
      next.splice(command.index, 0, command.layer);
      if (command.layer.kind === 'raster') {
        ensureRasterCanvas(command.layer.id);
        if (command.rasterData) restoreFullLayer(command.layer.id, command.rasterData);
      }
      return {
        layers: next,
        activeLayerId: command.layer.id,
        rasterVersion: state.rasterVersion + 1,
      };
    }
    case 'layer-remove': {
      if (direction === 'undo') {
        const next = [...state.layers];
        next.splice(command.index, 0, command.layer);
        if (command.layer.kind === 'raster') {
          ensureRasterCanvas(command.layer.id);
          if (command.rasterData) restoreFullLayer(command.layer.id, command.rasterData);
        }
        return {
          layers: next,
          activeLayerId: command.prevActiveLayerId,
          objectNodes: [...state.objectNodes, ...command.removedNodes],
          rasterVersion: state.rasterVersion + 1,
        };
      }
      const layers = state.layers.filter((l) => l.id !== command.layer.id);
      if (command.layer.kind === 'raster') removeRasterCanvas(command.layer.id);
      const activeLayerId = layers.some((l) => l.id === state.activeLayerId)
        ? state.activeLayerId
        : (layers[layers.length - 1]?.id ?? '');
      return {
        layers,
        activeLayerId,
        objectNodes: state.objectNodes.filter((n) => n.layerId !== command.layer.id),
        selectedNodeIds: [],
        rasterVersion: state.rasterVersion + 1,
      };
    }
    case 'layer-reorder': {
      const from = direction === 'undo' ? command.toIndex : command.fromIndex;
      const to = direction === 'undo' ? command.fromIndex : command.toIndex;
      return { layers: reorderArray(state.layers, from, to) };
    }
    case 'layer-update': {
      const patch = direction === 'undo' ? command.before : command.after;
      return { layers: applyLayerPatch(state.layers, command.layerId, patch) };
    }
    case 'node-add': {
      if (direction === 'undo') {
        return {
          objectNodes: state.objectNodes.filter((n) => n.id !== command.node.id),
          selectedNodeIds: state.selectedNodeIds.filter((id) => id !== command.node.id),
        };
      }
      return {
        objectNodes: [...state.objectNodes, command.node],
        selectedNodeIds: [command.node.id],
      };
    }
    case 'nodes-remove': {
      const removedIds = new Set(command.nodes.map((n) => n.id));
      if (direction === 'undo') {
        return {
          objectNodes: [...state.objectNodes, ...command.nodes],
          selectedNodeIds: [...command.prevSelectedIds],
        };
      }
      return {
        objectNodes: state.objectNodes.filter((n) => !removedIds.has(n.id)),
        selectedNodeIds: state.selectedNodeIds.filter((id) => !removedIds.has(id)),
      };
    }
    case 'nodes-update': {
      return { objectNodes: applyNodeChanges(state.objectNodes, command.changes, direction) };
    }
  }
}

export function computeFitTransform(
  mapWidth: number,
  mapHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  padding = 40,
): { zoom: number; panX: number; panY: number } {
  const safeMapW = Math.max(1, mapWidth);
  const safeMapH = Math.max(1, mapHeight);
  const availW = Math.max(40, viewportWidth - padding * 2);
  const availH = Math.max(40, viewportHeight - padding * 2);
  const fitScale = Math.min(availW / safeMapW, availH / safeMapH);
  const clampedScale = Math.min(4, Math.max(0.1, fitScale));
  return {
    zoom: Math.round(clampedScale * 1000) / 10,
    panX: Math.round((viewportWidth - safeMapW * clampedScale) / 2),
    panY: Math.round((viewportHeight - safeMapH * clampedScale) / 2),
  };
}

export function createInitialLayers(): Map2dLayerItem[] {
  return [
    {
      id: 'layer-1',
      name: 'Layer 1',
      kind: 'raster',
      visible: true,
      opacity: 100,
      locked: false,
    },
    {
      id: 'layer-2',
      name: 'Layer 2',
      kind: 'object',
      visible: true,
      opacity: 100,
      locked: false,
    },
  ];
}

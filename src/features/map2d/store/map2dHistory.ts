import { useAppStore } from '../../../shared/store/useAppStore';
import type {
  DirtyRect,
  Map2dLayerItem,
  Map2dObjectNode,
  NodeChangeEntry,
} from '../types';

export type Map2dHistoryCommand =
  | {
      type: 'raster-patch';
      layerId: string;
      rect: DirtyRect;
      before: ImageData;
      after: ImageData;
    }
  | {
      type: 'layer-add';
      layer: Map2dLayerItem;
      index: number;
      prevActiveLayerId: string;
      rasterData?: ImageData | null;
    }
  | {
      type: 'layer-remove';
      layer: Map2dLayerItem;
      index: number;
      prevActiveLayerId: string;
      rasterData: ImageData | null;
      removedNodes: Map2dObjectNode[];
    }
  | {
      type: 'layer-reorder';
      fromIndex: number;
      toIndex: number;
    }
  | {
      type: 'layer-update';
      layerId: string;
      before: Partial<Map2dLayerItem>;
      after: Partial<Map2dLayerItem>;
    }
  | {
      type: 'node-add';
      node: Map2dObjectNode;
    }
  | {
      type: 'nodes-remove';
      nodes: Map2dObjectNode[];
      prevSelectedIds: string[];
    }
  | {
      type: 'nodes-update';
      changes: NodeChangeEntry[];
    };

let past: Map2dHistoryCommand[] = [];
let future: Map2dHistoryCommand[] = [];

function getMaxUndoSteps(): number {
  const configured = useAppStore.getState().preferences.undoLimit;
  return Math.max(50, Number.isFinite(configured) ? configured : 50);
}

export function pushHistoryCommand(command: Map2dHistoryCommand): void {
  past.push(command);
  const limit = getMaxUndoSteps();
  if (past.length > limit) {
    past = past.slice(past.length - limit);
  }
  future = [];
}

export function popUndoCommand(): Map2dHistoryCommand | null {
  const command = past.pop() ?? null;
  if (command) {
    future.push(command);
  }
  return command;
}

export function popRedoCommand(): Map2dHistoryCommand | null {
  const command = future.pop() ?? null;
  if (command) {
    past.push(command);
  }
  return command;
}

export function clearHistory(): void {
  past = [];
  future = [];
}

export function getHistoryFlags(): { canUndo: boolean; canRedo: boolean } {
  return {
    canUndo: past.length > 0,
    canRedo: future.length > 0,
  };
}

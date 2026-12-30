import type {
  Map2dObjectNode,
  Map2dStampNode,
  Map2dTextNode,
  NodeChangeEntry,
} from '../types';
import { getHistoryFlags, pushHistoryCommand } from './map2dHistory';
import {
  clampActionInt,
  createActionUid,
  type Map2dGetFn,
  type Map2dSetFn,
  type NewStampNodeInput,
  type NewTextNodeInput,
} from './map2dActionTypes';

function buildSingleTextSync(
  objectNodes: readonly Map2dObjectNode[],
  ids: readonly string[],
): Partial<{
  activeLayerId: string;
  writeFont: string;
  writeSize: number;
  writeOpacity: number;
  selectedColorHex: string;
}> {
  if (ids.length !== 1) return {};
  const only = objectNodes.find((item) => item.id === ids[0]);
  if (!only) return {};
  if (only.type === 'text') {
    return {
      activeLayerId: only.layerId,
      writeFont: only.fontFamily,
      writeSize: Math.round(only.fontSize),
      writeOpacity: Math.round(only.opacity),
      selectedColorHex: only.fill,
    };
  }
  return { activeLayerId: only.layerId };
}

export function createNodeActions(set: Map2dSetFn, get: Map2dGetFn) {
  return {
    setSelectedNodeIds: (rawIds: readonly string[]) => {
      const validIds = [...new Set(rawIds)];
      const sync = buildSingleTextSync(get().objectNodes, validIds);
      set({ selectedNodeIds: validIds, ...sync });
    },

    toggleNodeSelection: (id: string) => {
      const current = get().selectedNodeIds;
      const exists = current.includes(id);
      const next = exists ? current.filter((item) => item !== id) : [...current, id];
      const sync = buildSingleTextSync(get().objectNodes, next);
      set({ selectedNodeIds: next, ...sync });
    },

    clearSelection: () => set({ selectedNodeIds: [], activeAreaSelection: null }),

    addTextNode: (input: NewTextNodeInput): Map2dTextNode => {
      const node: Map2dTextNode = {
        id: createActionUid('text'),
        type: 'text',
        layerId: input.layerId,
        text: input.text,
        x: input.x,
        y: input.y,
        fontFamily: input.fontFamily,
        fontSize: input.fontSize,
        fill: input.fill,
        opacity: clampActionInt(input.opacity, 0, 100),
        rotation: 0,
        scaleX: 1,
        scaleY: 1,
      };
      pushHistoryCommand({ type: 'node-add', node });
      set((state) => ({
        objectNodes: [...state.objectNodes, node],
        selectedNodeIds: [node.id],
        ...getHistoryFlags(),
      }));
      return node;
    },

    addStampNode: (input: NewStampNodeInput): Map2dStampNode => {
      const node: Map2dStampNode = {
        id: createActionUid('stamp'),
        type: 'stamp',
        layerId: input.layerId,
        stampId: input.stampId,
        x: input.x,
        y: input.y,
        width: Math.max(8, input.width),
        height: Math.max(8, input.height),
        opacity: clampActionInt(input.opacity, 0, 100),
        rotation: input.rotation,
        scaleX: 1,
        scaleY: 1,
      };
      pushHistoryCommand({ type: 'node-add', node });
      set((state) => ({
        objectNodes: [...state.objectNodes, node],
        selectedNodeIds: [node.id],
        ...getHistoryFlags(),
      }));
      return node;
    },

    updateTextNode: (nodeId: string, patch: Partial<Map2dTextNode>, recordUndo = true) => {
      const node = get().objectNodes.find((item) => item.id === nodeId);
      if (!node || node.type !== 'text') return;
      if (recordUndo) {
        const before: Partial<Map2dTextNode> = {};
        (Object.keys(patch) as Array<keyof Map2dTextNode>).forEach((key) => {
          (before as Record<string, unknown>)[key] = node[key];
        });
        pushHistoryCommand({
          type: 'nodes-update',
          changes: [{ nodeId, before, after: patch }],
        });
      }
      set((state) => ({
        objectNodes: state.objectNodes.map((n) =>
          n.id === nodeId && n.type === 'text' ? { ...n, ...patch } : n,
        ),
        ...getHistoryFlags(),
      }));
    },

    commitNodesTransform: (changes: readonly NodeChangeEntry[]) => {
      if (changes.length === 0) return;
      const patchMap = new Map<string, Partial<Map2dObjectNode>>();
      for (const entry of changes) {
        patchMap.set(entry.nodeId, entry.after);
      }
      pushHistoryCommand({ type: 'nodes-update', changes: [...changes] });
      set((state) => ({
        objectNodes: state.objectNodes.map((node) => {
          const patch = patchMap.get(node.id);
          return patch ? ({ ...node, ...patch } as Map2dObjectNode) : node;
        }),
        ...getHistoryFlags(),
      }));
    },

    deleteNode: (nodeId: string) => {
      const node = get().objectNodes.find((item) => item.id === nodeId);
      if (!node) return;
      pushHistoryCommand({
        type: 'nodes-remove',
        nodes: [node],
        prevSelectedIds: [...get().selectedNodeIds],
      });
      set((state) => ({
        objectNodes: state.objectNodes.filter((n) => n.id !== nodeId),
        selectedNodeIds: state.selectedNodeIds.filter((id) => id !== nodeId),
        ...getHistoryFlags(),
      }));
    },

    deleteSelectedNodes: () => {
      const { selectedNodeIds, objectNodes } = get();
      if (selectedNodeIds.length === 0) return;
      const idSet = new Set(selectedNodeIds);
      const removed = objectNodes.filter((n) => idSet.has(n.id));
      if (removed.length === 0) return;
      pushHistoryCommand({
        type: 'nodes-remove',
        nodes: removed,
        prevSelectedIds: [...selectedNodeIds],
      });
      set((state) => ({
        objectNodes: state.objectNodes.filter((n) => !idSet.has(n.id)),
        selectedNodeIds: [],
        ...getHistoryFlags(),
      }));
    },
  };
}

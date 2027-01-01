import type { LayerKind, LayerResolutionResult, Map2dLayerItem } from '../types';
import {
  captureFullLayer,
  ensureRasterCanvas,
  removeRasterCanvas,
  restoreFullLayer,
} from '../canvas/rasterRegistry';
import { getHistoryFlags, pushHistoryCommand } from './map2dHistory';
import {
  clampActionInt,
  createActionUid,
  type Map2dGetFn,
  type Map2dSetFn,
} from './map2dActionTypes';

export function createLayerActions(set: Map2dSetFn, get: Map2dGetFn) {
  const addLayer = (kind: LayerKind, name: string): Map2dLayerItem => {
    const prevActiveLayerId = get().activeLayerId;
    const layer: Map2dLayerItem = {
      id: createActionUid('layer'),
      name,
      kind,
      visible: true,
      opacity: 100,
      locked: false,
    };
    const index = get().layers.length;
    if (kind === 'raster') ensureRasterCanvas(layer.id);
    pushHistoryCommand({ type: 'layer-add', layer, index, prevActiveLayerId });
    set((state) => ({
      layers: [...state.layers, layer],
      activeLayerId: layer.id,
      rasterVersion: kind === 'raster' ? state.rasterVersion + 1 : state.rasterVersion,
      ...getHistoryFlags(),
    }));
    return layer;
  };

  return {
    addLayer,

    addRasterLayerWithData: (name: string, rasterData: ImageData): Map2dLayerItem => {
      const prevActiveLayerId = get().activeLayerId;
      const layer: Map2dLayerItem = {
        id: createActionUid('layer'),
        name,
        kind: 'raster',
        visible: true,
        opacity: 100,
        locked: false,
      };
      const index = get().layers.length;
      ensureRasterCanvas(layer.id);
      restoreFullLayer(layer.id, rasterData);
      pushHistoryCommand({ type: 'layer-add', layer, index, prevActiveLayerId, rasterData });
      set((state) => ({
        layers: [...state.layers, layer],
        activeLayerId: layer.id,
        rasterVersion: state.rasterVersion + 1,
        ...getHistoryFlags(),
      }));
      return layer;
    },

    toggleLayerVisibility: (id: string) => {
      const layer = get().layers.find((item) => item.id === id);
      if (!layer) return;
      pushHistoryCommand({
        type: 'layer-update',
        layerId: id,
        before: { visible: layer.visible },
        after: { visible: !layer.visible },
      });
      set((state) => ({
        layers: state.layers.map((item) =>
          item.id === id ? { ...item, visible: !item.visible } : item,
        ),
        ...getHistoryFlags(),
      }));
    },

    toggleLayerLock: (id: string) => {
      const layer = get().layers.find((item) => item.id === id);
      if (!layer) return;
      pushHistoryCommand({
        type: 'layer-update',
        layerId: id,
        before: { locked: layer.locked },
        after: { locked: !layer.locked },
      });
      set((state) => ({
        layers: state.layers.map((item) =>
          item.id === id ? { ...item, locked: !item.locked } : item,
        ),
        ...getHistoryFlags(),
      }));
    },

    renameLayer: (id: string, rawName: string) => {
      const trimmed = rawName.trim();
      const layer = get().layers.find((item) => item.id === id);
      if (!layer || !trimmed || trimmed === layer.name) return;
      pushHistoryCommand({
        type: 'layer-update',
        layerId: id,
        before: { name: layer.name },
        after: { name: trimmed },
      });
      set((state) => ({
        layers: state.layers.map((item) => (item.id === id ? { ...item, name: trimmed } : item)),
        ...getHistoryFlags(),
      }));
    },

    setLayerOpacity: (id: string, opacity: number) =>
      set((state) => ({
        layers: state.layers.map((l) =>
          l.id === id ? { ...l, opacity: clampActionInt(opacity, 0, 100) } : l,
        ),
      })),

    commitLayerOpacity: (id: string, beforeOpacity: number, afterOpacity: number) => {
      if (beforeOpacity === afterOpacity) return;
      pushHistoryCommand({
        type: 'layer-update',
        layerId: id,
        before: { opacity: clampActionInt(beforeOpacity, 0, 100) },
        after: { opacity: clampActionInt(afterOpacity, 0, 100) },
      });
      set(getHistoryFlags());
    },

    deleteLayer: (id: string) => {
      const state = get();
      if (state.layers.length <= 1) return;
      const index = state.layers.findIndex((item) => item.id === id);
      const layer = state.layers[index];
      if (!layer || index < 0) return;

      const rasterData = layer.kind === 'raster' ? captureFullLayer(id) : null;
      const removedNodes = state.objectNodes.filter((node) => node.layerId === id);
      if (layer.kind === 'raster') removeRasterCanvas(id);
      pushHistoryCommand({
        type: 'layer-remove',
        layer,
        index,
        prevActiveLayerId: state.activeLayerId,
        rasterData,
        removedNodes,
      });

      const nextLayers = state.layers.filter((item) => item.id !== id);
      const nextActive = nextLayers.some((item) => item.id === state.activeLayerId)
        ? state.activeLayerId
        : (nextLayers[Math.max(0, index - 1)]?.id ?? nextLayers[0]?.id ?? '');
      const removedIds = new Set(removedNodes.map((n) => n.id));
      set({
        layers: nextLayers,
        activeLayerId: nextActive,
        objectNodes: state.objectNodes.filter((node) => node.layerId !== id),
        selectedNodeIds: state.selectedNodeIds.filter((nid) => !removedIds.has(nid)),
        rasterVersion: state.rasterVersion + 1,
        ...getHistoryFlags(),
      });
    },

    moveLayer: (id: string, direction: 'up' | 'down') => {
      const state = get();
      const fromIndex = state.layers.findIndex((item) => item.id === id);
      if (fromIndex < 0) return;
      const toIndex = direction === 'up' ? fromIndex + 1 : fromIndex - 1;
      if (toIndex < 0 || toIndex >= state.layers.length) return;
      const next = [...state.layers];
      const [moved] = next.splice(fromIndex, 1);
      if (!moved) return;
      next.splice(toIndex, 0, moved);
      pushHistoryCommand({ type: 'layer-reorder', fromIndex, toIndex });
      set({ layers: next, ...getHistoryFlags() });
    },

    resolveTargetLayer: (
      requiredKind: LayerKind,
      createName: (nextIndex: number) => string,
    ): LayerResolutionResult => {
      const { layers, activeLayerId } = get();
      const activeIndex = layers.findIndex((l) => l.id === activeLayerId);
      const active = layers[activeIndex];
      if (active && active.kind === requiredKind) {
        if (active.locked) return { ok: false, reason: 'locked' };
        if (!active.visible) return { ok: false, reason: 'hidden' };
        return { ok: true, layerId: active.id };
      }

      let best: Map2dLayerItem | null = null;
      let bestDist = Infinity;
      layers.forEach((layer, idx) => {
        if (layer.kind !== requiredKind || !layer.visible || layer.locked) return;
        const dist = activeIndex >= 0 ? Math.abs(idx - activeIndex) : idx;
        if (dist < bestDist || (dist === bestDist && idx > (activeIndex >= 0 ? activeIndex : -1))) {
          best = layer;
          bestDist = dist;
        }
      });

      if (best !== null) {
        const target = best as Map2dLayerItem;
        set({ activeLayerId: target.id });
        return { ok: true, layerId: target.id, autoSwitched: true, layerName: target.name };
      }
      const created = addLayer(requiredKind, createName(layers.length + 1));
      return { ok: true, layerId: created.id, autoCreated: true, layerName: created.name };
    },
  };
}

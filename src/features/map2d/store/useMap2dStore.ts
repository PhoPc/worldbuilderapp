import { create } from 'zustand';
import { clearCustomBrushes } from '../canvas/customBrushRegistry';
import { clearCustomFonts, getBuiltInFonts } from '../canvas/fontRegistry';
import { resetRasterRegistry } from '../canvas/rasterRegistry';
import { clearCustomStamps, getBuiltInStamps } from '../canvas/stampRegistry';
import { clearCustomTextures, getBuiltInTextures } from '../canvas/textureRegistry';
import { useCartographyStore } from '../cartography/useCartographyStore';
import type {
  BrushTextureItem, BrushTip, CustomBrushItem, DirtyRect, EraserStyle, FillMode,
  LayerKind, LayerResolutionResult, Map2dAreaSelection, Map2dFontItem, Map2dLayerItem,
  Map2dObjectNode, Map2dStampNode, Map2dTextNode, Map2dTool, MorphMode, NodeChangeEntry, StampAssetItem,
} from '../types';
import { clearHistory, getHistoryFlags, popRedoCommand, popUndoCommand, pushHistoryCommand } from './map2dHistory';
import { applyHistoryCommand, computeFitTransform, createInitialLayers } from './map2dStoreHelpers';
import { createLayerActions } from './map2dLayerActions';
import { createNodeActions } from './map2dNodeActions';
import type { NewStampNodeInput, NewTextNodeInput } from './map2dActionTypes';

export const MIN_ZOOM = 10;
export const MAX_ZOOM = 400;
const ZOOM_STEP = 25;
const makeMapId = () => `map2d-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
const clamp = (v: number, min: number, max: number) => (Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : min);
const clampZoom = (v: number) => (Number.isFinite(v) ? Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(v * 10) / 10)) : 100);

export interface HydrateMap2dSnapshot {
  projectId: string; projectName: string; width: number; height: number;
  layers: Map2dLayerItem[]; activeLayerId: string; objectNodes: Map2dObjectNode[];
  stamps: StampAssetItem[]; textures: BrushTextureItem[]; customBrushes: CustomBrushItem[]; fonts: Map2dFontItem[];
  toolState?: {
    brushTip: BrushTip; brushOpacity: number; brushSize: number; eraserStyle: EraserStyle;
    eraserOpacity: number; eraserSize: number; fillMode: FillMode; fillOpacity: number;
    bucketTolerance: number; selectedColorHex: string; selectedTextureId: string;
    selectedCustomBrushId: string | null; selectedStampId: string;
    writeFont: string; writeOpacity: number; writeSize: number;
  };
}

interface Map2dState {
  projectId: string; projectName: string; isDirty: boolean;
  width: number; height: number; zoom: number; panX: number; panY: number;
  viewportWidth: number; viewportHeight: number; hasFittedProject: boolean;
  activeTool: Map2dTool; brushTip: BrushTip; brushOpacity: number; brushSize: number;
  morphMode: MorphMode; morphSize: number; morphStrength: number; morphHardness: number;
  eraserStyle: EraserStyle; eraserOpacity: number; eraserSize: number;
  fillMode: FillMode; fillOpacity: number; bucketTolerance: number;
  stampSize: number; stampRotation: number; stampRandomAngle: boolean;
  writeFont: string; writeOpacity: number; writeSize: number;
  selectedColorHex: string; selectedTextureId: string; selectedCustomBrushId: string | null; selectedStampId: string;
  textures: BrushTextureItem[]; customBrushes: CustomBrushItem[]; fonts: Map2dFontItem[]; stamps: StampAssetItem[];
  layers: Map2dLayerItem[]; activeLayerId: string; objectNodes: Map2dObjectNode[];
  selectedNodeIds: string[]; activeAreaSelection: Map2dAreaSelection | null;
  isExportModalOpen: boolean; isElevate3dModalOpen: boolean; canUndo: boolean; canRedo: boolean; rasterVersion: number;

  initNewProject: (name: string, width: number, height: number, id?: string) => void;
  hydrateProject: (snapshot: HydrateMap2dSnapshot) => void;
  markClean: (projectId?: string, projectName?: string) => void;
  setViewportSize: (viewportWidth: number, viewportHeight: number) => void;
  setViewportTransform: (zoom: number, panX: number, panY: number) => void;
  fitToViewport: () => void; setZoom: (zoom: number) => void; zoomIn: () => void; zoomOut: () => void;
  setActiveTool: (tool: Map2dTool) => void;
  setBrushTip: (tip: BrushTip) => void; setBrushOpacity: (v: number) => void; setBrushSize: (v: number) => void;
  setMorphMode: (m: MorphMode) => void; setMorphSize: (v: number) => void; setMorphStrength: (v: number) => void; setMorphHardness: (v: number) => void;
  setEraserStyle: (style: EraserStyle) => void; setEraserOpacity: (v: number) => void; setEraserSize: (v: number) => void;
  setFillMode: (mode: FillMode) => void; setFillOpacity: (v: number) => void; setBucketTolerance: (v: number) => void;
  setStampSize: (v: number) => void; setStampRotation: (v: number) => void; setStampRandomAngle: (v: boolean) => void;
  setWriteFont: (font: string) => void; setWriteOpacity: (v: number) => void; setWriteSize: (v: number) => void;
  setSelectedColorHex: (hex: string) => void; setSelectedTextureId: (id: string) => void; setSelectedStampId: (id: string) => void;
  addCustomTexture: (item: BrushTextureItem) => void; addCustomBrush: (item: CustomBrushItem) => void; selectCustomBrush: (id: string) => void;
  addCustomFont: (item: Map2dFontItem) => void; addCustomStamps: (items: readonly StampAssetItem[]) => void;
  setActiveLayerId: (id: string) => void; setActiveAreaSelection: (sel: Map2dAreaSelection | null) => void;
  openExportModal: () => void; closeExportModal: () => void;
  openElevate3dModal: () => void; closeElevate3dModal: () => void;
  addLayer: (kind: LayerKind, name: string) => Map2dLayerItem;
  addRasterLayerWithData: (name: string, rasterData: ImageData) => Map2dLayerItem;
  toggleLayerVisibility: (id: string) => void; toggleLayerLock: (id: string) => void; renameLayer: (id: string, name: string) => void;
  setLayerOpacity: (id: string, opacity: number) => void; commitLayerOpacity: (id: string, beforeOpacity: number, afterOpacity: number) => void;
  deleteLayer: (id: string) => void; moveLayer: (id: string, direction: 'up' | 'down') => void;
  resolveTargetLayer: (kind: LayerKind, createName: (nextIndex: number) => string) => LayerResolutionResult;
  setSelectedNodeIds: (ids: readonly string[]) => void; toggleNodeSelection: (id: string) => void; clearSelection: () => void;
  addTextNode: (input: NewTextNodeInput) => Map2dTextNode; addStampNode: (input: NewStampNodeInput) => Map2dStampNode;
  updateTextNode: (nodeId: string, patch: Partial<Map2dTextNode>, recordUndo?: boolean) => void;
  commitNodesTransform: (changes: readonly NodeChangeEntry[]) => void;
  deleteNode: (nodeId: string) => void; deleteSelectedNodes: () => void;
  commitRasterStroke: (layerId: string, rect: DirtyRect, before: ImageData, after: ImageData) => void;
  undo: () => void; redo: () => void;
}

resetRasterRegistry(1920, 1080, ['layer-1']);

function zoomAroundCenter(state: Map2dState, nextZoomRaw: number): Partial<Map2dState> {
  const nextZoom = clampZoom(nextZoomRaw); const oldScale = state.zoom / 100; const newScale = nextZoom / 100;
  if (state.viewportWidth <= 0 || state.viewportHeight <= 0 || oldScale <= 0) return { zoom: nextZoom };
  const cx = state.viewportWidth / 2; const cy = state.viewportHeight / 2;
  return { zoom: nextZoom, panX: cx - ((cx - state.panX) / oldScale) * newScale, panY: cy - ((cy - state.panY) / oldScale) * newScale };
}

export const useMap2dStore = create<Map2dState>((set, get) => {
  const markDirtySet = (fn: Parameters<typeof set>[0]) =>
    typeof fn === 'function' ? set((s) => ({ ...(fn as (st: Map2dState) => Partial<Map2dState>)(s), isDirty: true })) : set({ ...fn, isDirty: true });

  return {
    projectId: makeMapId(), projectName: 'Untitled Map', isDirty: false,
    width: 1920, height: 1080, zoom: 100, panX: 0, panY: 0, viewportWidth: 0, viewportHeight: 0, hasFittedProject: false,
    activeTool: 'brush', brushTip: 'round', brushOpacity: 100, brushSize: 16,
    morphMode: 'push', morphSize: 64, morphStrength: 55, morphHardness: 50,
    eraserStyle: 'soft', eraserOpacity: 100, eraserSize: 20, fillMode: 'solid', fillOpacity: 100, bucketTolerance: 24,
    stampSize: 128, stampRotation: 0, stampRandomAngle: false, writeFont: 'Georgia', writeOpacity: 100, writeSize: 36,
    selectedColorHex: '#2563EB', selectedTextureId: 'grass', selectedCustomBrushId: null, selectedStampId: 'house',
    textures: getBuiltInTextures(), customBrushes: [], fonts: getBuiltInFonts(), stamps: getBuiltInStamps(),
    layers: createInitialLayers(), activeLayerId: 'layer-1', objectNodes: [], selectedNodeIds: [], activeAreaSelection: null,
    isExportModalOpen: false, isElevate3dModalOpen: false, canUndo: false, canRedo: false, rasterVersion: 0,

    initNewProject: (projectName, width, height, id) => {
      clearCustomStamps(); clearCustomTextures(); clearCustomBrushes(); clearCustomFonts();
      useCartographyStore.getState().resetCartographyDrafts();
      const layers = createInitialLayers();
      resetRasterRegistry(width, height, layers.filter((l) => l.kind === 'raster').map((l) => l.id));
      clearHistory();
      const { viewportWidth, viewportHeight } = get();
      const canFit = viewportWidth > 0 && viewportHeight > 0;
      const fit = canFit ? computeFitTransform(width, height, viewportWidth, viewportHeight) : { zoom: 100, panX: 0, panY: 0 };
      set((s) => ({
        projectId: id ?? makeMapId(), projectName, isDirty: false, width, height, ...fit, hasFittedProject: canFit,
        activeTool: 'brush', textures: getBuiltInTextures(), customBrushes: [], fonts: getBuiltInFonts(), stamps: getBuiltInStamps(),
        layers, activeLayerId: 'layer-1', objectNodes: [], selectedNodeIds: [], activeAreaSelection: null,
        isExportModalOpen: false, isElevate3dModalOpen: false, canUndo: false, canRedo: false, rasterVersion: s.rasterVersion + 1,
      }));
    },

    hydrateProject: (snapshot) => {
      clearHistory();
      useCartographyStore.getState().resetCartographyDrafts();
      const { viewportWidth, viewportHeight } = get();
      const canFit = viewportWidth > 0 && viewportHeight > 0;
      const fit = canFit ? computeFitTransform(snapshot.width, snapshot.height, viewportWidth, viewportHeight) : { zoom: 100, panX: 0, panY: 0 };
      set((s) => ({
        projectId: snapshot.projectId, projectName: snapshot.projectName, isDirty: false,
        width: snapshot.width, height: snapshot.height, ...fit, hasFittedProject: canFit,
        layers: snapshot.layers, activeLayerId: snapshot.activeLayerId, objectNodes: snapshot.objectNodes,
        stamps: snapshot.stamps, textures: snapshot.textures, customBrushes: snapshot.customBrushes, fonts: snapshot.fonts,
        ...(snapshot.toolState ?? {}), selectedNodeIds: [], activeAreaSelection: null,
        isExportModalOpen: false, isElevate3dModalOpen: false, canUndo: false, canRedo: false, rasterVersion: s.rasterVersion + 1,
      }));
    },

    markClean: (projectId, projectName) => set((s) => ({
      isDirty: false, projectId: projectId ?? s.projectId, projectName: projectName ?? s.projectName,
    })),

    setViewportSize: (viewportWidth, viewportHeight) => set((s) => {
      if (!s.hasFittedProject && viewportWidth > 0 && viewportHeight > 0) {
        return { viewportWidth, viewportHeight, ...computeFitTransform(s.width, s.height, viewportWidth, viewportHeight), hasFittedProject: true };
      }
      return { viewportWidth, viewportHeight };
    }),
    setViewportTransform: (zoom, panX, panY) => set({ zoom: clampZoom(zoom), panX, panY }),
    fitToViewport: () => set((s) => (s.viewportWidth <= 0 || s.viewportHeight <= 0 ? {} : { ...computeFitTransform(s.width, s.height, s.viewportWidth, s.viewportHeight), hasFittedProject: true })),
    setZoom: (zoom) => set((s) => zoomAroundCenter(s, zoom)),
    zoomIn: () => set((s) => zoomAroundCenter(s, Math.floor(s.zoom / ZOOM_STEP) * ZOOM_STEP + ZOOM_STEP)),
    zoomOut: () => set((s) => zoomAroundCenter(s, Math.ceil(s.zoom / ZOOM_STEP) * ZOOM_STEP - ZOOM_STEP)),
    setActiveTool: (activeTool) => set({ activeTool }),
    setBrushTip: (brushTip) => set({ brushTip }),
    setBrushOpacity: (v) => set({ brushOpacity: clamp(v, 0, 100) }),
    setBrushSize: (v) => set({ brushSize: clamp(v, 1, 512) }),
    setMorphMode: (morphMode) => set({ morphMode }),
    setMorphSize: (v) => set({ morphSize: clamp(v, 8, 400) }),
    setMorphStrength: (v) => set({ morphStrength: clamp(v, 5, 100) }),
    setMorphHardness: (v) => set({ morphHardness: clamp(v, 0, 100) }),
    setEraserStyle: (eraserStyle) => set({ eraserStyle }),
    setEraserOpacity: (v) => set({ eraserOpacity: clamp(v, 0, 100) }),
    setEraserSize: (v) => set({ eraserSize: clamp(v, 1, 512) }),
    setFillMode: (fillMode) => set({ fillMode }),
    setFillOpacity: (v) => set({ fillOpacity: clamp(v, 0, 100) }),
    setBucketTolerance: (v) => set({ bucketTolerance: clamp(v, 0, 100) }),
    setStampSize: (v) => set({ stampSize: clamp(v, 16, 1024) }),
    setStampRotation: (v) => set({ stampRotation: Number.isFinite(v) ? ((Math.round(v) % 360) + 360) % 360 : 0 }),
    setStampRandomAngle: (stampRandomAngle) => set({ stampRandomAngle }),
    setWriteFont: (writeFont) => set({ writeFont }),
    setWriteOpacity: (v) => set({ writeOpacity: clamp(v, 0, 100) }),
    setWriteSize: (v) => set({ writeSize: clamp(v, 6, 256) }),
    setSelectedColorHex: (selectedColorHex) => set({ selectedColorHex }),
    setSelectedTextureId: (selectedTextureId) => set({ selectedTextureId }),
    setSelectedStampId: (selectedStampId) => set({ selectedStampId }),
    addCustomTexture: (item) => set((s) => ({ textures: [...s.textures, item], selectedTextureId: item.id, brushTip: 'textured', activeTool: 'brush', isDirty: true })),
    addCustomBrush: (item) => set((s) => ({ customBrushes: [...s.customBrushes, item], selectedCustomBrushId: item.id, brushTip: 'custom', activeTool: 'brush', isDirty: true })),
    selectCustomBrush: (id) => set({ selectedCustomBrushId: id, brushTip: 'custom', activeTool: 'brush' }),
    addCustomFont: (item) => set((s) => ({ fonts: [...s.fonts, item], writeFont: item.family, isDirty: true })),
    addCustomStamps: (items) => { const first = items[0]; set((s) => ({ stamps: [...s.stamps, ...items], selectedStampId: first?.id ?? s.selectedStampId, activeTool: 'stamp', isDirty: true })); },
    setActiveLayerId: (activeLayerId) => set({ activeLayerId }),
    setActiveAreaSelection: (activeAreaSelection) => set({ activeAreaSelection }),
    openExportModal: () => set({ isExportModalOpen: true }),
    closeExportModal: () => set({ isExportModalOpen: false }),
    openElevate3dModal: () => set({ isElevate3dModalOpen: true }),
    closeElevate3dModal: () => set({ isElevate3dModalOpen: false }),

    ...createLayerActions(markDirtySet as typeof set, get),
    ...createNodeActions(markDirtySet as typeof set, get),

    commitRasterStroke: (layerId, rect, before, after) => {
      pushHistoryCommand({ type: 'raster-patch', layerId, rect, before, after });
      set((s) => ({ isDirty: true, rasterVersion: s.rasterVersion + 1, ...getHistoryFlags() }));
    },
    undo: () => {
      const cmd = popUndoCommand(); if (!cmd) return;
      set((s) => ({ ...applyHistoryCommand(s, cmd, 'undo'), isDirty: true, ...getHistoryFlags() }));
    },
    redo: () => {
      const cmd = popRedoCommand(); if (!cmd) return;
      set((s) => ({ ...applyHistoryCommand(s, cmd, 'redo'), isDirty: true, ...getHistoryFlags() }));
    },
  };
});

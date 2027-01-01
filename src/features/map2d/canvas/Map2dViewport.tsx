import { useCallback, useEffect, useRef, useState } from 'react';
import type Konva from 'konva';
import { Stage } from 'react-konva';
import { useAppStore } from '../../../shared/store/useAppStore';
import { useTranslation } from '../../../shared/i18n';
import { Map2dCartographyOverlay } from '../cartography/Map2dCartographyOverlay';
import { useCartographyStore } from '../cartography/useCartographyStore';
import { createCheckerboardCanvas } from './rasterRegistry';
import { Map2dTextEditorOverlay } from './Map2dTextEditorOverlay';
import {
  DocumentBackdropLayer,
  DocumentContentLayers,
  readThemePalette,
} from './Map2dViewportLayers';
import { Map2dSelectionOverlay } from './Map2dSelectionOverlay';
import { Map2dViewportStatusBar } from './Map2dViewportStatusBar';
import { useViewportPointer } from './useViewportPointer';
import { computeRotatedTopLeft, getStampPlacementDimensions } from './viewportHelpers';
import { useMap2dStore } from '../store/useMap2dStore';
import type { CanvasPoint, DirtyRect, Map2dObjectNode, TextEditSession } from '../types';

interface Map2dViewportProps {
  isSpacePanning: boolean;
}

export function Map2dViewport({ isSpacePanning }: Map2dViewportProps) {
  const { t } = useTranslation();
  const showToast = useAppStore((state) => state.showToast);
  const theme = useAppStore((state) => state.preferences.theme);

  const containerRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<Konva.Stage | null>(null);
  const rasterLayerRefs = useRef<Map<string, Konva.Layer>>(new Map());
  const objectNodeRefs = useRef<Map<string, Konva.Node>>(new Map());
  const cursorCircleRef = useRef<Konva.Circle | null>(null);
  const cursorRectRef = useRef<Konva.Rect | null>(null);
  const stampGhostRef = useRef<Konva.Image | null>(null);
  const brushGhostRef = useRef<Konva.Image | null>(null);
  const dragStartRef = useRef<{ nodeId: string; x: number; y: number } | null>(null);

  const width = useMap2dStore((state) => state.width);
  const height = useMap2dStore((state) => state.height);
  const zoom = useMap2dStore((state) => state.zoom);
  const panX = useMap2dStore((state) => state.panX);
  const panY = useMap2dStore((state) => state.panY);
  const viewportWidth = useMap2dStore((state) => state.viewportWidth);
  const viewportHeight = useMap2dStore((state) => state.viewportHeight);
  const activeTool = useMap2dStore((state) => state.activeTool);
  const stampSize = useMap2dStore((state) => state.stampSize);
  const stampRotation = useMap2dStore((state) => state.stampRotation);
  const stampRandomAngle = useMap2dStore((state) => state.stampRandomAngle);
  const layers = useMap2dStore((state) => state.layers);
  const objectNodes = useMap2dStore((state) => state.objectNodes);
  const selectedNodeIds = useMap2dStore((state) => state.selectedNodeIds);
  const activeAreaSelection = useMap2dStore((state) => state.activeAreaSelection);
  const rasterVersion = useMap2dStore((state) => state.rasterVersion);

  const setViewportSize = useMap2dStore((state) => state.setViewportSize);
  const setSelectedNodeIds = useMap2dStore((state) => state.setSelectedNodeIds);
  const toggleNodeSelection = useMap2dStore((state) => state.toggleNodeSelection);
  const commitNodesTransform = useMap2dStore((state) => state.commitNodesTransform);
  const addStampNode = useMap2dStore((state) => state.addStampNode);

  const [palette, setPalette] = useState(readThemePalette);
  const [checkerImage, setCheckerImage] = useState<HTMLImageElement | null>(null);
  const [editSession, setEditSession] = useState<TextEditSession | null>(null);
  const [draftRect, setDraftRect] = useState<DirtyRect | null>(null);
  const [draftPolygon, setDraftPolygon] = useState<CanvasPoint[] | null>(null);

  useEffect(() => {
    const next = readThemePalette();
    setPalette(next);
    const canvas = createCheckerboardCanvas(next.checkerA, next.checkerB, 14);
    const img = new window.Image();
    img.onload = () => setCheckerImage(img);
    img.src = canvas.toDataURL('image/png');
  }, [theme]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      setViewportSize(Math.floor(rect.width), Math.floor(rect.height));
    };
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(container);
    return () => observer.disconnect();
  }, [setViewportSize]);

  useEffect(() => {
    rasterLayerRefs.current.forEach((layer) => layer.batchDraw());
  }, [rasterVersion, layers]);

  const scale = zoom / 100;
  const isPanMode = activeTool === 'pan' || isSpacePanning;
  const isBrushLike = activeTool === 'brush' || activeTool === 'eraser' || activeTool === 'morph';
  const showCursorPreview = isBrushLike && !isPanMode && !editSession;
  const nodesInteractive =
    (activeTool === 'singleStamp' || activeTool === 'multiSelect' || activeTool === 'write') &&
    !isPanMode;

  const {
    handlePointerDown,
    handlePointerMove,
    handleWheel,
    finishInteraction,
    updatePointerPreviews,
    resolveForTool,
  } = useViewportPointer({
    stageRef,
    rasterLayerRefs,
    cursorCircleRef,
    cursorRectRef,
    stampGhostRef,
    brushGhostRef,
    isPanMode,
    isBrushLike,
    showCursorPreview,
    editSession,
    setEditSession,
    setDraftRect,
    setDraftPolygon,
  });

  const handleDropStamp = (event: React.DragEvent<HTMLElement>) => {
    event.preventDefault();
    const plain = event.dataTransfer.getData('text/plain');
    const stampId =
      event.dataTransfer.getData('application/x-wb-stamp-id') ||
      (plain.startsWith('wb2d-stamp:') ? plain.slice(11) : '');
    const container = containerRef.current;
    if (!stampId || !container) return;
    const rect = container.getBoundingClientRect();
    const mapX = (event.clientX - rect.left - panX) / scale;
    const mapY = (event.clientY - rect.top - panY) / scale;
    const layerId = resolveForTool('object');
    if (!layerId) return;
    const dims = getStampPlacementDimensions(stampId, stampSize);
    const rotation = stampRandomAngle ? Math.floor(Math.random() * 360) : stampRotation;
    const pos = computeRotatedTopLeft(mapX, mapY, dims.width, dims.height, rotation);
    addStampNode({
      layerId,
      stampId,
      x: pos.x,
      y: pos.y,
      width: dims.width,
      height: dims.height,
      opacity: 100,
      rotation,
    });
  };

  const handleNodeClick = useCallback(
    (nodeId: string, shiftKey: boolean) => {
      if (activeTool === 'multiSelect' && shiftKey) {
        toggleNodeSelection(nodeId);
      } else {
        setSelectedNodeIds([nodeId]);
      }
    },
    [activeTool, setSelectedNodeIds, toggleNodeSelection],
  );

  const handleEditTextNode = useCallback(
    (nodeId: string, locked: boolean) => {
      if (locked) {
        showToast(t('map2d.layerLockedNotice'));
        return;
      }
      setSelectedNodeIds([nodeId]);
      setEditSession({ mode: 'edit', nodeId });
    },
    [setSelectedNodeIds, showToast, t],
  );

  const handleNodeDragStart = useCallback((node: Map2dObjectNode) => {
    dragStartRef.current = { nodeId: node.id, x: node.x, y: node.y };
  }, []);

  const handleNodeDragEnd = useCallback(
    (nodeId: string, nx: number, ny: number) => {
      const start = dragStartRef.current;
      dragStartRef.current = null;
      if (!start || start.nodeId !== nodeId) return;
      if (Math.abs(start.x - nx) <= 0.25 && Math.abs(start.y - ny) <= 0.25) return;
      commitNodesTransform([
        { nodeId, before: { x: start.x, y: start.y }, after: { x: nx, y: ny } },
      ]);
    },
    [commitNodesTransform],
  );

  const cursorClass = isPanMode
    ? 'cursor-grab'
    : isBrushLike
      ? 'cursor-none'
      : activeTool === 'write'
        ? 'cursor-text'
        : activeTool === 'lasso' || activeTool === 'lassoFill' || activeTool === 'square' || activeTool === 'bucketFill' || activeTool === 'path' || activeTool === 'cartoStamp'
          ? 'cursor-crosshair'
          : 'cursor-default';

  return (
    <main
      ref={containerRef}
      onPointerDown={() => {
        const el = document.activeElement;
        if (el instanceof HTMLElement && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')) {
          el.blur();
        }
      }}
      onDragOver={(event) => {
        const types = event.dataTransfer.types;
        if (types.includes('application/x-wb-stamp-id') || types.includes('text/plain')) {
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
        }
      }}
      onDrop={handleDropStamp}
      className={`relative flex min-h-0 min-w-0 flex-1 overflow-hidden bg-canvas ${cursorClass}`}
    >
      {viewportWidth > 0 && viewportHeight > 0 && (
        <Stage
          ref={stageRef}
          width={viewportWidth}
          height={viewportHeight}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishInteraction}
          onPointerLeave={() => { updatePointerPreviews(null); useCartographyStore.getState().setHoverPoint(null); }}
          onWheel={handleWheel}
        >
          <DocumentBackdropLayer
            width={width}
            height={height}
            panX={panX}
            panY={panY}
            scale={scale}
            palette={palette}
            checkerImage={checkerImage}
          />
          <DocumentContentLayers
            layers={layers}
            objectNodes={objectNodes}
            width={width}
            height={height}
            panX={panX}
            panY={panY}
            scale={scale}
            nodesInteractive={nodesInteractive}
            editSession={editSession}
            rasterLayerRefs={rasterLayerRefs}
            objectNodeRefs={objectNodeRefs}
            onNodeClick={handleNodeClick}
            onEditTextNode={handleEditTextNode}
            onNodeDragStart={handleNodeDragStart}
            onNodeDragEnd={handleNodeDragEnd}
          />
          <Map2dCartographyOverlay width={width} height={height} panX={panX} panY={panY} scale={scale} />
          <Map2dSelectionOverlay
            panX={panX}
            panY={panY}
            scale={scale}
            palette={palette}
            activeAreaSelection={activeAreaSelection}
            draftRect={draftRect}
            draftPolygon={draftPolygon}
            draftPolygonClosed={activeTool === 'lassoFill'}
            selectedNodeIds={selectedNodeIds}
            objectNodes={objectNodes}
            layers={layers}
            editSession={editSession}
            objectNodeRefs={objectNodeRefs}
            cursorCircleRef={cursorCircleRef}
            cursorRectRef={cursorRectRef}
            stampGhostRef={stampGhostRef}
            brushGhostRef={brushGhostRef}
            onCommitTransform={commitNodesTransform}
          />
        </Stage>
      )}
      {editSession && (
        <Map2dTextEditorOverlay session={editSession} onClose={() => setEditSession(null)} />
      )}
      <Map2dViewportStatusBar />
    </main>
  );
}

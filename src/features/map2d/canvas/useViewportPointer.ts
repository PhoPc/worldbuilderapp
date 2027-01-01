import { useCallback, useEffect, useRef } from 'react';
import type Konva from 'konva';
import { useAppStore } from '../../../shared/store/useAppStore';
import { useTranslation } from '../../../shared/i18n';
import { handleCartographyPointerDown, handleCartographyPointerMove } from '../cartography/cartographyPointerHandlers';
import { useCartographyStore } from '../cartography/useCartographyStore';
import { beginStroke, cancelActiveStroke, continueStroke, endStroke, isStrokeActive } from './brushEngine';
import { executeBucketFill, executeLassoFill } from './fillEngine';
import { beginMorphStroke, cancelActiveMorphStroke, endMorphStroke, isMorphStrokeActive } from './morphEngine';
import { clampRectToBounds, polygonBounds, rectFromPoints } from './selectionGeometry';
import { useMorphRafQueue } from './useMorphRafQueue';
import {
  computeRotatedTopLeft,
  findSelectableNodeIdsInPolygon,
  findSelectableNodeIdsInRect,
  getStampPlacementDimensions,
} from './viewportHelpers';
import { updateViewportPointerPreviews } from './viewportPreviews';
import { useMap2dStore, MAX_ZOOM, MIN_ZOOM } from '../store/useMap2dStore';
import type { CanvasPoint, DirtyRect, LayerKind, TextEditSession } from '../types';

interface UseViewportPointerParams {
  stageRef: React.MutableRefObject<Konva.Stage | null>;
  rasterLayerRefs: React.MutableRefObject<Map<string, Konva.Layer>>;
  cursorCircleRef: React.MutableRefObject<Konva.Circle | null>;
  cursorRectRef: React.MutableRefObject<Konva.Rect | null>;
  stampGhostRef: React.MutableRefObject<Konva.Image | null>;
  brushGhostRef: React.MutableRefObject<Konva.Image | null>;
  isPanMode: boolean;
  isBrushLike: boolean;
  showCursorPreview: boolean;
  editSession: TextEditSession | null;
  setEditSession: (session: TextEditSession | null) => void;
  setDraftRect: (rect: DirtyRect | null) => void;
  setDraftPolygon: (points: CanvasPoint[] | null) => void;
}

export function useViewportPointer({
  stageRef, rasterLayerRefs, cursorCircleRef, cursorRectRef, stampGhostRef, brushGhostRef,
  isPanMode, isBrushLike, showCursorPreview, editSession, setEditSession, setDraftRect, setDraftPolygon,
}: UseViewportPointerParams) {
  const { t } = useTranslation();
  const showToast = useAppStore((state) => state.showToast);

  const activeStrokeLayerIdRef = useRef<string | null>(null);
  const { queueMorphPoint, flushMorphNow, cancelMorphQueue } = useMorphRafQueue(rasterLayerRefs, activeStrokeLayerIdRef);
  const panDragRef = useRef<{ startX: number; startY: number; panX: number; panY: number } | null>(null);
  const marqueeRef = useRef<{ start: CanvasPoint; current: CanvasPoint; shiftKey: boolean; mode: 'multiSelect' | 'square' } | null>(null);
  const polygonRef = useRef<{ points: CanvasPoint[]; mode: 'lasso' | 'lassoFill' } | null>(null);

  const width = useMap2dStore((state) => state.width);
  const height = useMap2dStore((state) => state.height);
  const zoom = useMap2dStore((state) => state.zoom);
  const panX = useMap2dStore((state) => state.panX);
  const panY = useMap2dStore((state) => state.panY);
  const activeTool = useMap2dStore((state) => state.activeTool);
  const brushTip = useMap2dStore((state) => state.brushTip);
  const brushOpacity = useMap2dStore((state) => state.brushOpacity);
  const brushSize = useMap2dStore((state) => state.brushSize);
  const morphMode = useMap2dStore((state) => state.morphMode);
  const morphSize = useMap2dStore((state) => state.morphSize);
  const morphStrength = useMap2dStore((state) => state.morphStrength);
  const morphHardness = useMap2dStore((state) => state.morphHardness);
  const eraserStyle = useMap2dStore((state) => state.eraserStyle);
  const eraserOpacity = useMap2dStore((state) => state.eraserOpacity);
  const eraserSize = useMap2dStore((state) => state.eraserSize);
  const fillMode = useMap2dStore((state) => state.fillMode);
  const fillOpacity = useMap2dStore((state) => state.fillOpacity);
  const bucketTolerance = useMap2dStore((state) => state.bucketTolerance);
  const stampSize = useMap2dStore((state) => state.stampSize);
  const stampRotation = useMap2dStore((state) => state.stampRotation);
  const stampRandomAngle = useMap2dStore((state) => state.stampRandomAngle);
  const selectedColorHex = useMap2dStore((state) => state.selectedColorHex);
  const selectedTextureId = useMap2dStore((state) => state.selectedTextureId);
  const selectedCustomBrushId = useMap2dStore((state) => state.selectedCustomBrushId);
  const selectedStampId = useMap2dStore((state) => state.selectedStampId);

  const setViewportTransform = useMap2dStore((state) => state.setViewportTransform);
  const resolveTargetLayer = useMap2dStore((state) => state.resolveTargetLayer);
  const commitRasterStroke = useMap2dStore((state) => state.commitRasterStroke);
  const setSelectedNodeIds = useMap2dStore((state) => state.setSelectedNodeIds);
  const setActiveAreaSelection = useMap2dStore((state) => state.setActiveAreaSelection);
  const addStampNode = useMap2dStore((state) => state.addStampNode);

  const scale = zoom / 100;

  const getMapPoint = (stage: Konva.Stage): CanvasPoint | null => {
    const pointer = stage.getPointerPosition();
    return pointer ? { x: (pointer.x - panX) / scale, y: (pointer.y - panY) / scale } : null;
  };

  const resolveForTool = useCallback(
    (requiredKind: LayerKind): string | null => {
      const result = resolveTargetLayer(requiredKind, (index) =>
        requiredKind === 'raster'
          ? t('map2d.rasterLayerPrefix', { index })
          : t('map2d.objectLayerPrefix', { index }),
      );
      if (!result.ok || !result.layerId) {
        showToast(result.reason === 'locked' ? t('map2d.layerLockedNotice') : t('map2d.layerHiddenNotice'));
        return null;
      }
      if (result.autoSwitched && result.layerName) showToast(t('map2d.layerAutoSwitched', { name: result.layerName }));
      else if (result.autoCreated && result.layerName) showToast(t('map2d.layerAutoCreated', { name: result.layerName }));
      return result.layerId;
    },
    [resolveTargetLayer, showToast, t],
  );

  const updatePointerPreviews = (pointer: CanvasPoint | null) => {
    updateViewportPointerPreviews({
      pointer,
      circle: cursorCircleRef.current,
      rect: cursorRectRef.current,
      ghost: stampGhostRef.current,
      brushGhost: brushGhostRef.current,
      activeTool, isPanMode, hasEditSession: Boolean(editSession), showCursorPreview,
      panX, panY, scale,
      selectedStampId, stampSize, stampRotation, stampRandomAngle,
      brushTip, brushSize, morphSize, selectedCustomBrushId, selectedColorHex, eraserStyle, eraserSize,
    });
  };

  const finishInteraction = useCallback(() => {
    if (isStrokeActive()) {
      const patch = endStroke(); const layerId = activeStrokeLayerIdRef.current; activeStrokeLayerIdRef.current = null;
      if (layerId) rasterLayerRefs.current.get(layerId)?.batchDraw();
      if (patch) commitRasterStroke(patch.layerId, patch.rect, patch.before, patch.after);
    }
    if (isMorphStrokeActive()) {
      flushMorphNow();
      const patch = endMorphStroke(); const layerId = activeStrokeLayerIdRef.current; activeStrokeLayerIdRef.current = null;
      if (layerId) rasterLayerRefs.current.get(layerId)?.batchDraw();
      if (patch) commitRasterStroke(patch.layerId, patch.rect, patch.before, patch.after);
    }
    if (marqueeRef.current) {
      const { start, current, shiftKey, mode } = marqueeRef.current;
      marqueeRef.current = null;
      setDraftRect(null);
      const raw = rectFromPoints(start, current);
      if (raw.width >= 3 || raw.height >= 3) {
        const state = useMap2dStore.getState();
        const hitIds = findSelectableNodeIdsInRect(state.objectNodes, state.layers, raw);
        setSelectedNodeIds(shiftKey ? [...state.selectedNodeIds, ...hitIds] : hitIds);
        if (mode === 'square') {
          const clamped = clampRectToBounds(raw, state.width, state.height);
          setActiveAreaSelection(clamped ? { kind: 'rect', ...clamped, bounds: clamped } : null);
        }
      } else if (mode === 'square') { setActiveAreaSelection(null); setSelectedNodeIds([]); }
      else if (!shiftKey) setSelectedNodeIds([]);
    }
    if (polygonRef.current) {
      const { points, mode } = polygonRef.current;
      polygonRef.current = null;
      setDraftPolygon(null);
      if (points.length >= 3) {
        if (mode === 'lasso') {
          const state = useMap2dStore.getState();
          const bounds = polygonBounds(points);
          const clamped = bounds ? clampRectToBounds(bounds, state.width, state.height) : null;
          if (clamped) {
            setActiveAreaSelection({ kind: 'polygon', points, bounds: clamped });
            setSelectedNodeIds(findSelectableNodeIdsInPolygon(state.objectNodes, state.layers, points));
          }
        } else {
          const layerId = resolveForTool('raster');
          if (layerId) {
            const state = useMap2dStore.getState();
            const patch = executeLassoFill({
              layerId, points, mode: state.fillMode, colorHex: state.selectedColorHex,
              textureId: state.selectedTextureId, opacity: state.fillOpacity,
            });
            if (patch) { rasterLayerRefs.current.get(layerId)?.batchDraw(); commitRasterStroke(patch.layerId, patch.rect, patch.before, patch.after); }
          }
        }
      }
    }
  }, [commitRasterStroke, flushMorphNow, rasterLayerRefs, resolveForTool, setActiveAreaSelection, setDraftPolygon, setDraftRect, setSelectedNodeIds]);

  useEffect(() => {
    const onUp = () => { panDragRef.current = null; finishInteraction(); };
    const onBlur = () => { panDragRef.current = null; marqueeRef.current = null; polygonRef.current = null; setDraftRect(null); setDraftPolygon(null); cancelMorphQueue(); cancelActiveStroke(); cancelActiveMorphStroke(); };
    window.addEventListener('pointerup', onUp);
    window.addEventListener('blur', onBlur);
    return () => { window.removeEventListener('pointerup', onUp); window.removeEventListener('blur', onBlur); };
  }, [cancelMorphQueue, finishInteraction, setDraftPolygon, setDraftRect]);

  const handlePointerDown = (event: Konva.KonvaEventObject<PointerEvent>) => {
    const stage = stageRef.current;
    if (!stage || editSession) return;
    const pointer = stage.getPointerPosition();
    if (!pointer) return;
    if (event.evt.button === 1 || isPanMode) { panDragRef.current = { startX: pointer.x, startY: pointer.y, panX, panY }; return; }
    if (event.evt.button !== 0) return;
    const mapPt = getMapPoint(stage);
    if (!mapPt) return;
    if (handleCartographyPointerDown(activeTool, mapPt, resolveForTool)) return;
    if (activeTool === 'stamp') {
      const layerId = resolveForTool('object');
      if (!layerId) return;
      const dims = getStampPlacementDimensions(selectedStampId, stampSize);
      const rotation = stampRandomAngle ? Math.floor(Math.random() * 360) : stampRotation;
      const pos = computeRotatedTopLeft(mapPt.x, mapPt.y, dims.width, dims.height, rotation);
      addStampNode({ layerId, stampId: selectedStampId, x: pos.x, y: pos.y, width: dims.width, height: dims.height, opacity: 100, rotation });
      return;
    }
    if (activeTool === 'singleStamp') { if (event.target === stage) setSelectedNodeIds([]); return; }
    if (activeTool === 'multiSelect' || activeTool === 'square') {
      if (event.target !== stage) return;
      marqueeRef.current = { start: mapPt, current: mapPt, shiftKey: event.evt.shiftKey, mode: activeTool };
      setDraftRect({ x: mapPt.x, y: mapPt.y, width: 0, height: 0 });
      return;
    }
    if (activeTool === 'lasso' || activeTool === 'lassoFill') {
      polygonRef.current = { points: [mapPt], mode: activeTool };
      setDraftPolygon([mapPt]);
      return;
    }
    if (activeTool === 'bucketFill') {
      const layerId = resolveForTool('raster');
      if (!layerId) return;
      const patch = executeBucketFill({
        layerId, seedPoint: mapPt, tolerance: bucketTolerance, mode: fillMode,
        colorHex: selectedColorHex, textureId: selectedTextureId, opacity: fillOpacity,
        areaSelection: useMap2dStore.getState().activeAreaSelection,
      });
      if (patch) { rasterLayerRefs.current.get(layerId)?.batchDraw(); commitRasterStroke(patch.layerId, patch.rect, patch.before, patch.after); }
      return;
    }
    if (activeTool === 'morph') {
      const layerId = resolveForTool('raster');
      if (!layerId) return;
      setSelectedNodeIds([]);
      if (beginMorphStroke({ layerId, mode: morphMode, size: morphSize, strength: morphStrength, hardness: morphHardness }, mapPt)) {
        activeStrokeLayerIdRef.current = layerId;
        rasterLayerRefs.current.get(layerId)?.batchDraw();
      }
      return;
    }
    if (isBrushLike) {
      const layerId = resolveForTool('raster');
      if (!layerId) return;
      setSelectedNodeIds([]);
      if (beginStroke({ layerId, mode: activeTool === 'eraser' ? 'eraser' : 'brush', brushTip, eraserStyle, size: activeTool === 'eraser' ? eraserSize : brushSize, opacity: activeTool === 'eraser' ? eraserOpacity : brushOpacity, colorHex: selectedColorHex, textureId: selectedTextureId, customBrushId: selectedCustomBrushId, symmetryMode: useCartographyStore.getState().symmetryMode }, mapPt)) {
        activeStrokeLayerIdRef.current = layerId; rasterLayerRefs.current.get(layerId)?.batchDraw();
      }
      return;
    }
    if (activeTool === 'write' && event.target === stage) {
      event.evt.preventDefault();
      if (mapPt.x < 0 || mapPt.y < 0 || mapPt.x > width || mapPt.y > height) { setSelectedNodeIds([]); return; }
      const layerId = resolveForTool('object');
      if (!layerId) return;
      setSelectedNodeIds([]);
      const nextSession: TextEditSession = { mode: 'create', layerId, x: Math.round(mapPt.x), y: Math.round(mapPt.y) };
      window.requestAnimationFrame(() => setEditSession(nextSession));
    }
  };

  const handlePointerMove = () => {
    const stage = stageRef.current;
    if (!stage) return;
    const pointer = stage.getPointerPosition();
    updatePointerPreviews(pointer);
    if (panDragRef.current && pointer) {
      setViewportTransform(zoom, panDragRef.current.panX + (pointer.x - panDragRef.current.startX), panDragRef.current.panY + (pointer.y - panDragRef.current.startY));
      return;
    }
    const mapPt = getMapPoint(stage);
    if (!mapPt) return;
    if (handleCartographyPointerMove(activeTool, mapPt)) return;
    if (marqueeRef.current) { marqueeRef.current.current = mapPt; setDraftRect(rectFromPoints(marqueeRef.current.start, mapPt)); return; }
    if (polygonRef.current) {
      const pts = polygonRef.current.points;
      const last = pts[pts.length - 1];
      if (!last || Math.hypot(mapPt.x - last.x, mapPt.y - last.y) >= 4) { pts.push(mapPt); setDraftPolygon([...pts]); }
      return;
    }
    if (isStrokeActive()) {
      continueStroke(mapPt);
      const layerId = activeStrokeLayerIdRef.current;
      if (layerId) rasterLayerRefs.current.get(layerId)?.batchDraw();
    } else if (isMorphStrokeActive()) {
      queueMorphPoint(mapPt);
    }
  };

  const handleWheel = (event: Konva.KonvaEventObject<WheelEvent>) => {
    event.evt.preventDefault();
    const pointer = stageRef.current?.getPointerPosition();
    if (!pointer) return;
    const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom * (event.evt.deltaY < 0 ? 1.12 : 1 / 1.12)));
    const nextScale = nextZoom / 100;
    setViewportTransform(nextZoom, pointer.x - ((pointer.x - panX) / scale) * nextScale, pointer.y - ((pointer.y - panY) / scale) * nextScale);
  };

  return { handlePointerDown, handlePointerMove, handleWheel, finishInteraction, updatePointerPreviews, resolveForTool };
}

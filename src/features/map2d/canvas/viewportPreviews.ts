import type Konva from 'konva';
import type { BrushTip, CanvasPoint, EraserStyle, Map2dTool } from '../types';
import { getCustomBrushDimensions, getTintedBrushCanvas } from './customBrushRegistry';
import { getStampCanvas } from './stampRegistry';
import { computeRotatedTopLeft, getStampPlacementDimensions } from './viewportHelpers';

interface PreviewUpdateParams {
  pointer: CanvasPoint | null;
  circle: Konva.Circle | null;
  rect: Konva.Rect | null;
  ghost: Konva.Image | null;
  brushGhost: Konva.Image | null;
  activeTool: Map2dTool;
  isPanMode: boolean;
  hasEditSession: boolean;
  showCursorPreview: boolean;
  panX: number;
  panY: number;
  scale: number;
  selectedStampId: string;
  stampSize: number;
  stampRotation: number;
  stampRandomAngle: boolean;
  brushTip: BrushTip;
  brushSize: number;
  morphSize?: number;
  selectedCustomBrushId: string | null;
  selectedColorHex: string;
  eraserStyle: EraserStyle;
  eraserSize: number;
}

export function updateViewportPointerPreviews(params: PreviewUpdateParams): void {
  const {
    pointer,
    circle,
    rect,
    ghost,
    brushGhost,
    activeTool,
    isPanMode,
    hasEditSession,
    showCursorPreview,
    panX,
    panY,
    scale,
    selectedStampId,
    stampSize,
    stampRotation,
    stampRandomAngle,
    brushTip,
    brushSize,
    morphSize,
    selectedCustomBrushId,
    selectedColorHex,
    eraserStyle,
    eraserSize,
  } = params;

  const layer = circle?.getLayer() ?? ghost?.getLayer() ?? brushGhost?.getLayer();
  if (!pointer) {
    circle?.visible(false);
    rect?.visible(false);
    ghost?.visible(false);
    brushGhost?.visible(false);
    layer?.batchDraw();
    return;
  }

  if (activeTool === 'stamp' && !isPanMode && !hasEditSession && ghost) {
    circle?.visible(false);
    rect?.visible(false);
    brushGhost?.visible(false);
    const stampCanvas = getStampCanvas(selectedStampId);
    if (stampCanvas) {
      const dims = getStampPlacementDimensions(selectedStampId, stampSize);
      const mapPt = { x: (pointer.x - panX) / scale, y: (pointer.y - panY) / scale };
      const angle = stampRandomAngle ? 0 : stampRotation;
      const topLeft = computeRotatedTopLeft(mapPt.x, mapPt.y, dims.width, dims.height, angle);
      ghost.image(stampCanvas);
      ghost.position({ x: panX + topLeft.x * scale, y: panY + topLeft.y * scale });
      ghost.size({ width: dims.width * scale, height: dims.height * scale });
      ghost.rotation(angle);
      ghost.visible(true);
    } else {
      ghost.visible(false);
    }
    layer?.batchDraw();
    return;
  }

  ghost?.visible(false);
  if (!showCursorPreview) {
    circle?.visible(false);
    rect?.visible(false);
    brushGhost?.visible(false);
    layer?.batchDraw();
    return;
  }

  if (activeTool === 'brush' && brushTip === 'custom' && selectedCustomBrushId && brushGhost) {
    circle?.visible(false);
    const tinted = getTintedBrushCanvas(selectedCustomBrushId, selectedColorHex);
    if (tinted) {
      const dims = getCustomBrushDimensions(selectedCustomBrushId, brushSize);
      const w = Math.max(2, dims.width * scale);
      const h = Math.max(2, dims.height * scale);
      brushGhost.image(tinted);
      brushGhost.position({ x: pointer.x - w / 2, y: pointer.y - h / 2 });
      brushGhost.size({ width: w, height: h });
      brushGhost.visible(true);
      if (rect) {
        rect.position({ x: pointer.x - w / 2, y: pointer.y - h / 2 });
        rect.size({ width: w, height: h });
        rect.visible(true);
      }
      layer?.batchDraw();
      return;
    }
  }

  brushGhost?.visible(false);
  const size =
    activeTool === 'eraser' ? eraserSize : activeTool === 'morph' ? (morphSize ?? 64) : brushSize;
  const screenSize = Math.max(2, size * scale);
  const isSquare =
    (activeTool === 'brush' && brushTip === 'square') ||
    (activeTool === 'eraser' && eraserStyle === 'square');
  if (isSquare && rect && circle) {
    circle.visible(false);
    rect.position({ x: pointer.x - screenSize / 2, y: pointer.y - screenSize / 2 });
    rect.size({ width: screenSize, height: screenSize });
    rect.visible(true);
  } else if (circle && rect) {
    rect.visible(false);
    circle.position({ x: pointer.x, y: pointer.y });
    circle.radius(screenSize / 2);
    circle.visible(true);
  }
  layer?.batchDraw();
}

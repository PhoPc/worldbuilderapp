import { memo, useMemo } from 'react';
import { Circle, Group, Image as KonvaImage, Layer, Line } from 'react-konva';
import { useMap2dStore } from '../store/useMap2dStore';
import { renderCartoStampToCanvas } from './cartographyStamps';
import { computePathDirtyRect, drawCartographyPath } from './pathEngine';
import { getSymmetryGuideLines } from './symmetryMath';
import { useCartographyStore } from './useCartographyStore';

interface Map2dCartographyOverlayProps {
  width: number;
  height: number;
  panX: number;
  panY: number;
  scale: number;
}

export const Map2dCartographyOverlay = memo(function Map2dCartographyOverlay({
  width,
  height,
  panX,
  panY,
  scale,
}: Map2dCartographyOverlayProps) {
  const activeTool = useMap2dStore((s) => s.activeTool);
  const symmetryMode = useCartographyStore((s) => s.symmetryMode);
  const pathPoints = useCartographyStore((s) => s.pathPoints);
  const pathSettings = useCartographyStore((s) => s.pathSettings);
  const movePathPoint = useCartographyStore((s) => s.movePathPoint);
  const stampSettings = useCartographyStore((s) => s.stampSettings);
  const hoverPoint = useCartographyStore((s) => s.hoverPoint);

  const showSymmetry =
    symmetryMode !== 'off' && (activeTool === 'brush' || activeTool === 'eraser');
  const guideLines = useMemo(
    () => (showSymmetry ? getSymmetryGuideLines(width, height, symmetryMode) : []),
    [showSymmetry, width, height, symmetryMode],
  );

  const pathPreview = useMemo(() => {
    if (activeTool !== 'path' || pathPoints.length < 2) return null;
    const rect = computePathDirtyRect(pathPoints, pathSettings, width, height);
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    const canvas = document.createElement('canvas');
    canvas.width = rect.width;
    canvas.height = rect.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const shifted = pathPoints.map((pt) => ({ x: pt.x - rect.x, y: pt.y - rect.y }));
    drawCartographyPath(ctx, shifted, pathSettings);
    return { canvas, rect };
  }, [activeTool, pathPoints, pathSettings, width, height]);

  const stampGhostCanvas = useMemo(() => {
    if (activeTool !== 'cartoStamp') return null;
    return renderCartoStampToCanvas(stampSettings);
  }, [activeTool, stampSettings]);

  if (!showSymmetry && activeTool !== 'path' && activeTool !== 'cartoStamp') return null;

  const invScale = 1 / Math.max(0.1, scale);
  const handleRadius = Math.max(4, 6 * invScale);

  return (
    <Layer listening={activeTool === 'path'}>
      <Group x={panX} y={panY} scaleX={scale} scaleY={scale}>
        {guideLines.map((seg, i) => (
          <Line
            key={i}
            points={[seg.x1, seg.y1, seg.x2, seg.y2]}
            stroke="#f59e0b"
            strokeWidth={Math.max(1, 1.25 * invScale)}
            opacity={0.6}
            dash={[6 * invScale, 5 * invScale]}
            listening={false}
          />
        ))}

        {pathPreview && (
          <KonvaImage
            image={pathPreview.canvas}
            x={pathPreview.rect.x}
            y={pathPreview.rect.y}
            width={pathPreview.rect.width}
            height={pathPreview.rect.height}
            opacity={0.9}
            listening={false}
          />
        )}

        {activeTool === 'path' && pathPoints.length >= 2 && (
          <Line
            points={pathPoints.flatMap((p) => [p.x, p.y])}
            closed={pathSettings.closed && pathPoints.length >= 3}
            stroke="rgba(245, 158, 11, 0.55)"
            strokeWidth={Math.max(1, 1 * invScale)}
            dash={[4 * invScale, 4 * invScale]}
            listening={false}
          />
        )}

        {activeTool === 'path' &&
          pathPoints.map((pt, idx) => (
            <Circle
              key={idx}
              x={pt.x}
              y={pt.y}
              radius={handleRadius}
              fill={idx === 0 ? '#f59e0b' : '#ffffff'}
              stroke="#1e293b"
              strokeWidth={Math.max(1, 1.5 * invScale)}
              draggable
              onMouseDown={(e) => {
                e.cancelBubble = true;
              }}
              onPointerDown={(e) => {
                e.cancelBubble = true;
              }}
              onDragStart={(e) => {
                e.cancelBubble = true;
              }}
              onDragMove={(e) => {
                e.cancelBubble = true;
                movePathPoint(idx, { x: e.target.x(), y: e.target.y() });
              }}
              onDragEnd={(e) => {
                e.cancelBubble = true;
              }}
            />
          ))}

        {activeTool === 'cartoStamp' && hoverPoint && stampGhostCanvas && (
          <KonvaImage
            image={stampGhostCanvas}
            x={Math.round(hoverPoint.x - stampGhostCanvas.width * 0.5)}
            y={Math.round(hoverPoint.y - stampGhostCanvas.height * 0.5)}
            width={stampGhostCanvas.width}
            height={stampGhostCanvas.height}
            opacity={0.62}
            listening={false}
          />
        )}
      </Group>
    </Layer>
  );
});

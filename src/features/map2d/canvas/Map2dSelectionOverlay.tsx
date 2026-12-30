import { memo, useEffect, useRef } from 'react';
import type Konva from 'konva';
import {
  Circle,
  Group,
  Image as KonvaImage,
  Layer,
  Line,
  Rect,
  Transformer,
} from 'react-konva';
import type {
  CanvasPoint,
  DirtyRect,
  Map2dAreaSelection,
  Map2dLayerItem,
  Map2dObjectNode,
  NodeChangeEntry,
  TextEditSession,
} from '../types';
import type { ThemePalette } from './Map2dViewportLayers';

export interface NodeSnapshot {
  x: number;
  y: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
}

interface Map2dSelectionOverlayProps {
  panX: number;
  panY: number;
  scale: number;
  palette: ThemePalette;
  activeAreaSelection: Map2dAreaSelection | null;
  draftRect: DirtyRect | null;
  draftPolygon: CanvasPoint[] | null;
  draftPolygonClosed: boolean;
  selectedNodeIds: readonly string[];
  objectNodes: readonly Map2dObjectNode[];
  layers: readonly Map2dLayerItem[];
  editSession: TextEditSession | null;
  objectNodeRefs: React.MutableRefObject<Map<string, Konva.Node>>;
  cursorCircleRef: React.MutableRefObject<Konva.Circle | null>;
  cursorRectRef: React.MutableRefObject<Konva.Rect | null>;
  stampGhostRef: React.MutableRefObject<Konva.Image | null>;
  brushGhostRef: React.MutableRefObject<Konva.Image | null>;
  onCommitTransform: (changes: NodeChangeEntry[]) => void;
}

function captureSnapshot(node: Konva.Node): NodeSnapshot {
  return {
    x: node.x(),
    y: node.y(),
    rotation: node.rotation(),
    scaleX: node.scaleX(),
    scaleY: node.scaleY(),
  };
}

function snapshotChanged(a: NodeSnapshot, b: NodeSnapshot): boolean {
  return (
    Math.abs(a.x - b.x) > 0.25 ||
    Math.abs(a.y - b.y) > 0.25 ||
    Math.abs(a.rotation - b.rotation) > 0.1 ||
    Math.abs(a.scaleX - b.scaleX) > 0.002 ||
    Math.abs(a.scaleY - b.scaleY) > 0.002
  );
}

export const Map2dSelectionOverlay = memo(function Map2dSelectionOverlay({
  panX,
  panY,
  scale,
  palette,
  activeAreaSelection,
  draftRect,
  draftPolygon,
  draftPolygonClosed,
  selectedNodeIds,
  objectNodes,
  layers,
  editSession,
  objectNodeRefs,
  cursorCircleRef,
  cursorRectRef,
  stampGhostRef,
  brushGhostRef,
  onCommitTransform,
}: Map2dSelectionOverlayProps) {
  const transformerRef = useRef<Konva.Transformer | null>(null);
  const snapshotsRef = useRef<Map<string, NodeSnapshot>>(new Map());

  useEffect(() => {
    const transformer = transformerRef.current;
    if (!transformer) return;
    if (editSession?.mode === 'edit' || selectedNodeIds.length === 0) {
      transformer.nodes([]);
      transformer.getLayer()?.batchDraw();
      return;
    }

    const layerMap = new Map(layers.map((layer) => [layer.id, layer]));
    const attached: Konva.Node[] = [];
    for (const id of selectedNodeIds) {
      const model = objectNodes.find((item) => item.id === id);
      const layer = model ? layerMap.get(model.layerId) : undefined;
      if (!model || !layer || !layer.visible || layer.locked) continue;
      const konvaNode = objectNodeRefs.current.get(id);
      if (konvaNode) attached.push(konvaNode);
    }
    transformer.nodes(attached);
    transformer.getLayer()?.batchDraw();
  }, [editSession, layers, objectNodeRefs, objectNodes, selectedNodeIds]);

  const snapshotAttachedNodes = () => {
    const transformer = transformerRef.current;
    if (!transformer) return;
    const map = new Map<string, NodeSnapshot>();
    for (const node of transformer.nodes()) {
      const id = node.id();
      if (id) map.set(id, captureSnapshot(node));
    }
    snapshotsRef.current = map;
  };

  const commitAttachedNodes = () => {
    const transformer = transformerRef.current;
    if (!transformer) return;
    const changes: NodeChangeEntry[] = [];
    for (const node of transformer.nodes()) {
      const id = node.id();
      const before = snapshotsRef.current.get(id);
      if (!id || !before) continue;
      const after = captureSnapshot(node);
      if (!snapshotChanged(before, after)) continue;
      changes.push({
        nodeId: id,
        before: {
          x: Math.round(before.x * 10) / 10,
          y: Math.round(before.y * 10) / 10,
          rotation: Math.round(before.rotation * 10) / 10,
          scaleX: Math.round(before.scaleX * 1000) / 1000,
          scaleY: Math.round(before.scaleY * 1000) / 1000,
        },
        after: {
          x: Math.round(after.x * 10) / 10,
          y: Math.round(after.y * 10) / 10,
          rotation: Math.round(after.rotation * 10) / 10,
          scaleX: Math.round(after.scaleX * 1000) / 1000,
          scaleY: Math.round(after.scaleY * 1000) / 1000,
        },
      });
    }
    snapshotsRef.current.clear();
    if (changes.length > 0) {
      onCommitTransform(changes);
    }
  };

  const flatPolygon = draftPolygon ? draftPolygon.flatMap((pt) => [pt.x, pt.y]) : [];
  const activeAreaPolygon =
    activeAreaSelection?.kind === 'polygon'
      ? activeAreaSelection.points.flatMap((pt) => [pt.x, pt.y])
      : [];

  return (
    <Layer>
      <Group x={panX} y={panY} scaleX={scale} scaleY={scale} listening={false}>
        {activeAreaSelection?.kind === 'rect' && (
          <Rect
            x={activeAreaSelection.x}
            y={activeAreaSelection.y}
            width={activeAreaSelection.width}
            height={activeAreaSelection.height}
            fill="rgba(59, 130, 246, 0.08)"
            stroke={palette.accent}
            strokeWidth={Math.max(1, 1.5 / scale)}
            dash={[6 / scale, 4 / scale]}
          />
        )}
        {activeAreaSelection?.kind === 'polygon' && activeAreaPolygon.length >= 6 && (
          <Line
            points={activeAreaPolygon}
            closed
            fill="rgba(59, 130, 246, 0.08)"
            stroke={palette.accent}
            strokeWidth={Math.max(1, 1.5 / scale)}
            dash={[6 / scale, 4 / scale]}
          />
        )}

        {draftRect && (
          <Rect
            x={draftRect.x}
            y={draftRect.y}
            width={draftRect.width}
            height={draftRect.height}
            fill="rgba(59, 130, 246, 0.1)"
            stroke={palette.accent}
            strokeWidth={Math.max(1, 1.5 / scale)}
            dash={[4 / scale, 3 / scale]}
          />
        )}
        {draftPolygon && flatPolygon.length >= 4 && (
          <Line
            points={flatPolygon}
            closed={draftPolygonClosed}
            fill={draftPolygonClosed ? 'rgba(59, 130, 246, 0.12)' : undefined}
            stroke={palette.accent}
            strokeWidth={Math.max(1, 1.5 / scale)}
            dash={[5 / scale, 3 / scale]}
          />
        )}
      </Group>

      <Transformer
        ref={transformerRef}
        rotateEnabled
        keepRatio={false}
        anchorSize={8}
        borderStroke={palette.accent}
        anchorStroke={palette.accent}
        anchorFill="#ffffff"
        borderDash={[4, 3]}
        boundBoxFunc={(oldBox, newBox) => {
          if (Math.abs(newBox.width) < 8 || Math.abs(newBox.height) < 8) {
            return oldBox;
          }
          return newBox;
        }}
        onTransformStart={snapshotAttachedNodes}
        onTransformEnd={commitAttachedNodes}
        onDragStart={snapshotAttachedNodes}
        onDragEnd={commitAttachedNodes}
      />

      <Circle
        ref={cursorCircleRef}
        visible={false}
        listening={false}
        stroke={palette.accent}
        strokeWidth={1.5}
      />
      <Rect
        ref={cursorRectRef}
        visible={false}
        listening={false}
        stroke={palette.accent}
        strokeWidth={1.5}
      />
      <KonvaImage
        ref={stampGhostRef}
        image={undefined}
        visible={false}
        listening={false}
        opacity={0.55}
      />
      <KonvaImage
        ref={brushGhostRef}
        image={undefined}
        visible={false}
        listening={false}
        opacity={0.7}
      />
    </Layer>
  );
});

import { memo } from 'react';
import type Konva from 'konva';
import { Group, Image as KonvaImage, Layer, Rect, Text } from 'react-konva';
import { getRasterCanvas } from './rasterRegistry';
import { getStampCanvas } from './stampRegistry';
import type { Map2dLayerItem, Map2dObjectNode, TextEditSession } from '../types';

export interface ThemePalette {
  checkerA: string;
  checkerB: string;
  borderColor: string;
  accent: string;
}

export function readThemePalette(): ThemePalette {
  const styles = getComputedStyle(document.documentElement);
  return {
    checkerA: styles.getPropertyValue('--wb-checker-a').trim() || '#f8fafc',
    checkerB: styles.getPropertyValue('--wb-checker-b').trim() || '#e2e8f0',
    borderColor: styles.getPropertyValue('--wb-border-strong').trim() || '#94a3b8',
    accent: styles.getPropertyValue('--wb-accent').trim() || '#2563eb',
  };
}

interface DocumentBackdropLayerProps {
  width: number;
  height: number;
  panX: number;
  panY: number;
  scale: number;
  palette: ThemePalette;
  checkerImage: HTMLImageElement | null;
}

export const DocumentBackdropLayer = memo(function DocumentBackdropLayer({
  width,
  height,
  panX,
  panY,
  scale,
  palette,
  checkerImage,
}: DocumentBackdropLayerProps) {
  return (
    <Layer listening={false}>
      <Group x={panX} y={panY} scaleX={scale} scaleY={scale}>
        <Rect
          x={0}
          y={0}
          width={width}
          height={height}
          fill={palette.checkerA}
          shadowColor="rgba(0,0,0,0.38)"
          shadowBlur={24 / scale}
          shadowOffsetY={6 / scale}
        />
        {checkerImage && (
          <Rect
            x={0}
            y={0}
            width={width}
            height={height}
            fillPatternImage={checkerImage}
            fillPatternRepeat="repeat"
            fillPatternScaleX={1 / scale}
            fillPatternScaleY={1 / scale}
          />
        )}
        <Rect
          x={0}
          y={0}
          width={width}
          height={height}
          stroke={palette.borderColor}
          strokeWidth={Math.max(1, 1.5 / scale)}
        />
      </Group>
    </Layer>
  );
});

interface DocumentContentLayersProps {
  layers: readonly Map2dLayerItem[];
  objectNodes: readonly Map2dObjectNode[];
  width: number;
  height: number;
  panX: number;
  panY: number;
  scale: number;
  nodesInteractive: boolean;
  editSession: TextEditSession | null;
  rasterLayerRefs: React.MutableRefObject<Map<string, Konva.Layer>>;
  objectNodeRefs: React.MutableRefObject<Map<string, Konva.Node>>;
  onNodeClick: (nodeId: string, shiftKey: boolean) => void;
  onEditTextNode: (nodeId: string, locked: boolean) => void;
  onNodeDragStart: (node: Map2dObjectNode) => void;
  onNodeDragEnd: (nodeId: string, x: number, y: number) => void;
}

export const DocumentContentLayers = memo(function DocumentContentLayers({
  layers,
  objectNodes,
  width,
  height,
  panX,
  panY,
  scale,
  nodesInteractive,
  editSession,
  rasterLayerRefs,
  objectNodeRefs,
  onNodeClick,
  onEditTextNode,
  onNodeDragStart,
  onNodeDragEnd,
}: DocumentContentLayersProps) {
  return (
    <>
      {layers.map((layer) => (
        <Layer
          key={layer.id}
          visible={layer.visible}
          opacity={layer.opacity / 100}
          ref={(node) => {
            if (node && layer.kind === 'raster') {
              rasterLayerRefs.current.set(layer.id, node);
            } else {
              rasterLayerRefs.current.delete(layer.id);
            }
          }}
        >
          <Group
            x={panX}
            y={panY}
            scaleX={scale}
            scaleY={scale}
            clipX={0}
            clipY={0}
            clipWidth={width}
            clipHeight={height}
          >
            {layer.kind === 'raster' && (
              <KonvaImage
                image={getRasterCanvas(layer.id)}
                x={0}
                y={0}
                width={width}
                height={height}
                listening={false}
              />
            )}
            {layer.kind === 'object' &&
              objectNodes
                .filter((node) => node.layerId === layer.id)
                .map((node) => {
                  const canInteract = nodesInteractive && !layer.locked;
                  if (node.type === 'stamp') {
                    const img = getStampCanvas(node.stampId) ?? undefined;
                    return (
                      <KonvaImage
                        key={node.id}
                        id={node.id}
                        ref={(el) => {
                          if (el) objectNodeRefs.current.set(node.id, el);
                          else objectNodeRefs.current.delete(node.id);
                        }}
                        image={img}
                        x={node.x}
                        y={node.y}
                        width={node.width}
                        height={node.height}
                        rotation={node.rotation}
                        scaleX={node.scaleX}
                        scaleY={node.scaleY}
                        opacity={node.opacity / 100}
                        listening={canInteract}
                        draggable={canInteract}
                        onClick={(evt) => {
                          evt.cancelBubble = true;
                          onNodeClick(node.id, evt.evt.shiftKey);
                        }}
                        onDragStart={() => onNodeDragStart(node)}
                        onDragEnd={(evt) =>
                          onNodeDragEnd(
                            node.id,
                            Math.round(evt.target.x() * 10) / 10,
                            Math.round(evt.target.y() * 10) / 10,
                          )
                        }
                      />
                    );
                  }
                  return (
                    <Text
                      key={node.id}
                      id={node.id}
                      ref={(el) => {
                        if (el) objectNodeRefs.current.set(node.id, el);
                        else objectNodeRefs.current.delete(node.id);
                      }}
                      text={node.text}
                      x={node.x}
                      y={node.y}
                      rotation={node.rotation}
                      scaleX={node.scaleX}
                      scaleY={node.scaleY}
                      fontFamily={node.fontFamily}
                      fontSize={node.fontSize}
                      fill={node.fill}
                      opacity={node.opacity / 100}
                      visible={!(editSession?.mode === 'edit' && editSession.nodeId === node.id)}
                      listening={canInteract}
                      draggable={canInteract}
                      onClick={(evt) => {
                        evt.cancelBubble = true;
                        onNodeClick(node.id, evt.evt.shiftKey);
                      }}
                      onDblClick={(evt) => {
                        evt.cancelBubble = true;
                        onEditTextNode(node.id, layer.locked);
                      }}
                      onDragStart={() => onNodeDragStart(node)}
                      onDragEnd={(evt) =>
                        onNodeDragEnd(
                          node.id,
                          Math.round(evt.target.x() * 10) / 10,
                          Math.round(evt.target.y() * 10) / 10,
                        )
                      }
                    />
                  );
                })}
          </Group>
        </Layer>
      ))}
    </>
  );
});

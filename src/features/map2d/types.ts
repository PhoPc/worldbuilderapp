export type Map2dTool =
  | 'lasso'
  | 'square'
  | 'singleStamp'
  | 'multiSelect'
  | 'brush'
  | 'morph'
  | 'lassoFill'
  | 'bucketFill'
  | 'stamp'
  | 'eraser'
  | 'pan'
  | 'write'
  | 'path'
  | 'cartoStamp';

export type BrushTip = 'round' | 'square' | 'soft' | 'textured' | 'custom';

export type EraserStyle = 'soft' | 'hard' | 'square';

export type FillMode = 'solid' | 'textured';

export type MorphMode = 'push' | 'bloat' | 'pinch' | 'swirlCw' | 'swirlCcw' | 'smooth';

export type LayerKind = 'raster' | 'object';

export interface Map2dLayerItem {
  id: string;
  name: string;
  kind: LayerKind;
  visible: boolean;
  opacity: number;
  locked: boolean;
}

export interface Map2dTextNode {
  id: string;
  type: 'text';
  layerId: string;
  text: string;
  x: number;
  y: number;
  fontFamily: string;
  fontSize: number;
  fill: string;
  opacity: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
}

export interface Map2dStampNode {
  id: string;
  type: 'stamp';
  layerId: string;
  stampId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
}

export type Map2dObjectNode = Map2dTextNode | Map2dStampNode;

export interface NodeTransformPatch {
  x?: number;
  y?: number;
  rotation?: number;
  scaleX?: number;
  scaleY?: number;
}

export interface NodeChangeEntry {
  nodeId: string;
  before: Partial<Map2dObjectNode>;
  after: Partial<Map2dObjectNode>;
}

export interface StampAssetItem {
  id: string;
  name: string;
  previewUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  builtIn: boolean;
}

export interface BrushTextureItem {
  id: string;
  name: string;
  previewUrl: string;
  builtIn: boolean;
}

export interface CustomBrushItem {
  id: string;
  name: string;
  previewUrl: string;
  aspectRatio: number;
}

export interface Map2dFontItem {
  family: string;
  label: string;
  builtIn: boolean;
}

export interface CanvasPoint {
  x: number;
  y: number;
}

export interface DirtyRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type Map2dAreaSelection =
  | { kind: 'rect'; x: number; y: number; width: number; height: number; bounds: DirtyRect }
  | { kind: 'polygon'; points: CanvasPoint[]; bounds: DirtyRect };

export type TextEditSession =
  | { mode: 'create'; layerId: string; x: number; y: number }
  | { mode: 'edit'; nodeId: string };

export interface LayerResolutionResult {
  ok: boolean;
  layerId?: string;
  reason?: 'locked' | 'hidden';
  autoSwitched?: boolean;
  autoCreated?: boolean;
  layerName?: string;
}

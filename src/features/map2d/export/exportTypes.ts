export type ExportContentMode = 'all' | 'selected';
export type ExportScope = 'allCanvas' | 'filledArea' | 'selectedArea';
export type ExportFitMode = 'stretch' | 'crop' | 'fit';
export type ExportResampling = 'soft' | 'sharp';
export type ExportImageFormat = 'png' | 'jpg' | 'webp';

export interface Export2dSettings {
  contentMode: ExportContentMode;
  selectedLayerIds: string[];
  width: number;
  height: number;
  lockRatio: boolean;
  scope: ExportScope;
  fitMode: ExportFitMode;
  resampling: ExportResampling;
  transparentBackground: boolean;
  format: ExportImageFormat;
  quality: number; // 1..100
  lossless: boolean;
  fileName: string;
}

export interface ExportRenderResult {
  blob: Blob;
  previewUrl: string;
  byteSize: number;
  sourceWidth: number;
  sourceHeight: number;
  outputWidth: number;
  outputHeight: number;
  isEmpty: boolean;
}

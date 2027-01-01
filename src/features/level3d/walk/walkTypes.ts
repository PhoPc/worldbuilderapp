export type WalkCameraMode = 'fps' | 'tps' | 'iso';

export type IsoPitchDeg = 35 | 50;

export interface WalkPreviewState {
  cameraMode: WalkCameraMode;
  crouching: boolean;
  showMarkers: boolean;
  isoPitchDeg: IsoPitchDeg;
  tpsDistance: number;
  isoViewWidth: number;
}

export const TPS_MIN_DIST = 2.5;
export const TPS_MAX_DIST = 8.0;
export const TPS_DEFAULT_DIST = 4.6;
export const ISO_MIN_WIDTH = 5;
export const ISO_MAX_WIDTH = 28;
export const ISO_DEFAULT_WIDTH = 14;
export const ISO_CAMERA_DIST = 30;

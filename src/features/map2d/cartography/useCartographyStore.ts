import { create } from 'zustand';
import type { CanvasPoint } from '../types';
import type { CartoStampSettings } from './cartographyStamps';
import type { CoastlineSettings } from './coastlineEngine';
import {
  PATH_PRESET_DEFAULTS,
  type CartoPathPreset,
  type CartoPathSettings,
} from './pathEngine';
import type { SymmetryMode } from './symmetryMath';

interface CartographyState {
  symmetryMode: SymmetryMode;
  pathPoints: CanvasPoint[];
  pathSettings: CartoPathSettings;
  coastlineSettings: CoastlineSettings;
  stampSettings: CartoStampSettings;
  hoverPoint: CanvasPoint | null;

  setSymmetryMode: (mode: SymmetryMode) => void;
  addPathPoint: (pt: CanvasPoint) => void;
  movePathPoint: (index: number, pt: CanvasPoint) => void;
  popPathPoint: () => void;
  clearPathPoints: () => void;
  setPathPreset: (preset: CartoPathPreset) => void;
  updatePathSettings: (patch: Partial<CartoPathSettings>) => void;
  updateCoastlineSettings: (patch: Partial<CoastlineSettings>) => void;
  updateStampSettings: (patch: Partial<CartoStampSettings>) => void;
  setHoverPoint: (pt: CanvasPoint | null) => void;
  resetCartographyDrafts: () => void;
}

const DEFAULT_COASTLINE_SETTINGS: CoastlineSettings = {
  sourceLayerId: 'active',
  alphaThreshold: 25,
  strokeWidth: 3,
  strokeColor: '#1e293b',
  rippleRings: 2,
  rippleColor: '#0ea5e9',
  targetMode: 'newLayer',
};

const DEFAULT_STAMP_SETTINGS: CartoStampSettings = {
  kind: 'compass',
  compassStyle: 'classic8',
  compassSize: 160,
  compassRotation: 0,
  cardinalLang: 'en',
  scaleBarStyle: 'checker',
  scaleBarWidth: 220,
  scaleBarLabel: '500 m',
  scaleBarDivisions: 4,
  primaryColor: '#1e293b',
  accentColor: '#d97706',
};

export const useCartographyStore = create<CartographyState>((set) => ({
  symmetryMode: 'off',
  pathPoints: [],
  pathSettings: { ...PATH_PRESET_DEFAULTS.road },
  coastlineSettings: { ...DEFAULT_COASTLINE_SETTINGS },
  stampSettings: { ...DEFAULT_STAMP_SETTINGS },
  hoverPoint: null,

  setSymmetryMode: (symmetryMode) => set({ symmetryMode }),
  addPathPoint: (pt) =>
    set((s) => ({ pathPoints: [...s.pathPoints, { x: Math.round(pt.x), y: Math.round(pt.y) }] })),
  movePathPoint: (index, pt) =>
    set((s) => ({
      pathPoints: s.pathPoints.map((p, i) =>
        i === index ? { x: Math.round(pt.x), y: Math.round(pt.y) } : p,
      ),
    })),
  popPathPoint: () => set((s) => ({ pathPoints: s.pathPoints.slice(0, -1) })),
  clearPathPoints: () => set({ pathPoints: [] }),
  setPathPreset: (preset) =>
    set((s) => ({
      pathSettings: { ...PATH_PRESET_DEFAULTS[preset], closed: s.pathSettings.closed },
    })),
  updatePathSettings: (patch) =>
    set((s) => ({ pathSettings: { ...s.pathSettings, ...patch } })),
  updateCoastlineSettings: (patch) =>
    set((s) => ({ coastlineSettings: { ...s.coastlineSettings, ...patch } })),
  updateStampSettings: (patch) =>
    set((s) => ({ stampSettings: { ...s.stampSettings, ...patch } })),
  setHoverPoint: (hoverPoint) => set({ hoverPoint }),
  resetCartographyDrafts: () => set({ pathPoints: [], hoverPoint: null, symmetryMode: 'off' }),
}));

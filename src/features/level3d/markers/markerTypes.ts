import type { Vec3 } from '../types';

export type MarkerKind = 'spawn' | 'trigger' | 'cover' | 'patrol';

export type MarkerDrawMode = 'cover' | 'patrol';

export type SpawnRole = 'player' | 'enemy' | 'npc' | 'objective';

export type CoverHeight = 'low' | 'high';

export type CoverSide = 'both' | 'left' | 'right';

export interface SceneMarkerBase {
  id: string;
  name: string;
  kind: MarkerKind;
  tag: string;
  color: string;
  notes?: string;
  hidden?: boolean;
  locked?: boolean;
  groupId?: string | null;
}

export interface SpawnMarker3d extends SceneMarkerBase {
  kind: 'spawn';
  position: Vec3;
  rotationY: number;
  role: SpawnRole;
}

export interface TriggerMarker3d extends SceneMarkerBase {
  kind: 'trigger';
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
  eventTag: string;
  triggerOnce: boolean;
}

export interface CoverMarker3d extends SceneMarkerBase {
  kind: 'cover';
  points: Vec3[];
  coverHeight: CoverHeight;
  side: CoverSide;
}

export interface PatrolMarker3d extends SceneMarkerBase {
  kind: 'patrol';
  points: Vec3[];
  closed: boolean;
  waitSeconds: number;
  moveSpeed: number;
}

export type SceneMarker3d = SpawnMarker3d | TriggerMarker3d | CoverMarker3d | PatrolMarker3d;

export interface RulerMetrics {
  totalDist: number;
  horizDist: number;
  deltaY: number;
  slopeDeg: number;
  segmentCount: number;
}

export const COVER_HEIGHT_METERS: Record<CoverHeight, number> = {
  low: 1.1,
  high: 2.1,
};

export const SPAWN_ROLE_COLORS: Record<SpawnRole, string> = {
  player: '#22c55e',
  enemy: '#ef4444',
  npc: '#38bdf8',
  objective: '#f59e0b',
};

export const MARKER_DEFAULT_COLORS: Record<MarkerKind, string> = {
  spawn: '#22c55e',
  trigger: '#a855f7',
  cover: '#0ea5e9',
  patrol: '#f59e0b',
};

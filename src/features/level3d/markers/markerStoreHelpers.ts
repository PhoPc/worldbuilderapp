import { makeLevel3dId } from '../store/level3dSpawnHelpers';
import type { Vec3 } from '../types';
import {
  COVER_HEIGHT_METERS,
  MARKER_DEFAULT_COLORS,
  SPAWN_ROLE_COLORS,
  type CoverMarker3d,
  type PatrolMarker3d,
  type SceneMarker3d,
  type SpawnMarker3d,
  type SpawnRole,
  type TriggerMarker3d,
} from './markerTypes';

function safeNum(v: number, fallback: number): number {
  return Number.isFinite(v) ? v : fallback;
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function snapCoord(v: number, snapEnabled: boolean, stepScale: number): number {
  if (!snapEnabled || stepScale <= 0) return round3(v);
  return round3(Math.round(v / stepScale) * stepScale);
}

function cloneVec(v: Vec3): Vec3 {
  return { x: round3(safeNum(v.x, 0)), y: round3(safeNum(v.y, 0)), z: round3(safeNum(v.z, 0)) };
}

export function translateMarkerPoints(points: readonly Vec3[], dx: number, dy: number, dz: number): Vec3[] {
  return points.map((p) => ({
    x: round3(safeNum(p.x, 0) + dx),
    y: round3(safeNum(p.y, 0) + dy),
    z: round3(safeNum(p.z, 0) + dz),
  }));
}

export function cloneSceneMarker3d(m: SceneMarker3d): SceneMarker3d {
  if (m.kind === 'spawn') {
    return { ...m, position: cloneVec(m.position) };
  }
  if (m.kind === 'trigger') {
    return {
      ...m,
      position: cloneVec(m.position),
      rotation: cloneVec(m.rotation),
      scale: cloneVec(m.scale),
    };
  }
  return { ...m, points: m.points.map(cloneVec) };
}

export function normalizeMarkerPatch(patch: Partial<SceneMarker3d>): Partial<SceneMarker3d> {
  const next: Record<string, unknown> = { ...patch };
  if ('position' in patch && patch.position) {
    next.position = cloneVec(patch.position);
  }
  if ('rotation' in patch && patch.rotation) {
    next.rotation = cloneVec(patch.rotation);
  }
  if ('scale' in patch && patch.scale) {
    next.scale = {
      x: Math.max(0.05, round3(safeNum(patch.scale.x, 1))),
      y: Math.max(0.05, round3(safeNum(patch.scale.y, 1))),
      z: Math.max(0.05, round3(safeNum(patch.scale.z, 1))),
    };
  }
  if ('rotationY' in patch && patch.rotationY !== undefined) {
    next.rotationY = round3(safeNum(patch.rotationY, 0));
  }
  if ('points' in patch && Array.isArray(patch.points)) {
    next.points = patch.points.map(cloneVec);
  }
  if ('waitSeconds' in patch && patch.waitSeconds !== undefined) {
    next.waitSeconds = Math.max(0, Math.min(120, round3(safeNum(patch.waitSeconds, 1.5))));
  }
  if ('moveSpeed' in patch && patch.moveSpeed !== undefined) {
    next.moveSpeed = Math.max(0.1, Math.min(50, round3(safeNum(patch.moveSpeed, 3.5))));
  }
  return next as Partial<SceneMarker3d>;
}

export function applyMarkerPatch(marker: SceneMarker3d, patch: Partial<SceneMarker3d>): SceneMarker3d {
  return { ...marker, ...normalizeMarkerPatch(patch) } as SceneMarker3d;
}

export function computeMarkerCenter(m: SceneMarker3d): Vec3 {
  if (m.kind === 'spawn' || m.kind === 'trigger') return cloneVec(m.position);
  if (m.points.length === 0) return { x: 0, y: 0, z: 0 };
  let sx = 0;
  let sy = 0;
  let sz = 0;
  for (const p of m.points) {
    sx += p.x;
    sy += p.y;
    sz += p.z;
  }
  const n = m.points.length;
  const hOff = m.kind === 'cover' ? COVER_HEIGHT_METERS[m.coverHeight] * 0.5 : 0;
  return { x: sx / n, y: sy / n + hOff, z: sz / n };
}

export function computeMarkerBoundingRadius(m: SceneMarker3d): number {
  if (m.kind === 'spawn') return 1.6;
  if (m.kind === 'trigger') {
    return Math.max(1.2, Math.hypot(m.scale.x, m.scale.y, m.scale.z) * 0.55);
  }
  const center = computeMarkerCenter(m);
  let maxDist = m.kind === 'cover' ? Math.max(1.2, COVER_HEIGHT_METERS[m.coverHeight] * 0.6) : 1.2;
  for (const p of m.points) {
    const d = Math.hypot(p.x - center.x, p.y - center.y, p.z - center.z);
    if (d > maxDist) maxDist = d;
  }
  return maxDist + 0.5;
}

function nextMarkerIndex(existing: readonly SceneMarker3d[], kind: SceneMarker3d['kind']): number {
  return existing.filter((m) => m.kind === kind).length + 1;
}

export function buildNewSpawnMarker(
  existing: readonly SceneMarker3d[],
  labelPrefix: string,
  role: SpawnRole = 'player',
  snapEnabled = true,
  stepScale = 0.5,
  spawnPos?: Vec3,
): SpawnMarker3d {
  const idx = nextMarkerIndex(existing, 'spawn');
  const pos: Vec3 = spawnPos
    ? {
        x: snapCoord(spawnPos.x, snapEnabled, stepScale),
        y: round3(Math.max(0, spawnPos.y)),
        z: snapCoord(spawnPos.z, snapEnabled, stepScale),
      }
    : { x: round3((idx - 1) * 1.5), y: 0, z: 0 };
  return {
    id: makeLevel3dId('mrk'),
    name: `${labelPrefix} ${idx}`,
    kind: 'spawn',
    tag: role,
    color: SPAWN_ROLE_COLORS[role],
    position: pos,
    rotationY: 0,
    role,
    notes: '',
    hidden: false,
    locked: false,
    groupId: null,
  };
}

export function buildNewTriggerMarker(
  existing: readonly SceneMarker3d[],
  labelPrefix: string,
  snapEnabled = true,
  stepScale = 0.5,
  spawnPos?: Vec3,
): TriggerMarker3d {
  const idx = nextMarkerIndex(existing, 'trigger');
  const baseScale: Vec3 = { x: 4, y: 2.5, z: 4 };
  const pos: Vec3 = spawnPos
    ? {
        x: snapCoord(spawnPos.x, snapEnabled, stepScale),
        y: round3(Math.max(0, spawnPos.y) + baseScale.y * 0.5),
        z: snapCoord(spawnPos.z, snapEnabled, stepScale),
      }
    : { x: 0, y: baseScale.y * 0.5, z: 0 };
  return {
    id: makeLevel3dId('mrk'),
    name: `${labelPrefix} ${idx}`,
    kind: 'trigger',
    tag: 'trigger',
    color: MARKER_DEFAULT_COLORS.trigger,
    position: pos,
    rotation: { x: 0, y: 0, z: 0 },
    scale: baseScale,
    eventTag: 'on_enter',
    triggerOnce: false,
    notes: '',
    hidden: false,
    locked: false,
    groupId: null,
  };
}

export function buildNewCoverMarker(
  existing: readonly SceneMarker3d[],
  points: readonly Vec3[],
  labelPrefix: string,
): CoverMarker3d {
  const idx = nextMarkerIndex(existing, 'cover');
  return {
    id: makeLevel3dId('mrk'),
    name: `${labelPrefix} ${idx}`,
    kind: 'cover',
    tag: 'cover',
    color: MARKER_DEFAULT_COLORS.cover,
    points: points.map(cloneVec),
    coverHeight: 'low',
    side: 'both',
    notes: '',
    hidden: false,
    locked: false,
    groupId: null,
  };
}

export function buildNewPatrolMarker(
  existing: readonly SceneMarker3d[],
  points: readonly Vec3[],
  labelPrefix: string,
): PatrolMarker3d {
  const idx = nextMarkerIndex(existing, 'patrol');
  return {
    id: makeLevel3dId('mrk'),
    name: `${labelPrefix} ${idx}`,
    kind: 'patrol',
    tag: 'patrol',
    color: MARKER_DEFAULT_COLORS.patrol,
    points: points.map(cloneVec),
    closed: false,
    waitSeconds: 1.5,
    moveSpeed: 3.5,
    notes: '',
    hidden: false,
    locked: false,
    groupId: null,
  };
}

export function applyMarkerCommand(
  markers: readonly SceneMarker3d[],
  selectedIds: readonly string[],
  command:
    | { type: 'add-marker'; marker: SceneMarker3d; prevSelectedId: string | null }
    | { type: 'remove-marker'; marker: SceneMarker3d; index: number; prevSelectedId: string | null }
    | { type: 'update-marker'; markerId: string; before: Partial<SceneMarker3d>; after: Partial<SceneMarker3d> },
  direction: 'undo' | 'redo',
): { markers: SceneMarker3d[]; rawIds: string[] } {
  if (command.type === 'add-marker') {
    const nextMarkers =
      direction === 'undo'
        ? markers.filter((m) => m.id !== command.marker.id)
        : [...markers, cloneSceneMarker3d(command.marker)];
    const rawIds =
      direction === 'undo'
        ? command.prevSelectedId ? [command.prevSelectedId] : []
        : [command.marker.id];
    return { markers: nextMarkers, rawIds };
  }
  if (command.type === 'remove-marker') {
    if (direction === 'undo') {
      const nextMarkers = [...markers];
      nextMarkers.splice(Math.min(command.index, nextMarkers.length), 0, cloneSceneMarker3d(command.marker));
      return { markers: nextMarkers, rawIds: command.prevSelectedId ? [command.prevSelectedId] : [] };
    }
    return {
      markers: markers.filter((m) => m.id !== command.marker.id),
      rawIds: selectedIds.filter((id) => id !== command.marker.id),
    };
  }
  const patch = direction === 'undo' ? command.before : command.after;
  return {
    markers: markers.map((m) => (m.id === command.markerId ? applyMarkerPatch(m, patch) : m)),
    rawIds: [...selectedIds],
  };
}

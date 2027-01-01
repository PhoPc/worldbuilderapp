import { DEFAULT_LIGHT_FLICKER } from '../store/level3dSpawnHelpers';
import type { MinimapTag, PrimitiveKind, Vec3 } from '../types';
import type { Prefab3d, PrefabLightEntry, PrefabObjectEntry } from './prefabStorage';

export type StarterKitNameKey =
  | 'starterKit.stairs'
  | 'starterKit.ramp'
  | 'starterKit.archway'
  | 'starterKit.barricade'
  | 'starterKit.crate'
  | 'starterKit.barrel'
  | 'starterKit.table'
  | 'starterKit.streetLamp';

export type StarterKitIconKind =
  | 'stairs'
  | 'ramp'
  | 'arch'
  | 'barricade'
  | 'crate'
  | 'barrel'
  | 'table'
  | 'lamp';

export interface StarterKitItemDef {
  id: string;
  nameKey: StarterKitNameKey;
  fallbackName: string;
  iconKind: StarterKitIconKind;
  itemCount: number;
  buildPrefab: (localizedName?: string) => Prefab3d;
}

const ZERO: Vec3 = { x: 0, y: 0, z: 0 };

function makePart(
  name: string,
  kind: PrimitiveKind,
  position: Vec3,
  scale: Vec3,
  colorTint: string,
  minimapTag: MinimapTag,
  rotation: Vec3 = ZERO,
): PrefabObjectEntry {
  return {
    name,
    kind,
    position,
    scale,
    rotation,
    textureId: null,
    colorTint,
    uvTileScale: 2,
    minimapTag,
    csgOperation: 'none',
  };
}

function makePointLight(name: string, position: Vec3, color: string, intensity: number): PrefabLightEntry {
  return {
    name,
    kind: 'point',
    position,
    rotation: ZERO,
    color,
    intensity,
    distance: 16,
    castShadow: true,
    angleDeg: 35,
    penumbra: 0.45,
    flicker: { ...DEFAULT_LIGHT_FLICKER },
  };
}

function wrapPrefab(
  id: string,
  name: string,
  objects: PrefabObjectEntry[],
  lights: PrefabLightEntry[] = [],
): Prefab3d {
  return {
    id,
    schemaVersion: 1,
    name,
    createdAt: 'built-in',
    itemCount: objects.length + lights.length,
    objects,
    lights,
    texts: [],
    customAssetRefs: [],
  };
}

function buildStairs(name: string): Prefab3d {
  const objects: PrefabObjectEntry[] = [];
  const stepCount = 8;
  const stepRise = 0.25;
  const stepRun = 0.45;
  const width = 2.2;

  for (let i = 0; i < stepCount; i += 1) {
    const h = (i + 1) * stepRise;
    const z = (i - (stepCount - 1) * 0.5) * stepRun;
    objects.push(makePart(`Step ${i + 1}`, 'cube', { x: 0, y: h * 0.5, z }, { x: width, y: h, z: stepRun }, '#94a3b8', 'floor'));
  }
  const railH = stepCount * stepRise * 0.5 + 0.45;
  const railLen = stepCount * stepRun;
  for (const side of [-1, 1]) {
    objects.push(
      makePart(side < 0 ? 'Rail L' : 'Rail R', 'cube', { x: side * (width * 0.5 + 0.08), y: railH * 0.5, z: 0 }, { x: 0.14, y: railH, z: railLen }, '#64748b', 'wall'),
    );
  }
  return wrapPrefab('starter-stairs', name, objects);
}

function buildRamp(name: string): Prefab3d {
  return wrapPrefab('starter-ramp', name, [
    makePart('Slope', 'prism', { x: 0, y: 0.75, z: 0 }, { x: 2.4, y: 1.5, z: 4.0 }, '#94a3b8', 'floor'),
    makePart('Base', 'cube', { x: 0, y: 0.04, z: 0 }, { x: 2.4, y: 0.08, z: 4.1 }, '#64748b', 'floor'),
  ]);
}

function buildArchway(name: string): Prefab3d {
  return wrapPrefab('starter-archway', name, [
    makePart('Pillar L', 'cube', { x: -1.3, y: 1.5, z: 0 }, { x: 0.6, y: 3.0, z: 0.8 }, '#9aa5b4', 'wall'),
    makePart('Pillar R', 'cube', { x: 1.3, y: 1.5, z: 0 }, { x: 0.6, y: 3.0, z: 0.8 }, '#9aa5b4', 'wall'),
    makePart('Lintel', 'cube', { x: 0, y: 3.0, z: 0 }, { x: 3.4, y: 0.6, z: 0.9 }, '#788496', 'wall'),
    makePart('Corbel L', 'cube', { x: -0.85, y: 2.55, z: 0 }, { x: 0.35, y: 0.35, z: 0.75 }, '#64748b', 'wall'),
    makePart('Corbel R', 'cube', { x: 0.85, y: 2.55, z: 0 }, { x: 0.35, y: 0.35, z: 0.75 }, '#64748b', 'wall'),
  ]);
}

function buildBarricade(name: string): Prefab3d {
  return wrapPrefab('starter-barricade', name, [
    makePart('Core', 'cube', { x: 0, y: 0.55, z: 0 }, { x: 2.4, y: 1.1, z: 0.52 }, '#8b8579', 'cover'),
    makePart('Base Foot', 'cube', { x: 0, y: 0.12, z: 0 }, { x: 2.5, y: 0.24, z: 0.78 }, '#6b665c', 'cover'),
    makePart('Top Cap', 'cube', { x: 0, y: 1.04, z: 0 }, { x: 2.46, y: 0.12, z: 0.58 }, '#a8a29e', 'cover'),
  ]);
}

function buildCrate(name: string): Prefab3d {
  return wrapPrefab('starter-crate', name, [
    makePart('Body', 'cube', { x: 0, y: 0.6, z: 0 }, { x: 1.12, y: 1.12, z: 1.12 }, '#a67c52', 'cover'),
    makePart('Rim Bottom', 'cube', { x: 0, y: 0.06, z: 0 }, { x: 1.2, y: 0.12, z: 1.2 }, '#7c5836', 'cover'),
    makePart('Rim Top', 'cube', { x: 0, y: 1.14, z: 0 }, { x: 1.2, y: 0.12, z: 1.2 }, '#7c5836', 'cover'),
    makePart('Belt', 'cube', { x: 0, y: 0.6, z: 0 }, { x: 1.2, y: 0.12, z: 1.2 }, '#6b4c30', 'cover'),
  ]);
}

function buildBarrel(name: string): Prefab3d {
  return wrapPrefab('starter-barrel', name, [
    makePart('Drum', 'cylinder', { x: 0, y: 0.55, z: 0 }, { x: 0.72, y: 1.1, z: 0.72 }, '#b45309', 'cover'),
    makePart('Hoop Low', 'cylinder', { x: 0, y: 0.16, z: 0 }, { x: 0.77, y: 0.06, z: 0.77 }, '#475569', 'cover'),
    makePart('Hoop Mid', 'cylinder', { x: 0, y: 0.55, z: 0 }, { x: 0.77, y: 0.06, z: 0.77 }, '#475569', 'cover'),
    makePart('Hoop High', 'cylinder', { x: 0, y: 0.94, z: 0 }, { x: 0.77, y: 0.06, z: 0.77 }, '#475569', 'cover'),
  ]);
}

function buildTable(name: string): Prefab3d {
  return wrapPrefab('starter-table', name, [
    makePart('Top', 'cube', { x: 0, y: 0.76, z: 0 }, { x: 1.8, y: 0.09, z: 0.9 }, '#9a734f', 'cover'),
    makePart('Leg FL', 'cube', { x: -0.8, y: 0.36, z: 0.35 }, { x: 0.09, y: 0.72, z: 0.09 }, '#6b4f35', 'cover'),
    makePart('Leg FR', 'cube', { x: 0.8, y: 0.36, z: 0.35 }, { x: 0.09, y: 0.72, z: 0.09 }, '#6b4f35', 'cover'),
    makePart('Leg BL', 'cube', { x: -0.8, y: 0.36, z: -0.35 }, { x: 0.09, y: 0.72, z: 0.09 }, '#6b4f35', 'cover'),
    makePart('Leg BR', 'cube', { x: 0.8, y: 0.36, z: -0.35 }, { x: 0.09, y: 0.72, z: 0.09 }, '#6b4f35', 'cover'),
  ]);
}

function buildStreetLamp(name: string): Prefab3d {
  return wrapPrefab(
    'starter-street-lamp',
    name,
    [
      makePart('Plinth', 'cylinder', { x: 0, y: 0.175, z: 0 }, { x: 0.42, y: 0.35, z: 0.42 }, '#334155', 'cover'),
      makePart('Pole', 'cylinder', { x: 0, y: 2.15, z: 0 }, { x: 0.14, y: 4.0, z: 0.14 }, '#475569', 'cover'),
      makePart('Arm', 'cube', { x: 0.42, y: 4.08, z: 0 }, { x: 0.95, y: 0.1, z: 0.1 }, '#475569', 'custom'),
      makePart('Head', 'cube', { x: 0.85, y: 3.98, z: 0 }, { x: 0.42, y: 0.16, z: 0.26 }, '#1e293b', 'custom'),
      makePart('Bulb', 'sphere', { x: 0.85, y: 3.88, z: 0 }, { x: 0.22, y: 0.14, z: 0.22 }, '#fef08a', 'custom'),
    ],
    [makePointLight('Lamp Light', { x: 0.85, y: 3.65, z: 0 }, '#ffd99a', 18)],
  );
}

export const STARTER_KIT_ITEMS: ReadonlyArray<StarterKitItemDef> = [
  { id: 'starter-stairs', nameKey: 'starterKit.stairs', fallbackName: 'Stairs', iconKind: 'stairs', itemCount: 10, buildPrefab: (n = 'Stairs') => buildStairs(n) },
  { id: 'starter-ramp', nameKey: 'starterKit.ramp', fallbackName: 'Ramp', iconKind: 'ramp', itemCount: 2, buildPrefab: (n = 'Ramp') => buildRamp(n) },
  { id: 'starter-archway', nameKey: 'starterKit.archway', fallbackName: 'Archway', iconKind: 'arch', itemCount: 5, buildPrefab: (n = 'Archway') => buildArchway(n) },
  { id: 'starter-barricade', nameKey: 'starterKit.barricade', fallbackName: 'Barricade', iconKind: 'barricade', itemCount: 3, buildPrefab: (n = 'Barricade') => buildBarricade(n) },
  { id: 'starter-crate', nameKey: 'starterKit.crate', fallbackName: 'Crate', iconKind: 'crate', itemCount: 4, buildPrefab: (n = 'Crate') => buildCrate(n) },
  { id: 'starter-barrel', nameKey: 'starterKit.barrel', fallbackName: 'Barrel', iconKind: 'barrel', itemCount: 4, buildPrefab: (n = 'Barrel') => buildBarrel(n) },
  { id: 'starter-table', nameKey: 'starterKit.table', fallbackName: 'Table', iconKind: 'table', itemCount: 5, buildPrefab: (n = 'Table') => buildTable(n) },
  { id: 'starter-street-lamp', nameKey: 'starterKit.streetLamp', fallbackName: 'Street Lamp', iconKind: 'lamp', itemCount: 6, buildPrefab: (n = 'Street Lamp') => buildStreetLamp(n) },
];

export function findStarterKitPrefabById(
  id: string,
  localize?: (key: StarterKitNameKey) => string,
): Prefab3d | null {
  const item = STARTER_KIT_ITEMS.find((entry) => entry.id === id);
  if (!item) return null;
  return item.buildPrefab(localize ? localize(item.nameKey) : item.fallbackName);
}

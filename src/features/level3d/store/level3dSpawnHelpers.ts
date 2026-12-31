import { getPrimitiveDefaults } from '../primitives/primitiveGeometry';
import {
  createFlatTerrainHeights,
  DEFAULT_TERRAIN_RESOLUTION,
} from '../primitives/terrainMorphEngine';
import type {
  CustomAsset3d,
  CutoutPresetKind,
  LightFlickerConfig,
  LightKind,
  PrimitiveKind,
  SceneLight3d,
  SceneObject3d,
  SceneText3d,
  Vec3,
} from '../types';
import { cloneVec3, round3d } from './level3dStoreHelpers';
import { createDefaultTextLabel } from './level3dTextHelpers';

export const DEFAULT_LIGHT_FLICKER: LightFlickerConfig = {
  enabled: false,
  mode: 'candle',
  speed: 2.0,
  intensity: 45,
};

export function makeLevel3dId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export function buildNewPrimitiveObject(
  objects: readonly SceneObject3d[],
  kind: PrimitiveKind,
  labelPrefix: string,
  snapEnabled: boolean,
  stepScale: number,
  spawnPos?: Vec3,
): SceneObject3d {
  const d = getPrimitiveDefaults(kind);
  const count = objects.filter((item) => item.kind === kind).length;
  const isFlat = kind === 'floor' || kind === 'terrain';
  let position: Vec3;

  if (spawnPos) {
    position = {
      x: round3d(spawnPos.x),
      y: round3d(spawnPos.y + d.baseY),
      z: round3d(spawnPos.z),
    };
  } else {
    const sameSpot = objects.filter(
      (i) =>
        i.kind !== 'floor' &&
        i.kind !== 'terrain' &&
        Math.abs(i.position.x) < 0.2 &&
        Math.abs(i.position.z) < 0.2,
    ).length;
    const spawnX = isFlat
      ? 0
      : round3d(sameSpot > 0 ? sameSpot * (snapEnabled ? Math.max(stepScale, 1) : 1.5) : 0);
    position = { x: spawnX, y: d.baseY, z: 0 };
  }

  return {
    id: makeLevel3dId('obj'),
    name: `${labelPrefix} ${count + 1}`,
    kind,
    position,
    scale: cloneVec3(d.scale),
    rotation: { x: 0, y: 0, z: 0 },
    textureId: d.textureId ?? null,
    colorTint: '#ffffff',
    uvTileScale: kind === 'terrain' ? 4 : 2,
    minimapTag: d.minimapTag,
    ...(kind === 'terrain'
      ? {
          terrainResolution: DEFAULT_TERRAIN_RESOLUTION,
          terrainHeights: createFlatTerrainHeights(DEFAULT_TERRAIN_RESOLUTION),
          terrainPaintDataUrl: null,
        }
      : {}),
  };
}

export function buildNewCustomInstance(
  objects: readonly SceneObject3d[],
  asset: CustomAsset3d,
  snapEnabled: boolean,
  stepScale: number,
  spawnPos?: Vec3,
): SceneObject3d {
  const count = objects.filter((i) => i.customAssetId === asset.id).length;
  const sameSpot = objects.filter(
    (i) =>
      i.kind !== 'floor' &&
      i.kind !== 'terrain' &&
      Math.abs(i.position.x) < 0.4 &&
      Math.abs(i.position.z) < 0.4,
  ).length;
  const off = Math.max(asset.baseSize.x * 0.65, snapEnabled ? Math.max(stepScale, 1) : 1.5);
  return {
    id: makeLevel3dId('obj'),
    name: `${asset.name} ${count + 1}`,
    kind: 'custom',
    customAssetId: asset.id,
    position: spawnPos
      ? { x: round3d(spawnPos.x), y: round3d(spawnPos.y), z: round3d(spawnPos.z) }
      : { x: round3d(sameSpot > 0 ? sameSpot * off : 0), y: 0, z: 0 },
    scale: { x: 1, y: 1, z: 1 },
    rotation: { x: 0, y: 0, z: 0 },
    textureId: null,
    colorTint: '#ffffff',
    uvTileScale: 2,
    minimapTag: 'custom',
  };
}

export function buildNewLight(
  lights: readonly SceneLight3d[],
  kind: LightKind,
  labelPrefix: string,
  spawnPos?: Vec3,
): SceneLight3d {
  const count = lights.filter((l) => l.kind === kind).length;
  const position: Vec3 = spawnPos
    ? {
        x: round3d(spawnPos.x),
        y: round3d(spawnPos.y + (kind === 'spot' ? 3.5 : 2.2)),
        z: round3d(spawnPos.z),
      }
    : { x: round3d(count * 1.5), y: kind === 'spot' ? 4 : 2.6, z: 0 };

  return {
    id: makeLevel3dId('light'),
    name: `${labelPrefix} ${count + 1}`,
    kind,
    position,
    rotation: { x: 0, y: 0, z: 0 },
    color: kind === 'spot' ? '#fff4d6' : '#ffe4b5',
    intensity: kind === 'spot' ? 28 : 14,
    distance: kind === 'spot' ? 24 : 16,
    castShadow: true,
    angleDeg: 35,
    penumbra: 0.45,
    flicker: { ...DEFAULT_LIGHT_FLICKER },
  };
}

export function buildNewTextLabel(
  texts: readonly SceneText3d[],
  labelPrefix: string,
  spawnPos?: Vec3,
): SceneText3d {
  const count = texts.length;
  const item = createDefaultTextLabel(makeLevel3dId('txt'), `${labelPrefix} ${count + 1}`, count);
  if (spawnPos) {
    item.position = {
      x: round3d(spawnPos.x),
      y: round3d(spawnPos.y + 1.5),
      z: round3d(spawnPos.z),
    };
  }
  return item;
}

export function buildNewCutoutObject(
  objects: readonly SceneObject3d[],
  preset: CutoutPresetKind,
  labelPrefix: string,
  snapEnabled: boolean,
  stepScale: number,
  spawnPos?: Vec3,
): SceneObject3d {
  const count = objects.filter((o) => o.csgOperation === 'subtract').length;
  const isDoor = preset === 'door';
  const scale: Vec3 = isDoor ? { x: 1.2, y: 2.3, z: 0.8 } : { x: 1.6, y: 1.2, z: 0.8 };
  const baseY = isDoor ? 1.15 : 1.6;
  const snap = (v: number) => (snapEnabled ? Math.round(v / stepScale) * stepScale : v);
  const position: Vec3 = spawnPos
    ? { x: round3d(snap(spawnPos.x)), y: round3d(Math.max(0, spawnPos.y) + baseY), z: round3d(snap(spawnPos.z)) }
    : { x: 0, y: baseY, z: 0 };

  return {
    id: makeLevel3dId('obj'),
    name: `${labelPrefix} ${count + 1}`,
    kind: 'cube',
    csgOperation: 'subtract',
    position,
    scale,
    rotation: { x: 0, y: 0, z: 0 },
    textureId: null,
    colorTint: '#f59e0b',
    uvTileScale: 2,
    minimapTag: isDoor ? 'door' : 'custom',
  };
}

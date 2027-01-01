import type { Map2dTo3dPayload } from '../../../shared/bridge/mapTo3dBridgeTypes';
import { getTerrainHeightAtWorld } from '../primitives/terrainMorphEngine';
import { syncTerrainPaintFromDataUrl } from '../primitives/terrainPaintEngine';
import { makeLevel3dId } from '../store/level3dSpawnHelpers';
import { round3d } from '../store/level3dStoreHelpers';
import { useLevel3dStore } from '../store/useLevel3dStore';
import type { Level3dGroup, SceneObject3d, Vec3 } from '../types';

export interface BridgeSceneLabels {
  terrainName: string;
  floorName: string;
  wallsGroupName: string;
  wallPrefix: string;
}

export interface BuiltBridgeScene {
  objects: SceneObject3d[];
  groups: Level3dGroup[];
  focusTarget: Vec3;
  focusRadius: number;
  hasTerrain: boolean;
  wallCount: number;
}

export function buildBridgeSceneFromPayload(
  payload: Map2dTo3dPayload,
  labels: BridgeSceneLabels,
): BuiltBridgeScene {
  const objects: SceneObject3d[] = [];
  const groups: Level3dGroup[] = [];
  let terrainObj: SceneObject3d | null = null;
  let maxY = 0;

  if (payload.heightmap) {
    const paintDataUrl = payload.heightmap.paintDataUrl ?? null;
    const terrainId = makeLevel3dId('obj');
    terrainObj = {
      id: terrainId,
      name: labels.terrainName,
      kind: 'terrain',
      position: { x: 0, y: 0, z: 0 },
      scale: { x: round3d(payload.worldWidth), y: 1, z: round3d(payload.worldDepth) },
      rotation: { x: 0, y: 0, z: 0 },
      textureId: 'grass',
      colorTint: '#ffffff',
      uvTileScale: 4,
      minimapTag: 'floor',
      terrainResolution: Math.max(2, payload.heightmap.cols - 1),
      terrainHeights: [...payload.heightmap.heights],
      terrainPaintDataUrl: paintDataUrl,
      csgOperation: 'none',
    };
    objects.push(terrainObj);
    syncTerrainPaintFromDataUrl(terrainId, paintDataUrl);
    for (const h of payload.heightmap.heights) {
      if (h > maxY) maxY = h;
    }
  }

  let wallCount = 0;
  if (payload.walls) {
    if (!terrainObj) {
      objects.push({
        id: makeLevel3dId('obj'),
        name: labels.floorName,
        kind: 'floor',
        position: { x: 0, y: 0, z: 0 },
        scale: {
          x: round3d(payload.walls.floorSize[0]),
          y: 1,
          z: round3d(payload.walls.floorSize[1]),
        },
        rotation: { x: 0, y: 0, z: 0 },
        textureId: null,
        colorTint: '#ffffff',
        uvTileScale: 2,
        minimapTag: 'floor',
        csgOperation: 'none',
      });
    }

    if (payload.walls.blocks.length > 0) {
      const wallsGroup: Level3dGroup = {
        id: makeLevel3dId('grp'),
        name: labels.wallsGroupName,
        collapsed: false,
        hidden: false,
        locked: false,
      };
      groups.push(wallsGroup);

      payload.walls.blocks.forEach((block, index) => {
        let posY = round3d(block.height * 0.5);
        let scaleY = round3d(block.height);

        if (terrainObj) {
          const halfW = block.width * 0.5;
          const halfD = block.depth * 0.5;
          const sampleCoords: Array<[number, number]> = [
            [block.x, block.z],
            [block.x - halfW, block.z - halfD],
            [block.x + halfW, block.z - halfD],
            [block.x - halfW, block.z + halfD],
            [block.x + halfW, block.z + halfD],
          ];
          const samples: number[] = [];
          for (const [sx, sz] of sampleCoords) {
            const h = getTerrainHeightAtWorld(terrainObj, sx, sz);
            if (h !== null && Number.isFinite(h)) samples.push(h);
          }
          const minCornerY = samples.length > 0 ? Math.min(...samples) : 0;
          const maxCornerY = samples.length > 0 ? Math.max(...samples) : 0;
          const bottomY = minCornerY - 0.15;
          const totalHeight = block.height + (maxCornerY - minCornerY) + 0.15;
          posY = round3d(bottomY + totalHeight * 0.5);
          scaleY = round3d(totalHeight);
          const topY = bottomY + totalHeight;
          if (topY > maxY) maxY = topY;
        } else if (block.height > maxY) {
          maxY = block.height;
        }

        objects.push({
          id: makeLevel3dId('obj'),
          name: `${labels.wallPrefix} ${index + 1}`,
          kind: 'cube',
          position: { x: round3d(block.x), y: posY, z: round3d(block.z) },
          scale: { x: round3d(block.width), y: scaleY, z: round3d(block.depth) },
          rotation: { x: 0, y: 0, z: 0 },
          textureId: null,
          colorTint: payload.walls?.wallColor ?? '#9aa5b4',
          uvTileScale: 2,
          minimapTag: 'wall',
          csgOperation: 'none',
          groupId: wallsGroup.id,
        });
        wallCount += 1;
      });
    }
  }

  const focusTarget: Vec3 = { x: 0, y: round3d(maxY * 0.35), z: 0 };
  const focusRadius = Math.max(4, Math.hypot(payload.worldWidth, maxY, payload.worldDepth) * 0.36);

  return {
    objects,
    groups,
    focusTarget,
    focusRadius,
    hasTerrain: terrainObj !== null,
    wallCount,
  };
}

export function applyMap2dPayloadTo3dStore(
  payload: Map2dTo3dPayload,
  labels: BridgeSceneLabels,
): BuiltBridgeScene {
  const built = buildBridgeSceneFromPayload(payload, labels);
  useLevel3dStore.getState().applyBridgeScene(built.objects, built.groups);
  return built;
}

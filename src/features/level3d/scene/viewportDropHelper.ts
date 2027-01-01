import type { GroundRaycastHandle } from './SceneRig';
import { loadPrefabs, type Prefab3d } from '../prefabs/prefabStorage';
import { findStarterKitPrefabById } from '../prefabs/starterKitPrefabs';
import type { CutoutPresetKind, LightKind, PrimitiveKind, Vec3 } from '../types';

export const LEVEL3D_DND_MIME = 'application/x-wb-level3d-item';
export const LEVEL3D_PREFAB_MIME = 'application/x-wb-prefab-id';

type DragItemPayload =
  | { type: 'primitive'; kind: PrimitiveKind; label: string }
  | { type: 'cutout'; preset: CutoutPresetKind; label: string }
  | { type: 'light'; kind: LightKind; label: string }
  | { type: 'text'; label: string }
  | { type: 'marker'; kind: 'spawn' | 'trigger'; label: string };

export interface ViewportDropHandlers {
  snapEnabled: boolean;
  stepScale: number;
  raycastRef: React.MutableRefObject<GroundRaycastHandle | null>;
  addPrimitive: (kind: PrimitiveKind, label: string, pos?: Vec3) => void;
  addCutout: (preset: CutoutPresetKind, label: string, pos?: Vec3) => void;
  addLight: (kind: LightKind, label: string, pos?: Vec3) => void;
  addTextLabel: (label: string, pos?: Vec3) => void;
  addSpawnMarker: (label: string, role?: 'player' | 'enemy' | 'npc' | 'objective', pos?: Vec3) => void;
  addTriggerMarker: (label: string, pos?: Vec3) => void;
  addCustomObjectInstance: (assetId: string, pos?: Vec3) => void;
  spawnPrefab: (prefab: Prefab3d, pos?: Vec3) => { missingAssets: string[] };
  onMissingPrefabAssets: (names: string[]) => void;
}

export function canAcceptViewportDrop(dataTransfer: DataTransfer): boolean {
  const types = dataTransfer.types;
  return (
    types.includes('application/x-wb-custom-asset-id') ||
    types.includes(LEVEL3D_PREFAB_MIME) ||
    types.includes(LEVEL3D_DND_MIME) ||
    types.includes('text/plain')
  );
}

export function handleViewportDrop(
  event: React.DragEvent<HTMLElement>,
  handlers: ViewportDropHandlers,
): void {
  const {
    snapEnabled,
    stepScale,
    raycastRef,
    addPrimitive,
    addCutout,
    addLight,
    addTextLabel,
    addSpawnMarker,
    addTriggerMarker,
    addCustomObjectInstance,
    spawnPrefab,
    onMissingPrefabAssets,
  } = handlers;

  const snap = (v: number) => (snapEnabled ? Math.round(v / stepScale) * stepScale : v);
  const computePos = (): Vec3 | undefined => {
    const hit =
      raycastRef.current?.raycastSurface(event.clientX, event.clientY) ??
      raycastRef.current?.projectToGround(event.clientX, event.clientY) ??
      null;
    return hit ? { x: snap(hit.x), y: Math.max(0, hit.y), z: snap(hit.z) } : undefined;
  };

  const plain = event.dataTransfer.getData('text/plain');

  const prefabId =
    event.dataTransfer.getData(LEVEL3D_PREFAB_MIME) ||
    (plain.startsWith('wb3d-prefab:') ? plain.slice('wb3d-prefab:'.length) : '');
  if (prefabId) {
    event.preventDefault();
    const prefab = loadPrefabs().find((entry) => entry.id === prefabId) ?? findStarterKitPrefabById(prefabId);
    if (!prefab) return;
    const { missingAssets } = spawnPrefab(prefab, computePos());
    if (missingAssets.length > 0) {
      onMissingPrefabAssets(missingAssets);
    }
    return;
  }

  const assetId =
    event.dataTransfer.getData('application/x-wb-custom-asset-id') ||
    (plain.startsWith('wb3d-asset:') ? plain.slice('wb3d-asset:'.length) : '');
  if (assetId) {
    event.preventDefault();
    addCustomObjectInstance(assetId, computePos());
    return;
  }

  const rawItem =
    event.dataTransfer.getData(LEVEL3D_DND_MIME) ||
    (plain.startsWith('wb3d-item:') ? plain.slice('wb3d-item:'.length) : '');
  if (!rawItem) return;
  event.preventDefault();
  try {
    const payload = JSON.parse(rawItem) as DragItemPayload;
    const pos = computePos();
    if (payload.type === 'primitive') addPrimitive(payload.kind, payload.label, pos);
    else if (payload.type === 'cutout') addCutout(payload.preset, payload.label, pos);
    else if (payload.type === 'light') addLight(payload.kind, payload.label, pos);
    else if (payload.type === 'text') addTextLabel(payload.label, pos);
    else if (payload.type === 'marker') {
      if (payload.kind === 'spawn') addSpawnMarker(payload.label, 'player', pos);
      else addTriggerMarker(payload.label, pos);
    }
  } catch {
    // Ignore malformed drag payload
  }
}

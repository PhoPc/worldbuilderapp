import { memo, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import {
  createCustomObjectInstance,
  getCustomAssetMeta,
} from '../customAssets/customAssetRegistry';
import {
  applyWorldSpaceUVs,
  clampScale3d,
  createPrimitiveGeometry,
  hasActiveMorph,
} from '../primitives/primitiveGeometry';
import { applyMeshMorph } from '../primitives/meshMorphEngine';
import {
  createTerrainGeometry,
  DEFAULT_TERRAIN_RESOLUTION,
  updateTerrainGeometryHeights,
} from '../primitives/terrainMorphEngine';
import {
  applyTerrainPaintShader,
  getOrCreateTerrainPaint,
  syncTerrainPaintFromDataUrl,
} from '../primitives/terrainPaintEngine';
import { get3dTexture } from '../textures/texture3dRegistry';
import { isCsgCutout } from '../primitives/csgEngine';
import type { PrimitiveKind, SceneObject3d } from '../types';
import { disposeGeometryBvh } from './bvhSetup';
import { CutoutMeshVisual, useCsgGeometry } from './SceneCutoutMesh';

interface SceneObjectMeshProps {
  object: SceneObject3d;
  isSelected: boolean;
  isWalkMode: boolean;
  isDraggingTransform: boolean;
  visibleCutouts: readonly SceneObject3d[];
  accentColor: string;
  registerSceneNode: (id: string, node: THREE.Object3D | null) => void;
  onSelect: (id: string, shiftKey: boolean) => void;
}

const DEFAULT_GREYBOX_COLOR = '#9aa5b4';

export const SceneObjectMesh = memo(function SceneObjectMesh(props: SceneObjectMeshProps) {
  if (isCsgCutout(props.object)) {
    const kind: PrimitiveKind =
      props.object.kind === 'custom' || props.object.kind === 'terrain' ? 'cube' : props.object.kind;
    return <CutoutMeshVisual {...props} kind={kind} />;
  }
  if (props.object.kind === 'custom') {
    return <CustomSceneObject {...props} />;
  }
  return <PrimitiveSceneObject {...props} kind={props.object.kind} />;
});

interface PrimitiveSceneObjectProps extends SceneObjectMeshProps {
  kind: PrimitiveKind;
}

function PrimitiveSceneObject({
  object,
  kind,
  isSelected,
  isDraggingTransform,
  visibleCutouts,
  accentColor,
  registerSceneNode,
  onSelect,
}: PrimitiveSceneObjectProps) {
  const morphActive = hasActiveMorph(object.morph);
  const morphKey = morphActive
    ? `${object.morph?.taper}:${object.morph?.bend}:${object.morph?.bendAxis}:${object.morph?.twist}:${object.morph?.shearX}:${object.morph?.shearZ}:${object.morph?.bulge}`
    : 'none';
  const terrainRes = object.terrainResolution ?? DEFAULT_TERRAIN_RESOLUTION;

  const geometry = useMemo(() => {
    if (kind === 'terrain') {
      return createTerrainGeometry(terrainRes);
    }
    const geo = createPrimitiveGeometry(kind, object.morph);
    if (morphActive) applyMeshMorph(geo, object.morph);
    return geo;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, morphActive, morphKey, terrainRes]);

  useEffect(() => {
    if (kind !== 'terrain' || !object.terrainHeights) return;
    updateTerrainGeometryHeights(geometry, object.terrainHeights);
  }, [geometry, kind, object.terrainHeights]);

  useEffect(() => {
    if (kind !== 'terrain') return;
    syncTerrainPaintFromDataUrl(object.id, object.terrainPaintDataUrl ?? null);
  }, [kind, object.id, object.terrainPaintDataUrl]);

  const { activeGeometry, isCarved } = useCsgGeometry(
    object,
    geometry,
    visibleCutouts,
    isDraggingTransform,
  );

  const edgesGeometry = useMemo(() => {
    if (!isSelected || kind === 'terrain') return null;
    return new THREE.EdgesGeometry(activeGeometry, 25);
  }, [activeGeometry, isSelected, kind]);

  const material = useMemo(() => {
    const isFlatSurface = kind === 'floor' || kind === 'terrain';
    const mat = new THREE.MeshStandardMaterial({
      color: DEFAULT_GREYBOX_COLOR,
      roughness: kind === 'terrain' ? 0.92 : 0.84,
      metalness: 0.04,
      side: isFlatSurface ? THREE.DoubleSide : THREE.FrontSide,
      polygonOffset: isFlatSurface,
      polygonOffsetFactor: kind === 'floor' ? -2 : kind === 'terrain' ? -1 : 0,
      polygonOffsetUnits: kind === 'floor' ? -2 : kind === 'terrain' ? -1 : 0,
    });
    if (kind === 'terrain') {
      const paintEntry = getOrCreateTerrainPaint(object.id);
      applyTerrainPaintShader(mat, paintEntry.texture);
    }
    return mat;
  }, [kind, object.id]);

  const outlineMaterial = useMemo(() => new THREE.LineBasicMaterial({ color: accentColor }), [accentColor]);

  useEffect(() => () => {
    disposeGeometryBvh(geometry);
    geometry.dispose();
  }, [geometry]);
  useEffect(() => () => edgesGeometry?.dispose(), [edgesGeometry]);
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => () => outlineMaterial.dispose(), [outlineMaterial]);

  useEffect(() => {
    if (isCarved) return;
    applyWorldSpaceUVs(geometry, kind, object.scale, object.uvTileScale);
  }, [geometry, isCarved, kind, morphKey, object.scale.x, object.scale.y, object.scale.z, object.uvTileScale]);

  useEffect(() => {
    const tex = get3dTexture(object.textureId);
    material.map = tex;
    const isDefaultTint = object.colorTint.toLowerCase() === '#ffffff';
    material.color.set(tex ? object.colorTint : isDefaultTint ? DEFAULT_GREYBOX_COLOR : object.colorTint);
    material.needsUpdate = true;
  }, [material, object.textureId, object.colorTint]);

  const sx = clampScale3d(object.scale.x);
  const sy = clampScale3d(object.scale.y);
  const sz = clampScale3d(object.scale.z);

  return (
    <mesh
      ref={(node) => registerSceneNode(object.id, node)}
      name={object.id}
      geometry={activeGeometry}
      material={material}
      position={[object.position.x, object.position.y, object.position.z]}
      rotation={[
        THREE.MathUtils.degToRad(object.rotation.x),
        THREE.MathUtils.degToRad(object.rotation.y),
        THREE.MathUtils.degToRad(object.rotation.z),
      ]}
      scale={[sx, sy, sz]}
      castShadow={kind !== 'floor'}
      receiveShadow
      onClick={(event) => {
        event.stopPropagation();
        onSelect(object.id, Boolean(event.shiftKey));
      }}
    >
      {isSelected && edgesGeometry && (
        <lineSegments geometry={edgesGeometry} material={outlineMaterial} scale={[1.004, 1.004, 1.004]} raycast={() => null} />
      )}
    </mesh>
  );
}

function CustomSceneObject({
  object,
  isSelected,
  accentColor,
  registerSceneNode,
  onSelect,
}: SceneObjectMeshProps) {
  const assetMeta = getCustomAssetMeta(object.customAssetId);
  const baseSize = assetMeta?.baseSize ?? { x: 1, y: 1, z: 1 };

  const instanceGroup = useMemo(
    () => createCustomObjectInstance(object.customAssetId),
    [object.customAssetId],
  );

  const originalMaterials = useMemo(() => {
    const map = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
    instanceGroup?.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        map.set(child, child.material);
      }
    });
    return map;
  }, [instanceGroup]);

  const edgesGeometry = useMemo(() => {
    if (!isSelected) return null;
    const box = new THREE.BoxGeometry(baseSize.x, baseSize.y, baseSize.z);
    const edges = new THREE.EdgesGeometry(box);
    box.dispose();
    return edges;
  }, [baseSize.x, baseSize.y, baseSize.z, isSelected]);

  const outlineMaterial = useMemo(() => new THREE.LineBasicMaterial({ color: accentColor }), [accentColor]);

  useEffect(() => () => edgesGeometry?.dispose(), [edgesGeometry]);
  useEffect(() => () => outlineMaterial.dispose(), [outlineMaterial]);

  useEffect(() => {
    if (!instanceGroup) return;
    const hasTextureOverride = object.textureId !== null;
    const hasTintOverride = object.colorTint.toLowerCase() !== '#ffffff';
    const overrideTex = hasTextureOverride ? get3dTexture(object.textureId) : null;
    const clonedMats: THREE.Material[] = [];

    originalMaterials.forEach((origMat, mesh) => {
      if (!hasTextureOverride && !hasTintOverride) {
        mesh.material = origMat;
        return;
      }
      if (origMat instanceof THREE.MeshStandardMaterial) {
        const cloned = origMat.clone();
        if (overrideTex) cloned.map = overrideTex;
        if (hasTintOverride) cloned.color.set(object.colorTint);
        cloned.needsUpdate = true;
        mesh.material = cloned;
        clonedMats.push(cloned);
      }
    });

    return () => {
      for (const mat of clonedMats) mat.dispose();
    };
  }, [instanceGroup, object.colorTint, object.textureId, originalMaterials]);

  const sx = clampScale3d(object.scale.x);
  const sy = clampScale3d(object.scale.y);
  const sz = clampScale3d(object.scale.z);

  return (
    <group
      ref={(node) => registerSceneNode(object.id, node)}
      name={object.id}
      position={[object.position.x, object.position.y, object.position.z]}
      rotation={[
        THREE.MathUtils.degToRad(object.rotation.x),
        THREE.MathUtils.degToRad(object.rotation.y),
        THREE.MathUtils.degToRad(object.rotation.z),
      ]}
      scale={[sx, sy, sz]}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(object.id, Boolean(event.shiftKey));
      }}
    >
      {instanceGroup && <primitive object={instanceGroup} />}
      {isSelected && edgesGeometry && (
        <lineSegments
          geometry={edgesGeometry}
          material={outlineMaterial}
          position={[0, baseSize.y * 0.5, 0]}
          raycast={() => null}
        />
      )}
    </group>
  );
}

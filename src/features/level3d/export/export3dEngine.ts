import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { createCustomObjectInstance } from '../customAssets/customAssetRegistry';
import {
  buildCarvedPrimitiveGeometry,
  findIntersectingCutouts,
  isCsgCutout,
} from '../primitives/csgEngine';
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
} from '../primitives/terrainMorphEngine';
import { bakeTerrainPaintTexture } from '../primitives/terrainPaintEngine';
import { buildText3dTexture } from '../scene/text3dCanvas';
import { appendScattersToExportScene } from '../scatter/scatterExportHelper';
import { buildFinalSplineGeometry } from '../primitives/splineCsgEngine';
import { get3dTexture } from '../textures/texture3dRegistry';
import type {
  CustomAsset3d, EnvironmentLightingState, SceneLight3d, SceneMarker3d, SceneObject3d, SceneScatter3d, SceneSpline3d, SceneText3d,
} from '../types';
import { applyLeafMeshNames, createGlbNameRegistry } from './engineGlbHelpers';
import type { GlbExportOptions } from './enginePackageTypes';

const DEFAULT_GREYBOX_COLOR = '#9aa5b4';

async function buildCleanExportScene(
  objects: readonly SceneObject3d[],
  texts: readonly SceneText3d[] = [],
  splines: readonly SceneSpline3d[] = [],
  scatters: readonly SceneScatter3d[] = [],
  options?: GlbExportOptions,
): Promise<{
  scene: THREE.Scene;
  tempGeometries: THREE.BufferGeometry[];
  tempMaterials: THREE.Material[];
  tempTextures: THREE.Texture[];
}> {
  const addCol = Boolean(options?.addGodotCollisionSuffixes);
  const names = createGlbNameRegistry();
  const scene = new THREE.Scene();
  scene.name = 'WorldBuilderLevel3D';
  const tempGeometries: THREE.BufferGeometry[] = [];
  const tempMaterials: THREE.Material[] = [];
  const tempTextures: THREE.Texture[] = [];
  const cutouts = objects.filter(isCsgCutout);
  const terrains = objects.filter((o) => o.kind === 'terrain');

  for (const obj of objects) {
    if (isCsgCutout(obj)) continue;
    const sx = clampScale3d(obj.scale.x);
    const sy = clampScale3d(obj.scale.y);
    const sz = clampScale3d(obj.scale.z);
    const rx = THREE.MathUtils.degToRad(obj.rotation.x);
    const ry = THREE.MathUtils.degToRad(obj.rotation.y);
    const rz = THREE.MathUtils.degToRad(obj.rotation.z);

    if (obj.kind === 'custom') {
      const instance = createCustomObjectInstance(obj.customAssetId);
      if (!instance) continue;
      applyLeafMeshNames(instance, obj.name, addCol, names);
      instance.position.set(obj.position.x, obj.position.y, obj.position.z);
      instance.rotation.set(rx, ry, rz);
      instance.scale.set(sx, sy, sz);
      instance.userData = { id: obj.id, minimapTag: obj.minimapTag, kind: 'custom' };

      const hasTextureOverride = obj.textureId !== null;
      const hasTintOverride = obj.colorTint.toLowerCase() !== '#ffffff';
      const overrideTex = hasTextureOverride ? get3dTexture(obj.textureId) : null;
      if (hasTextureOverride || hasTintOverride) {
        instance.traverse((child) => {
          if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
            const cloned = child.material.clone();
            if (overrideTex) cloned.map = overrideTex;
            if (hasTintOverride) cloned.color.set(obj.colorTint);
            child.material = cloned;
            tempMaterials.push(cloned);
          }
        });
      }
      scene.add(instance);
      continue;
    }

    let geometry: THREE.BufferGeometry;
    const hits = findIntersectingCutouts(obj, cutouts);
    if (obj.kind === 'terrain') {
      geometry = createTerrainGeometry(
        obj.terrainResolution ?? DEFAULT_TERRAIN_RESOLUTION,
        obj.terrainHeights,
      );
      applyWorldSpaceUVs(geometry, obj.kind, obj.scale, obj.uvTileScale);
    } else if (hits.length > 0) {
      geometry = buildCarvedPrimitiveGeometry(obj, hits);
    } else {
      geometry = createPrimitiveGeometry(obj.kind, obj.morph);
      if (hasActiveMorph(obj.morph)) applyMeshMorph(geometry, obj.morph);
      applyWorldSpaceUVs(geometry, obj.kind, obj.scale, obj.uvTileScale);
    }
    tempGeometries.push(geometry);

    const tex = get3dTexture(obj.textureId);
    const bakedPaintTex =
      obj.kind === 'terrain' && obj.terrainPaintDataUrl
        ? await bakeTerrainPaintTexture(obj, tex)
        : null;
    if (bakedPaintTex) {
      tempTextures.push(bakedPaintTex);
      const pos = geometry.getAttribute('position');
      const uv = geometry.getAttribute('uv');
      if (pos instanceof THREE.BufferAttribute && uv instanceof THREE.BufferAttribute) {
        for (let i = 0; i < pos.count; i += 1) {
          uv.setXY(i, pos.getX(i) + 0.5, 0.5 - pos.getZ(i));
        }
        uv.needsUpdate = true;
      }
    }
    const isDefaultTint = obj.colorTint.toLowerCase() === '#ffffff';
    const isFlat = obj.kind === 'floor' || obj.kind === 'terrain';
    const finalTex = bakedPaintTex ?? tex;
    const material = new THREE.MeshStandardMaterial({
      map: finalTex,
      color: bakedPaintTex ? '#ffffff' : tex ? obj.colorTint : isDefaultTint ? DEFAULT_GREYBOX_COLOR : obj.colorTint,
      roughness: obj.kind === 'terrain' ? 0.92 : 0.84,
      metalness: 0.05,
      side: isFlat ? THREE.DoubleSide : THREE.FrontSide,
    });
    tempMaterials.push(material);

    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = names.allocateLeafMeshName(obj.name, addCol);
    mesh.position.set(obj.position.x, obj.position.y, obj.position.z);
    mesh.rotation.set(rx, ry, rz);
    mesh.scale.set(sx, sy, sz);
    mesh.userData = { id: obj.id, minimapTag: obj.minimapTag, kind: obj.kind };
    scene.add(mesh);
  }

  for (const item of texts) {
    const built = buildText3dTexture(item);
    const geo = new THREE.PlaneGeometry(built.widthMeters, built.heightMeters);
    const mat = new THREE.MeshBasicMaterial({
      map: built.texture,
      transparent: true,
      side: THREE.DoubleSide,
      alphaTest: 0.04,
    });
    const textMesh = new THREE.Mesh(geo, mat);
    textMesh.name = names.allocateLeafMeshName(item.name, false);
    textMesh.position.set(item.position.x, item.position.y, item.position.z);
    textMesh.rotation.set(
      THREE.MathUtils.degToRad(item.rotation.x),
      THREE.MathUtils.degToRad(item.rotation.y),
      THREE.MathUtils.degToRad(item.rotation.z),
    );
    textMesh.scale.set(
      clampScale3d(item.scale.x),
      clampScale3d(item.scale.y),
      clampScale3d(item.scale.z),
    );
    textMesh.userData = { id: item.id, kind: 'text3d', text: item.text };
    tempTextures.push(built.texture);
    tempGeometries.push(geo);
    tempMaterials.push(mat);
    scene.add(textMesh);
  }

  for (const sp of splines) {
    const geo = buildFinalSplineGeometry(sp, terrains, cutouts);
    const tex = get3dTexture(sp.textureId);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      color: tex ? '#e5e7eb' : sp.color,
      roughness: sp.mode === 'road' ? 0.94 : 0.85,
      metalness: 0.04,
      side: sp.mode === 'road' ? THREE.DoubleSide : THREE.FrontSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = names.allocateLeafMeshName(sp.name, addCol);
    mesh.userData = { id: sp.id, kind: 'spline', mode: sp.mode };
    tempGeometries.push(geo);
    tempMaterials.push(mat);
    scene.add(mesh);
  }
  if (scatters.length > 0) appendScattersToExportScene(scene, scatters, tempGeometries, tempMaterials, addCol, names);

  return { scene, tempGeometries, tempMaterials, tempTextures };
}

export async function exportSceneToGlb(
  objects: readonly SceneObject3d[],
  texts: readonly SceneText3d[] = [],
  splines: readonly SceneSpline3d[] = [],
  scatters: readonly SceneScatter3d[] = [],
  options?: GlbExportOptions,
): Promise<Blob> {
  const { scene, tempGeometries, tempMaterials, tempTextures } = await buildCleanExportScene(objects, texts, splines, scatters, options);
  const exporter = new GLTFExporter();

  try {
    const result = await exporter.parseAsync(scene, { binary: true });
    if (result instanceof ArrayBuffer) {
      return new Blob([result], { type: 'model/gltf-binary' });
    }
    return new Blob([JSON.stringify(result, null, 2)], { type: 'model/gltf+json' });
  } finally {
    for (const tex of tempTextures) tex.dispose();
    for (const mat of tempMaterials) mat.dispose();
    for (const geo of tempGeometries) geo.dispose();
  }
}

export function buildSceneLayoutJson(
  projectName: string,
  objects: readonly SceneObject3d[],
  customAssets: readonly CustomAsset3d[],
  lights: readonly SceneLight3d[] = [],
  environment?: EnvironmentLightingState,
  texts: readonly SceneText3d[] = [],
  splines: readonly SceneSpline3d[] = [],
  scatters: readonly SceneScatter3d[] = [],
  markers: readonly SceneMarker3d[] = [],
): string {
  const payload = {
    schemaVersion: 1,
    projectType: 'level3d' as const,
    projectName,
    coordinateSystem: 'Y-up',
    units: 'meters',
    exportedAt: new Date().toISOString(),
    environment: environment ?? null,
    lights,
    texts,
    splines,
    scatters,
    markers,
    customAssets: customAssets.map((asset) => ({
      id: asset.id,
      name: asset.name,
      format: asset.format,
      baseSize: asset.baseSize,
    })),
    objects: objects.map((obj) => ({
      id: obj.id,
      name: obj.name,
      kind: obj.kind,
      customAssetId: obj.customAssetId ?? null,
      position: obj.position,
      scale: obj.scale,
      rotationDeg: obj.rotation,
      textureId: obj.textureId,
      colorTint: obj.colorTint,
      uvTileScale: obj.uvTileScale,
      minimapTag: obj.minimapTag,
      morph: obj.morph ?? null,
      terrainResolution: obj.terrainResolution ?? null,
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export function triggerFileDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function sanitizeExportBaseName(raw: string, fallback: string): string {
  const clean = raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-_]/g, '');
  return clean || fallback;
}

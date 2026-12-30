import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import type { CustomAsset3d, Vec3 } from '../types';
import { disposeGeometryBvh } from '../scene/bvhSetup';
import { renderModelThumbnail } from './customAssetThumbnail';

interface RegistryEntry {
  asset: CustomAsset3d;
  template: THREE.Group;
  rawBuffer: ArrayBuffer;
}

const registry = new Map<string, RegistryEntry>();
const TEXTURE_KEYS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'aoMap',
  'emissiveMap',
  'bumpMap',
  'alphaMap',
] as const;

const MIN_UNNORMALIZED_DIM = 0.05;
const MAX_UNNORMALIZED_DIM = 50;
const NORMALIZED_TARGET_DIM = 3;

function disposeMaterialTextures(material: THREE.Material): void {
  const record = material as unknown as Record<string, unknown>;
  for (const key of TEXTURE_KEYS) {
    const val = record[key];
    if (val instanceof THREE.Texture) {
      val.dispose();
    }
  }
}

function disposeHierarchyDeep(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  root.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      if (child.geometry instanceof THREE.BufferGeometry) {
        geometries.add(child.geometry);
      }
      if (Array.isArray(child.material)) {
        for (const mat of child.material) {
          if (mat instanceof THREE.Material) materials.add(mat);
        }
      } else if (child.material instanceof THREE.Material) {
        materials.add(child.material);
      }
    }
  });

  for (const mat of materials) {
    disposeMaterialTextures(mat);
    mat.dispose();
  }
  for (const geo of geometries) {
    disposeGeometryBvh(geo);
    geo.dispose();
  }
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function detectFormat(fileName: string): 'glb' | 'gltf' | 'obj' | null {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.glb')) return 'glb';
  if (lower.endsWith('.gltf')) return 'gltf';
  if (lower.endsWith('.obj')) return 'obj';
  return null;
}

function parseGltfBuffer(buffer: ArrayBuffer): Promise<THREE.Group> {
  const loader = new GLTFLoader();
  return new Promise((resolve, reject) => {
    loader.parse(
      buffer,
      '',
      (gltf) => resolve(gltf.scene),
      (error) => reject(error instanceof Error ? error : new Error('GLTF parse failed')),
    );
  });
}

function normalizeModelGroup(parsed: THREE.Object3D): { root: THREE.Group; baseSize: Vec3 } {
  const root = new THREE.Group();
  root.add(parsed);
  root.updateMatrixWorld(true);

  const initialBox = new THREE.Box3().setFromObject(parsed);
  const initialSize = new THREE.Vector3();
  initialBox.getSize(initialSize);
  const maxDim = Math.max(initialSize.x, initialSize.y, initialSize.z);

  // Only rescale extreme outlier models; preserve 1:1 metric scale ratios for normal models
  if (Number.isFinite(maxDim) && maxDim > 0 && (maxDim < MIN_UNNORMALIZED_DIM || maxDim > MAX_UNNORMALIZED_DIM)) {
    const scaleFactor = NORMALIZED_TARGET_DIM / maxDim;
    parsed.scale.multiplyScalar(scaleFactor);
    root.updateMatrixWorld(true);
  }

  const box = new THREE.Box3().setFromObject(parsed);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  if (!box.isEmpty()) {
    box.getSize(size);
    box.getCenter(center);
    parsed.position.x -= center.x;
    parsed.position.z -= center.z;
    parsed.position.y -= box.min.y;
    root.updateMatrixWorld(true);
  } else {
    size.set(1, 1, 1);
  }

  let hasDefaultFallback = false;
  parsed.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.castShadow = true;
    child.receiveShadow = true;
    if (!child.material) {
      hasDefaultFallback = true;
      child.material = new THREE.MeshStandardMaterial({
        color: '#9aa5b4',
        roughness: 0.82,
        metalness: 0.05,
      });
    } else if (Array.isArray(child.material)) {
      child.material = child.material.map((m) =>
        m instanceof THREE.Material
          ? m
          : new THREE.MeshStandardMaterial({ color: '#9aa5b4', roughness: 0.82, metalness: 0.05 }),
      );
    } else if (
      child.material instanceof THREE.MeshBasicMaterial ||
      (hasDefaultFallback && !child.material)
    ) {
      // Keep GLTF/OBJ materials as authored; ensure basic OBJ imports still render lit if desired
      child.material.needsUpdate = true;
    }
  });

  const baseSize: Vec3 = {
    x: Math.max(0.05, round3(size.x)),
    y: Math.max(0.05, round3(size.y)),
    z: Math.max(0.05, round3(size.z)),
  };

  return { root, baseSize };
}

export async function registerCustomAssetFromFile(file: File): Promise<CustomAsset3d> {
  const format = detectFormat(file.name);
  if (!format) {
    throw new Error('Unsupported 3D model format. Use .glb, .gltf, or .obj.');
  }

  let parsed: THREE.Object3D;
  let rawBuffer: ArrayBuffer;
  if (format === 'obj') {
    const text = await file.text();
    rawBuffer = new TextEncoder().encode(text).buffer;
    const loader = new OBJLoader();
    parsed = loader.parse(text);
    parsed.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        if (!child.geometry.getAttribute('normal')) child.geometry.computeVertexNormals();
        child.material = new THREE.MeshStandardMaterial({ color: '#9aa5b4', roughness: 0.82, metalness: 0.05 });
      }
    });
  } else {
    rawBuffer = await file.arrayBuffer();
    parsed = await parseGltfBuffer(rawBuffer.slice(0));
  }

  const { root, baseSize } = normalizeModelGroup(parsed);
  let previewUrl = '';
  try { previewUrl = renderModelThumbnail(root, baseSize); } catch { previewUrl = ''; }

  const id = `asset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const cleanName = file.name.replace(/\.(glb|gltf|obj)$/i, '');
  const asset: CustomAsset3d = { id, name: cleanName || file.name, format, previewUrl, baseSize };

  registry.set(id, { asset, template: root, rawBuffer });
  return asset;
}

export function getCustomAssetBinary(id: string): { format: 'glb' | 'gltf' | 'obj'; buffer: ArrayBuffer } | null {
  const entry = registry.get(id);
  return entry ? { format: entry.asset.format, buffer: entry.rawBuffer } : null;
}

export async function restoreCustomAssetFromBuffer(
  id: string,
  name: string,
  format: 'glb' | 'gltf' | 'obj',
  buffer: ArrayBuffer,
  cachedPreviewUrl?: string,
): Promise<CustomAsset3d> {
  let parsed: THREE.Object3D;
  if (format === 'obj') {
    const text = new TextDecoder().decode(buffer);
    parsed = new OBJLoader().parse(text);
    parsed.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        if (!child.geometry.getAttribute('normal')) child.geometry.computeVertexNormals();
        child.material = new THREE.MeshStandardMaterial({ color: '#9aa5b4', roughness: 0.82, metalness: 0.05 });
      }
    });
  } else {
    parsed = await parseGltfBuffer(buffer.slice(0));
  }
  const { root, baseSize } = normalizeModelGroup(parsed);
  let previewUrl = cachedPreviewUrl ?? '';
  if (!previewUrl) {
    try { previewUrl = renderModelThumbnail(root, baseSize); } catch { previewUrl = ''; }
  }
  const asset: CustomAsset3d = { id, name, format, previewUrl, baseSize };
  registry.set(id, { asset, template: root, rawBuffer: buffer });
  return asset;
}

export function getCustomAssetMeta(assetId: string | null | undefined): CustomAsset3d | null {
  if (!assetId) return null;
  return registry.get(assetId)?.asset ?? null;
}

export function createCustomObjectInstance(assetId: string | null | undefined): THREE.Group | null {
  if (!assetId) return null;
  const entry = registry.get(assetId);
  if (!entry) return null;
  // Shares BufferGeometries and original materials for fast instancing
  return entry.template.clone(true);
}

export function disposeCustomAsset(assetId: string): void {
  const entry = registry.get(assetId);
  if (!entry) return;
  disposeHierarchyDeep(entry.template);
  registry.delete(assetId);
}

export function disposeAllCustomAssets(): void {
  for (const entry of registry.values()) {
    disposeHierarchyDeep(entry.template);
  }
  registry.clear();
}

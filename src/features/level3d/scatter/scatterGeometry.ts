import * as THREE from 'three';
import { createCustomObjectInstance } from '../customAssets/customAssetRegistry';
import type { ScatterPresetKind, ScatterSourceType } from './scatterTypes';

export interface InstancedPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  castShadow: boolean;
  receiveShadow: boolean;
}

interface ColoredGeoPart {
  geo: THREE.BufferGeometry;
  colorHex: string;
}

function mergeColoredGeometries(parts: readonly ColoredGeoPart[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const c = new THREE.Color();

  for (const part of parts) {
    const g = part.geo.index ? part.geo.toNonIndexed() : part.geo;
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const norm = g.getAttribute('normal') as THREE.BufferAttribute;
    c.set(part.colorHex);
    for (let i = 0; i < pos.count; i += 1) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      normals.push(norm.getX(i), norm.getY(i), norm.getZ(i));
      colors.push(c.r, c.g, c.b);
    }
    if (g !== part.geo) g.dispose();
    part.geo.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function createPineGeometry(): THREE.BufferGeometry {
  const trunk = new THREE.CylinderGeometry(0.11, 0.19, 0.95, 6);
  trunk.translate(0, 0.475, 0);
  const c1 = new THREE.ConeGeometry(1.05, 1.35, 7);
  c1.translate(0, 1.35, 0);
  const c2 = new THREE.ConeGeometry(0.8, 1.15, 7);
  c2.translate(0, 2.05, 0);
  const c3 = new THREE.ConeGeometry(0.52, 0.95, 7);
  c3.translate(0, 2.68, 0);
  return mergeColoredGeometries([
    { geo: trunk, colorHex: '#6b4a2e' },
    { geo: c1, colorHex: '#235334' },
    { geo: c2, colorHex: '#2d6a43' },
    { geo: c3, colorHex: '#3b8252' },
  ]);
}

function createTreeGeometry(): THREE.BufferGeometry {
  const trunk = new THREE.CylinderGeometry(0.13, 0.23, 1.45, 6);
  trunk.translate(0, 0.725, 0);
  const k1 = new THREE.IcosahedronGeometry(0.82, 0);
  k1.translate(0, 1.85, 0);
  const k2 = new THREE.IcosahedronGeometry(0.62, 0);
  k2.translate(0.45, 1.72, 0.28);
  const k3 = new THREE.IcosahedronGeometry(0.58, 0);
  k3.translate(-0.42, 1.78, -0.25);
  return mergeColoredGeometries([
    { geo: trunk, colorHex: '#735035' },
    { geo: k1, colorHex: '#3d7d3f' },
    { geo: k2, colorHex: '#4f9648' },
    { geo: k3, colorHex: '#336b38' },
  ]);
}

function createRockGeometry(): THREE.BufferGeometry {
  const rock = new THREE.DodecahedronGeometry(0.68, 0);
  const pos = rock.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = 0.82 + 0.3 * Math.abs(Math.sin(x * 3.1 + y * 2.4 + z * 4.2));
    pos.setXYZ(i, x * n * 1.12, Math.max(-0.18, y * n * 0.78) + 0.18, z * n);
  }
  pos.needsUpdate = true;
  rock.computeVertexNormals();
  return mergeColoredGeometries([{ geo: rock, colorHex: '#8d9299' }]);
}

function createBushGeometry(): THREE.BufferGeometry {
  const b1 = new THREE.IcosahedronGeometry(0.48, 0);
  b1.translate(0, 0.32, 0);
  const b2 = new THREE.IcosahedronGeometry(0.38, 0);
  b2.translate(0.32, 0.24, 0.18);
  const b3 = new THREE.IcosahedronGeometry(0.36, 0);
  b3.translate(-0.28, 0.24, -0.14);
  const b4 = new THREE.IcosahedronGeometry(0.32, 0);
  b4.translate(-0.1, 0.22, 0.3);
  return mergeColoredGeometries([
    { geo: b1, colorHex: '#3b7338' },
    { geo: b2, colorHex: '#4d8c42' },
    { geo: b3, colorHex: '#2f5f2e' },
    { geo: b4, colorHex: '#5a9b47' },
  ]);
}

function createGrassGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const baseC = new THREE.Color('#2f642c');
  const tipC = new THREE.Color('#77b84f');

  const angles = [0, Math.PI / 3, (Math.PI * 2) / 3];
  for (let i = 0; i < angles.length; i += 1) {
    const a = angles[i]!;
    const dx = Math.cos(a) * 0.22;
    const dz = Math.sin(a) * 0.22;
    const ox = -Math.sin(a) * (i - 1) * 0.06;
    const oz = Math.cos(a) * (i - 1) * 0.06;
    const h = 0.48 + (i % 2) * 0.12;
    const nx = -Math.sin(a);
    const nz = Math.cos(a);
    positions.push(
      ox - dx, 0, oz - dz,
      ox + dx, 0, oz + dz,
      ox + dx * 0.28, h, oz + dz * 0.28,
      ox - dx, 0, oz - dz,
      ox + dx * 0.28, h, oz + dz * 0.28,
      ox - dx * 0.28, h, oz - dz * 0.28,
    );
    for (let k = 0; k < 6; k += 1) normals.push(nx, 0.35, nz);
    colors.push(
      baseC.r, baseC.g, baseC.b,
      baseC.r, baseC.g, baseC.b,
      tipC.r, tipC.g, tipC.b,
      baseC.r, baseC.g, baseC.b,
      tipC.r, tipC.g, tipC.b,
      tipC.r, tipC.g, tipC.b,
    );
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

export function createScatterPresetGeometry(kind: ScatterPresetKind): THREE.BufferGeometry {
  switch (kind) {
    case 'pine':
      return createPineGeometry();
    case 'tree':
      return createTreeGeometry();
    case 'rock':
      return createRockGeometry();
    case 'bush':
      return createBushGeometry();
    case 'grass':
      return createGrassGeometry();
  }
}

export function buildScatterInstancedParts(
  sourceType: ScatterSourceType,
  presetKind: ScatterPresetKind | undefined,
  customAssetId: string | null | undefined,
  colorTint: string,
): { parts: InstancedPart[]; isMissingCustom: boolean } {
  const safeTint = colorTint || '#ffffff';

  if (sourceType === 'custom') {
    const template = createCustomObjectInstance(customAssetId);
    if (template) {
      template.updateMatrixWorld(true);
      const parts: InstancedPart[] = [];
      const applyTint = safeTint.toLowerCase() !== '#ffffff';
      const tintColor = new THREE.Color(safeTint);
      template.traverse((child) => {
        if (!(child instanceof THREE.Mesh) || !(child.geometry instanceof THREE.BufferGeometry)) return;
        const geo = child.geometry.clone();
        geo.applyMatrix4(child.matrixWorld);
        const origMat = Array.isArray(child.material) ? child.material[0] : child.material;
        const mat =
          origMat instanceof THREE.MeshStandardMaterial
            ? origMat.clone()
            : new THREE.MeshStandardMaterial({ color: '#9aa5b4', roughness: 0.85, metalness: 0.04 });
        if (applyTint && mat instanceof THREE.MeshStandardMaterial) {
          mat.color.multiply(tintColor);
        }
        parts.push({ geometry: geo, material: mat, castShadow: true, receiveShadow: true });
      });
      if (parts.length > 0) return { parts, isMissingCustom: false };
    }
    const fallbackGeo = createRockGeometry();
    const fallbackMat = new THREE.MeshStandardMaterial({
      vertexColors: true, color: '#f59e0b', roughness: 0.85, metalness: 0.05, flatShading: true,
    });
    return { parts: [{ geometry: fallbackGeo, material: fallbackMat, castShadow: true, receiveShadow: true }], isMissingCustom: true };
  }

  const kind = presetKind ?? 'pine';
  const geo = createScatterPresetGeometry(kind);
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    color: safeTint,
    roughness: kind === 'grass' ? 0.92 : 0.86,
    metalness: 0.02,
    flatShading: kind !== 'grass',
    side: kind === 'grass' ? THREE.DoubleSide : THREE.FrontSide,
  });
  return {
    parts: [{ geometry: geo, material: mat, castShadow: kind !== 'grass', receiveShadow: true }],
    isMissingCustom: false,
  };
}

export function disposeScatterParts(parts: readonly InstancedPart[]): void {
  for (const part of parts) {
    part.geometry.dispose();
    part.material.dispose();
  }
}

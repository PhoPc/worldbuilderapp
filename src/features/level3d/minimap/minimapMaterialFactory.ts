import * as THREE from 'three';
import { get3dTexture } from '../textures/texture3dRegistry';
import type { SceneObject3d } from '../types';
import type { MinimapSettings } from './minimapTypes';

export function buildMinimapMaterial(
  obj: SceneObject3d,
  settings: MinimapSettings,
  clipPlanes: THREE.Plane[],
  origMat?: THREE.Material,
): THREE.Material {
  const isFlat = obj.kind === 'floor' || obj.kind === 'terrain';
  const isSmooth = obj.kind === 'terrain' || obj.kind === 'sphere' || obj.kind === 'cylinder';

  if (settings.renderStyle === 'mask') {
    const isFloor = obj.minimapTag === 'floor';
    const baseHex = isFloor ? '#f4f4f5' : '#18181b';
    return new THREE.MeshLambertMaterial({
      color: baseHex,
      emissive: baseHex,
      emissiveIntensity: isFloor ? 0.62 : 0.35,
      side: THREE.DoubleSide,
      flatShading: !isSmooth,
      clippingPlanes: clipPlanes,
      polygonOffset: isFlat,
      polygonOffsetFactor: isFlat ? 1 : 0,
      polygonOffsetUnits: isFlat ? 1 : 0,
    });
  }

  if (settings.renderStyle === 'tactical') {
    const cfg = settings.tags[obj.minimapTag];
    return new THREE.MeshLambertMaterial({
      color: cfg.fillColor,
      emissive: cfg.fillColor,
      emissiveIntensity: 0.52,
      side: THREE.DoubleSide,
      flatShading: !isSmooth,
      clippingPlanes: clipPlanes,
      polygonOffset: isFlat,
      polygonOffsetFactor: isFlat ? 1 : 0,
      polygonOffsetUnits: isFlat ? 1 : 0,
    });
  }

  // Top-Down / Isometric Shaded
  if (origMat instanceof THREE.MeshStandardMaterial) {
    const cloned = origMat.clone();
    cloned.side = THREE.DoubleSide;
    cloned.clippingPlanes = clipPlanes;
    if (obj.textureId) cloned.map = get3dTexture(obj.textureId);
    if (obj.colorTint.toLowerCase() !== '#ffffff') cloned.color.set(obj.colorTint);
    cloned.needsUpdate = true;
    return cloned;
  }

  const tex = get3dTexture(obj.textureId);
  const isDefaultTint = obj.colorTint.toLowerCase() === '#ffffff';
  return new THREE.MeshStandardMaterial({
    map: tex,
    color: tex ? obj.colorTint : isDefaultTint ? '#9aa5b4' : obj.colorTint,
    roughness: 0.85,
    metalness: 0.05,
    side: THREE.DoubleSide,
    clippingPlanes: clipPlanes,
    polygonOffset: isFlat,
    polygonOffsetFactor: isFlat ? 1 : 0,
    polygonOffsetUnits: isFlat ? 1 : 0,
  });
}

export function createTerrainPerimeterLines(
  geometry: THREE.BufferGeometry,
  color: string,
  clipPlanes: THREE.Plane[],
): { geometry: THREE.BufferGeometry; material: THREE.LineBasicMaterial; lines: THREE.LineSegments } {
  const pos = geometry.getAttribute('position');
  const pts: number[] = [];
  if (pos instanceof THREE.BufferAttribute) {
    let minX = Infinity; let maxX = -Infinity;
    let minZ = Infinity; let maxZ = -Infinity;
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i); const z = pos.getZ(i);
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    const eps = 0.002;
    const collectEdge = (pred: (x: number, z: number) => boolean, sortKey: (x: number, z: number) => number) => {
      const edge: Array<[number, number, number]> = [];
      for (let i = 0; i < pos.count; i += 1) {
        const x = pos.getX(i); const y = pos.getY(i); const z = pos.getZ(i);
        if (pred(x, z)) edge.push([x, y, z]);
      }
      edge.sort((a, b) => sortKey(a[0], a[2]) - sortKey(b[0], b[2]));
      for (let i = 0; i < edge.length - 1; i += 1) {
        const p = edge[i]!; const q = edge[i + 1]!;
        pts.push(p[0], p[1] + 0.015, p[2], q[0], q[1] + 0.015, q[2]);
      }
    };
    collectEdge((_, z) => Math.abs(z - minZ) < eps, (x) => x);
    collectEdge((_, z) => Math.abs(z - maxZ) < eps, (x) => x);
    collectEdge((x) => Math.abs(x - minX) < eps, (_, z) => z);
    collectEdge((x) => Math.abs(x - maxX) < eps, (_, z) => z);
  }
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const lineMat = new THREE.LineBasicMaterial({ color, clippingPlanes: clipPlanes });
  return { geometry: lineGeo, material: lineMat, lines: new THREE.LineSegments(lineGeo, lineMat) };
}

export function getCreaseColor(obj: SceneObject3d, settings: MinimapSettings): string | null {
  if (settings.renderStyle === 'shaded') return null;
  if (settings.renderStyle === 'mask') {
    return obj.minimapTag === 'floor' ? '#94a3b8' : '#71717a';
  }
  const cfg = settings.tags[obj.minimapTag];
  return cfg.strokeWidth > 0 ? cfg.strokeColor : null;
}

export function createCreaseLinesForMesh(
  geometry: THREE.BufferGeometry,
  color: string,
  clipPlanes: THREE.Plane[],
  thresholdDeg = 18,
): { geometry: THREE.BufferGeometry; material: THREE.LineBasicMaterial; lines: THREE.LineSegments } {
  const edges = new THREE.EdgesGeometry(geometry, thresholdDeg);
  const material = new THREE.LineBasicMaterial({ color, clippingPlanes: clipPlanes });
  return { geometry: edges, material, lines: new THREE.LineSegments(edges, material) };
}

import * as THREE from 'three';
import { getCustomAssetMeta } from '../customAssets/customAssetRegistry';
import { clampScale3d } from '../primitives/primitiveGeometry';
import type { SceneObject3d, SceneText3d } from '../types';
import { objectIntersectsSlice, type MinimapProjection } from './minimapSvgBuilder';
import type { MinimapBounds, MinimapSettings } from './minimapTypes';

export const ISO_ELEVATION_DEG = 35.264;

function getObjectYRange(obj: SceneObject3d): { minY: number; maxY: number } {
  const sy = clampScale3d(obj.scale.y);
  if (obj.kind === 'custom') {
    const baseH = getCustomAssetMeta(obj.customAssetId)?.baseSize.y ?? 1;
    return { minY: obj.position.y, maxY: obj.position.y + baseH * sy };
  }
  if (obj.kind === 'floor') {
    return { minY: obj.position.y - 0.05, maxY: obj.position.y + 0.05 };
  }
  if (obj.kind === 'terrain') {
    let lo = 0;
    let hi = 0;
    for (const h of obj.terrainHeights ?? []) {
      if (h < lo) lo = h;
      if (h > hi) hi = h;
    }
    return { minY: obj.position.y + lo * sy, maxY: obj.position.y + hi * sy };
  }
  return { minY: obj.position.y - sy * 0.5, maxY: obj.position.y + sy * 0.5 };
}

export function computeSceneElevationRange(
  objects: readonly SceneObject3d[],
  texts: readonly SceneText3d[] = [],
): { minY: number; maxY: number } {
  let minY = Infinity;
  let maxY = -Infinity;

  for (const obj of objects) {
    const range = getObjectYRange(obj);
    if (range.minY < minY) minY = range.minY;
    if (range.maxY > maxY) maxY = range.maxY;
  }
  for (const item of texts) {
    if (!item.showOnMinimap) continue;
    if (item.position.y - 0.5 < minY) minY = item.position.y - 0.5;
    if (item.position.y + 0.5 > maxY) maxY = item.position.y + 0.5;
  }

  if (!Number.isFinite(minY) || !Number.isFinite(maxY)) {
    return { minY: -0.5, maxY: 6 };
  }
  const roundHalf = (v: number) => Math.round(v * 2) / 2;
  return {
    minY: roundHalf(minY - 0.5),
    maxY: roundHalf(Math.max(minY + 1, maxY + 0.5)),
  };
}

export function computeSceneBounds3d(
  objects: readonly SceneObject3d[],
  settings: MinimapSettings,
  texts: readonly SceneText3d[] = [],
): THREE.Box3 {
  const box = new THREE.Box3();
  const fullRange = computeSceneElevationRange(objects, texts);

  if (settings.boundsMode === 'custom') {
    const { minX, maxX, minZ, maxZ } = settings.customBounds;
    const loY = settings.sliceEnabled && settings.clipTerrain ? settings.minY : Math.min(fullRange.minY, settings.minY);
    const hiY = settings.sliceEnabled && settings.clipTerrain ? settings.maxY : Math.max(fullRange.maxY, settings.maxY);
    box.min.set(Math.min(minX, maxX - 0.5), loY, Math.min(minZ, maxZ - 0.5));
    box.max.set(Math.max(maxX, minX + 0.5), Math.max(loY + 0.5, hiY), Math.max(maxZ, minZ + 0.5));
    return box;
  }

  for (const obj of objects) {
    if (!settings.tags[obj.minimapTag].visible) continue;
    const isUnclippedTerrain = obj.kind === 'terrain' && !settings.clipTerrain;
    if (settings.sliceEnabled && !isUnclippedTerrain && !objectIntersectsSlice(obj, settings.minY, settings.maxY)) {
      continue;
    }

    const sx = clampScale3d(obj.scale.x);
    const sz = clampScale3d(obj.scale.z);
    const base = obj.kind === 'custom' ? getCustomAssetMeta(obj.customAssetId)?.baseSize : undefined;
    const w = (base?.x ?? 1) * sx;
    const d = (base?.z ?? 1) * sz;
    const yawRad = (obj.rotation.y * Math.PI) / 180;
    const hw = Math.abs(w * 0.5 * Math.cos(yawRad)) + Math.abs(d * 0.5 * Math.sin(yawRad));
    const hd = Math.abs(w * 0.5 * Math.sin(yawRad)) + Math.abs(d * 0.5 * Math.cos(yawRad));
    const yRange = getObjectYRange(obj);
    const clampedMinY = settings.sliceEnabled && !isUnclippedTerrain ? Math.max(yRange.minY, settings.minY) : yRange.minY;
    const clampedMaxY = settings.sliceEnabled && !isUnclippedTerrain ? Math.min(yRange.maxY, settings.maxY) : yRange.maxY;
    box.expandByPoint(new THREE.Vector3(obj.position.x - hw, clampedMinY, obj.position.z - hd));
    box.expandByPoint(new THREE.Vector3(obj.position.x + hw, Math.max(clampedMinY, clampedMaxY), obj.position.z + hd));
  }

  if (settings.show3dLabels) {
    for (const item of texts) {
      if (item.showOnMinimap === false) continue;
      if (settings.sliceEnabled && (item.position.y < settings.minY || item.position.y > settings.maxY)) continue;
      box.expandByPoint(new THREE.Vector3(item.position.x - 1, item.position.y - 0.5, item.position.z - 1));
      box.expandByPoint(new THREE.Vector3(item.position.x + 1, item.position.y + 0.5, item.position.z + 1));
    }
  }

  if (box.isEmpty()) {
    box.min.set(-10, 0, -10);
    box.max.set(10, 4, 10);
  }
  const pad = Math.max(0, settings.paddingMeters);
  box.min.x -= pad;
  box.max.x += pad;
  box.min.z -= pad;
  box.max.z += pad;
  return box;
}

export function build3dGridLines(
  bounds: MinimapBounds,
  spacing: 1 | 5,
  isMask: boolean,
): { geo: THREE.BufferGeometry; mat: THREE.LineBasicMaterial; lines: THREE.LineSegments } {
  const minX = Math.floor(bounds.minX / spacing) * spacing;
  const maxX = Math.ceil(bounds.maxX / spacing) * spacing;
  const minZ = Math.floor(bounds.minZ / spacing) * spacing;
  const maxZ = Math.ceil(bounds.maxZ / spacing) * spacing;
  const pts: number[] = [];
  let c = 0;
  for (let x = minX; x <= maxX && c < 120; x += spacing, c += 1) pts.push(x, -0.03, minZ, x, -0.03, maxZ);
  c = 0;
  for (let z = minZ; z <= maxZ && c < 120; z += spacing, c += 1) pts.push(minX, -0.03, z, maxX, -0.03, z);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const mat = new THREE.LineBasicMaterial({ color: isMask ? '#9ca3af' : '#64748b', transparent: true, opacity: 0.35 });
  return { geo, mat, lines: new THREE.LineSegments(geo, mat) };
}

export function setupTopDownCamera(
  box3: THREE.Box3,
  proj: MinimapProjection,
  settings: MinimapSettings,
): THREE.OrthographicCamera {
  const halfW = proj.spanW * 0.5;
  const halfH = proj.spanH * 0.5;
  const camY = Math.max(box3.max.y + 60, 100);
  const far = Math.max(1000, (camY - box3.min.y) + 200);
  const camera = new THREE.OrthographicCamera(-halfW, halfW, halfH, -halfH, 0.1, far);
  const rad = (settings.rotationDeg * Math.PI) / 180;
  camera.position.set(proj.cx, camY, proj.cz);
  camera.up.set(-Math.sin(rad), 0, -Math.cos(rad));
  camera.lookAt(proj.cx, box3.min.y, proj.cz);
  camera.updateProjectionMatrix();
  return camera;
}

export function setupIsometricCamera(
  box3: THREE.Box3,
  settings: MinimapSettings,
): { camera: THREE.OrthographicCamera; widthPx: number; heightPx: number; pixelsPerMeter: number } {
  const center = new THREE.Vector3();
  box3.getCenter(center);
  const diag = Math.max(box3.getSize(new THREE.Vector3()).length(), 20);
  const azRad = THREE.MathUtils.degToRad(45 + settings.rotationDeg);
  const elRad = THREE.MathUtils.degToRad(ISO_ELEVATION_DEG);
  const dist = Math.max(diag * 2.5, 100);
  const cam = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, dist * 4 + diag * 2 + 200);
  cam.position.set(
    center.x + dist * Math.cos(elRad) * Math.sin(azRad),
    center.y + dist * Math.sin(elRad),
    center.z + dist * Math.cos(elRad) * Math.cos(azRad),
  );
  cam.up.set(0, 1, 0);
  cam.lookAt(center);
  cam.updateMatrixWorld(true);

  const inv = cam.matrixWorldInverse;
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  const corners = [
    [box3.min.x, box3.min.y, box3.min.z], [box3.max.x, box3.min.y, box3.min.z],
    [box3.min.x, box3.max.y, box3.min.z], [box3.max.x, box3.max.y, box3.min.z],
    [box3.min.x, box3.min.y, box3.max.z], [box3.max.x, box3.min.y, box3.max.z],
    [box3.min.x, box3.max.y, box3.max.z], [box3.max.x, box3.max.y, box3.max.z],
  ];
  for (const [cx = 0, cy = 0, cz = 0] of corners) {
    const p = new THREE.Vector3(cx, cy, cz).applyMatrix4(inv);
    if (p.x < minU) minU = p.x;
    if (p.x > maxU) maxU = p.x;
    if (p.y < minV) minV = p.y;
    if (p.y > maxV) maxV = p.y;
  }
  const spanU = Math.max(1, (maxU - minU) * 1.04);
  const spanV = Math.max(1, (maxV - minV) * 1.04);
  const offU = (minU + maxU) * 0.5;
  const offV = (minV + maxV) * 0.5;
  cam.left = offU - spanU * 0.5;
  cam.right = offU + spanU * 0.5;
  cam.bottom = offV - spanV * 0.5;
  cam.top = offV + spanV * 0.5;
  cam.updateProjectionMatrix();

  const res = Math.max(128, Math.min(4096, Math.round(settings.resolution)));
  const pixelsPerMeter = res / Math.max(spanU, spanV, 1);
  return {
    camera: cam,
    widthPx: Math.max(64, Math.round(spanU * pixelsPerMeter)),
    heightPx: Math.max(64, Math.round(spanV * pixelsPerMeter)),
    pixelsPerMeter,
  };
}

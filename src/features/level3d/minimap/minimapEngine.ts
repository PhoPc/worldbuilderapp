import * as THREE from 'three';
import { createCustomObjectInstance, getCustomAssetMeta } from '../customAssets/customAssetRegistry';
import { buildCarvedPrimitiveGeometry, findIntersectingCutouts, isCsgCutout } from '../primitives/csgEngine';
import { applyMeshMorph } from '../primitives/meshMorphEngine';
import { applyWorldSpaceUVs, clampScale3d, createPrimitiveGeometry, hasActiveMorph } from '../primitives/primitiveGeometry';
import { createTerrainGeometry, DEFAULT_TERRAIN_RESOLUTION } from '../primitives/terrainMorphEngine';
import { applyTerrainPaintShader, getOrCreateTerrainPaint, syncTerrainPaintFromDataUrl } from '../primitives/terrainPaintEngine';
import { appendMarkersToMinimapScene, expandBoundsWithMarkers } from '../markers/markerMinimapHelper';
import { appendScattersToMinimapScene, expandBoundsWithScatters } from '../scatter/scatterExportHelper';
import { buildText3dTexture } from '../scene/text3dCanvas';
import type { SceneMarker3d, SceneObject3d, SceneScatter3d, SceneSpline3d, SceneText3d } from '../types';
import {
  build3dGridLines,
  computeSceneBounds3d,
  ISO_ELEVATION_DEG,
  setupIsometricCamera,
  setupTopDownCamera,
} from './minimapCamera';
import { buildMinimapMaterial, createCreaseLinesForMesh, createTerrainPerimeterLines, getCreaseColor } from './minimapMaterialFactory';
import { appendSplinesToMinimapScene, expandBoundsWithSplines } from './minimapSplineHelper';
import { buildMinimapSvg, createMinimapProjection, drawCanvasGridOverlay, objectIntersectsSlice } from './minimapSvgBuilder';
import { MINIMAP_TAG_ORDER, type MinimapBounds, type MinimapMetadata, type MinimapRenderResult, type MinimapSettings } from './minimapTypes';

let sharedRenderer: THREE.WebGLRenderer | null = null;

function getOrCreateMinimapRenderer(width: number, height: number): THREE.WebGLRenderer {
  if (!sharedRenderer) {
    sharedRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    sharedRenderer.localClippingEnabled = true;
    sharedRenderer.outputColorSpace = THREE.SRGBColorSpace;
  }
  sharedRenderer.setPixelRatio(1);
  sharedRenderer.setSize(width, height, false);
  return sharedRenderer;
}

export function disposeMinimapRenderer(): void {
  if (!sharedRenderer) return;
  sharedRenderer.dispose();
  sharedRenderer.forceContextLoss();
  sharedRenderer = null;
}

export function computeMinimapBounds(objects: readonly SceneObject3d[], settings: MinimapSettings): MinimapBounds {
  const b = computeSceneBounds3d(objects, settings);
  return { minX: b.min.x, maxX: b.max.x, minZ: b.min.z, maxZ: b.max.z };
}

function buildMetadata(bounds: MinimapBounds, settings: MinimapSettings, widthPx: number, heightPx: number, pixelsPerMeter: number): MinimapMetadata {
  const r = (v: number) => Math.round(v * 1000) / 1000;
  return {
    schemaVersion: 1, minX: r(bounds.minX), maxX: r(bounds.maxX), minZ: r(bounds.minZ), maxZ: r(bounds.maxZ),
    minY: r(settings.minY), maxY: r(settings.maxY), sliceEnabled: settings.sliceEnabled,
    widthPx, heightPx, pixelsPerMeter: r(pixelsPerMeter),
    rotationDeg: settings.rotationDeg, cameraElevationDeg: settings.viewMode === 'isometric' ? ISO_ELEVATION_DEG : 90,
    viewMode: settings.viewMode, renderStyle: settings.renderStyle,
  };
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Failed to encode minimap PNG'))), 'image/png');
  });
}

export async function renderMinimapOutput(
  objects: readonly SceneObject3d[],
  settings: MinimapSettings,
  texts: readonly SceneText3d[] = [],
  splines: readonly SceneSpline3d[] = [],
  scatters: readonly SceneScatter3d[] = [],
  markers: readonly SceneMarker3d[] = [],
): Promise<MinimapRenderResult> {
  const cutouts = objects.filter(isCsgCutout);
  const solidObjects = objects.filter((o) => !isCsgCutout(o));
  const terrains = solidObjects.filter((o) => o.kind === 'terrain');
  const box3 = computeSceneBounds3d(solidObjects, settings, texts);
  if (splines.length > 0 && settings.boundsMode !== 'custom') expandBoundsWithSplines(box3, splines);
  if (scatters.length > 0 && settings.boundsMode !== 'custom') expandBoundsWithScatters(box3, scatters);
  if (settings.includeTacticalMarkers && markers.length > 0 && settings.boundsMode !== 'custom') expandBoundsWithMarkers(box3, markers);
  const bounds: MinimapBounds = { minX: box3.min.x, maxX: box3.max.x, minZ: box3.min.z, maxZ: box3.max.z };
  const isIso = settings.viewMode === 'isometric';
  const proj = createMinimapProjection(bounds, settings.resolution, settings.rotationDeg);

  if (!isIso && settings.format === 'svg' && settings.renderStyle !== 'shaded') {
    const svgText = buildMinimapSvg(solidObjects, bounds, settings, proj, texts, splines, scatters, markers);
    const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
    return { previewUrl: URL.createObjectURL(blob), blob, metadata: buildMetadata(bounds, settings, proj.widthPx, proj.heightPx, proj.pixelsPerMeter), byteSize: blob.size };
  }

  const activeClipPlanes = settings.sliceEnabled
    ? [
        new THREE.Plane(new THREE.Vector3(0, -1, 0), settings.maxY),
        new THREE.Plane(new THREE.Vector3(0, 1, 0), -settings.minY),
      ]
    : [];

  const scene = new THREE.Scene();
  const tempGeos: THREE.BufferGeometry[] = [];
  const tempMats: THREE.Material[] = [];
  const tempTextures: THREE.Texture[] = [];

  try {
    scene.add(new THREE.HemisphereLight('#ffffff', '#64748b', settings.renderStyle === 'shaded' ? 1.35 : 0.72));
    const sun = new THREE.DirectionalLight('#ffffff', settings.renderStyle === 'shaded' ? 1.05 : 0.65);
    sun.position.set(16, 40, 12);
    scene.add(sun);

    const ordered = solidObjects
      .filter((obj) => {
        if (!settings.tags[obj.minimapTag].visible) return false;
        if (!settings.sliceEnabled) return true;
        if (obj.kind === 'terrain' && !settings.clipTerrain) return true;
        return objectIntersectsSlice(obj, settings.minY, settings.maxY);
      })
      .sort((a, b) => MINIMAP_TAG_ORDER.indexOf(a.minimapTag) - MINIMAP_TAG_ORDER.indexOf(b.minimapTag));

    for (const obj of ordered) {
      const tagOrder = MINIMAP_TAG_ORDER.indexOf(obj.minimapTag);
      const sx = clampScale3d(obj.scale.x); const sy = clampScale3d(obj.scale.y); const sz = clampScale3d(obj.scale.z);
      const rx = THREE.MathUtils.degToRad(obj.rotation.x);
      const ry = THREE.MathUtils.degToRad(obj.rotation.y);
      const rz = THREE.MathUtils.degToRad(obj.rotation.z);
      const creaseColor = getCreaseColor(obj, settings);
      const objClips = obj.kind === 'terrain' && !settings.clipTerrain ? [] : activeClipPlanes;

      if (obj.kind === 'custom') {
        const instance = createCustomObjectInstance(obj.customAssetId);
        if (!instance) continue;
        instance.position.set(obj.position.x, obj.position.y, obj.position.z);
        instance.rotation.set(rx, ry, rz);
        instance.scale.set(sx, sy, sz);
        instance.traverse((child) => {
          if (!(child instanceof THREE.Mesh)) return;
          const orig = Array.isArray(child.material) ? child.material[0] : child.material;
          const mat = buildMinimapMaterial(obj, settings, objClips, orig instanceof THREE.Material ? orig : undefined);
          child.material = mat;
          child.renderOrder = tagOrder;
          tempMats.push(mat);
          if (creaseColor && child.geometry instanceof THREE.BufferGeometry) {
            const crease = createCreaseLinesForMesh(child.geometry, creaseColor, objClips, 18);
            crease.lines.renderOrder = tagOrder + 0.5;
            child.add(crease.lines);
            tempGeos.push(crease.geometry);
            tempMats.push(crease.material);
          }
        });
        scene.add(instance);
        continue;
      }

      const hits = obj.kind !== 'terrain' ? findIntersectingCutouts(obj, cutouts) : [];
      const geometry = obj.kind === 'terrain'
        ? createTerrainGeometry(obj.terrainResolution ?? DEFAULT_TERRAIN_RESOLUTION, obj.terrainHeights)
        : hits.length > 0
          ? buildCarvedPrimitiveGeometry(obj, hits)
          : createPrimitiveGeometry(obj.kind, obj.morph);
      if (hits.length === 0) {
        if (obj.kind !== 'terrain' && hasActiveMorph(obj.morph)) applyMeshMorph(geometry, obj.morph);
        applyWorldSpaceUVs(geometry, obj.kind, obj.scale, obj.uvTileScale);
      }
      tempGeos.push(geometry);

      const mat = buildMinimapMaterial(obj, settings, objClips);
      if (obj.kind === 'terrain' && settings.renderStyle === 'shaded' && obj.terrainPaintDataUrl && mat instanceof THREE.MeshStandardMaterial) {
        const paintEntry = getOrCreateTerrainPaint(obj.id);
        syncTerrainPaintFromDataUrl(obj.id, obj.terrainPaintDataUrl);
        applyTerrainPaintShader(mat, paintEntry.texture);
      }
      tempMats.push(mat);
      const mesh = new THREE.Mesh(geometry, mat);
      mesh.position.set(obj.position.x, obj.position.y, obj.position.z);
      mesh.rotation.set(rx, ry, rz);
      mesh.scale.set(sx, sy, sz);
      mesh.renderOrder = tagOrder;
      scene.add(mesh);

      if (creaseColor) {
        const crease = obj.kind === 'terrain'
          ? createTerrainPerimeterLines(geometry, creaseColor, objClips)
          : createCreaseLinesForMesh(geometry, creaseColor, objClips, 18);
        crease.lines.position.copy(mesh.position);
        crease.lines.rotation.copy(mesh.rotation);
        crease.lines.scale.copy(mesh.scale);
        crease.lines.renderOrder = tagOrder + 0.5;
        tempGeos.push(crease.geometry);
        tempMats.push(crease.material);
        scene.add(crease.lines);
      }
    }

    if (splines.length > 0) appendSplinesToMinimapScene(scene, splines, terrains, cutouts, settings, activeClipPlanes, tempGeos, tempMats);
    if (scatters.length > 0) appendScattersToMinimapScene(scene, scatters, settings, activeClipPlanes, tempGeos, tempMats);
    if (settings.includeTacticalMarkers && markers.length > 0) appendMarkersToMinimapScene(scene, markers, settings, tempGeos, tempMats);

    if (isIso && settings.showGrid) {
      const g = build3dGridLines(bounds, settings.gridSpacing, settings.renderStyle === 'mask');
      tempGeos.push(g.geo); tempMats.push(g.mat); scene.add(g.lines);
    }

    let camera: THREE.OrthographicCamera; let widthPx = proj.widthPx; let heightPx = proj.heightPx; let ppm = proj.pixelsPerMeter;
    if (isIso) {
      const iso = setupIsometricCamera(box3, settings);
      camera = iso.camera; widthPx = iso.widthPx; heightPx = iso.heightPx; ppm = iso.pixelsPerMeter;
    } else {
      camera = setupTopDownCamera(box3, proj, settings);
    }
    camera.updateMatrixWorld(true);

    if (settings.show3dLabels) {
      const camDir = new THREE.Vector3();
      for (const item of texts) {
        if (item.showOnMinimap === false) continue;
        if (settings.sliceEnabled && (item.position.y < settings.minY || item.position.y > settings.maxY)) continue;
        const built = buildText3dTexture(item);
        built.texture.colorSpace = THREE.SRGBColorSpace;
        built.texture.needsUpdate = true;
        const geo = new THREE.PlaneGeometry(built.widthMeters, built.heightMeters);

        const isBillboard = item.orientation === 'billboard';
        const euler = new THREE.Euler(
          THREE.MathUtils.degToRad(item.rotation.x),
          THREE.MathUtils.degToRad(item.rotation.y),
          THREE.MathUtils.degToRad(item.rotation.z),
        );
        const normal = new THREE.Vector3(0, 0, 1).applyEuler(euler).normalize();
        const faceTopDown = !isBillboard && !isIso && Math.abs(normal.y) < 0.25;
        const useOverlay = isBillboard || faceTopDown;

        const mat = new THREE.MeshBasicMaterial({
          map: built.texture,
          transparent: true,
          side: THREE.DoubleSide,
          alphaTest: 0.04,
          depthTest: !useOverlay,
          depthWrite: false,
          toneMapped: false,
          polygonOffset: !useOverlay,
          polygonOffsetFactor: !useOverlay ? -4 : 0,
          polygonOffsetUnits: !useOverlay ? -4 : 0,
        });
        const m = new THREE.Mesh(geo, mat);
        m.position.set(item.position.x, item.position.y, item.position.z);
        m.scale.set(clampScale3d(item.scale.x), clampScale3d(item.scale.y), clampScale3d(item.scale.z));

        if (useOverlay) {
          m.quaternion.copy(camera.quaternion);
          m.renderOrder = 50;
        } else {
          // Keep exact 3D pose in Iso (and flat world texts in Top-Down); nudge 0.03m toward camera to avoid Z-fighting
          m.rotation.copy(euler);
          camDir.copy(camera.position).sub(m.position);
          const nudge = normal.clone();
          if (nudge.dot(camDir) < 0) nudge.negate();
          m.position.addScaledVector(nudge, 0.03);
          m.renderOrder = 40;
        }

        tempTextures.push(built.texture); tempGeos.push(geo); tempMats.push(mat); scene.add(m);
      }
    }

    const renderer = getOrCreateMinimapRenderer(widthPx, heightPx);
    renderer.setClearColor(0x000000, 0);
    renderer.render(scene, camera);

    const out = document.createElement('canvas'); out.width = widthPx; out.height = heightPx;
    const ctx = out.getContext('2d');
    if (!ctx) throw new Error('Unable to create 2D context for minimap');
    if (!settings.transparentBg) {
      ctx.fillStyle = settings.renderStyle === 'mask' ? '#f4f4f5' : settings.bgColor;
      ctx.fillRect(0, 0, widthPx, heightPx);
    }
    ctx.drawImage(renderer.domElement, 0, 0, widthPx, heightPx);
    if (!isIso) drawCanvasGridOverlay(ctx, bounds, settings, proj);

    const blob = await canvasToPngBlob(out);
    return { previewUrl: URL.createObjectURL(blob), blob, metadata: buildMetadata(bounds, settings, widthPx, heightPx, ppm), byteSize: blob.size };
  } finally {
    for (const tex of tempTextures) tex.dispose();
    for (const mat of tempMats) mat.dispose();
    for (const geo of tempGeos) geo.dispose();
  }
}

export { getCustomAssetMeta };

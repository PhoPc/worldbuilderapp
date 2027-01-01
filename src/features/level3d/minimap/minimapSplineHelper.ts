import * as THREE from 'three';
import { buildFinalSplineGeometry } from '../primitives/splineCsgEngine';
import { sampleSplinePoints } from '../splines/splineMeshEngine';
import type { SceneObject3d, SceneSpline3d } from '../types';
import { createCreaseLinesForMesh } from './minimapMaterialFactory';
import { escapeXml, projectWorldXZ, type MinimapProjection } from './minimapSvgBuilder';
import type { MinimapSettings } from './minimapTypes';

export function expandBoundsWithSplines(
  box: THREE.Box3,
  splines: readonly SceneSpline3d[],
): void {
  for (const sp of splines) {
    const pad = Math.max(0.5, sp.width * 0.5);
    for (const p of sp.points) {
      box.expandByPoint(new THREE.Vector3(p.x - pad, p.y, p.z - pad));
      box.expandByPoint(new THREE.Vector3(p.x + pad, p.y + (sp.mode === 'road' ? 0.1 : sp.height), p.z + pad));
    }
  }
}

export function appendSplinesToMinimapScene(
  scene: THREE.Scene,
  splines: readonly SceneSpline3d[],
  terrains: readonly SceneObject3d[],
  cutouts: readonly SceneObject3d[],
  settings: MinimapSettings,
  clipPlanes: THREE.Plane[],
  tempGeos: THREE.BufferGeometry[],
  tempMats: THREE.Material[],
): void {
  const isMask = settings.renderStyle === 'mask';
  const isShaded = settings.renderStyle === 'shaded';

  for (const sp of splines) {
    const tagKey = sp.mode === 'road' ? 'floor' : sp.mode === 'wall' ? 'wall' : 'cover';
    const tagCfg = settings.tags[tagKey];
    if (!tagCfg.visible) continue;

    const geo = buildFinalSplineGeometry(sp, terrains, cutouts);
    tempGeos.push(geo);

    let mat: THREE.Material;
    if (isShaded) {
      mat = new THREE.MeshStandardMaterial({
        color: sp.color,
        roughness: sp.mode === 'road' ? 0.94 : 0.85,
        side: sp.mode === 'road' ? THREE.DoubleSide : THREE.FrontSide,
        clippingPlanes: clipPlanes,
      });
    } else {
      const fill = isMask ? (sp.mode === 'road' ? '#ffffff' : '#000000') : tagCfg.fillColor;
      mat = new THREE.MeshBasicMaterial({
        color: fill,
        side: THREE.DoubleSide,
        clippingPlanes: clipPlanes,
      });
    }
    tempMats.push(mat);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = sp.mode === 'road' ? 1 : sp.mode === 'fence' ? 3 : 4;
    scene.add(mesh);

    if (!isMask && !isShaded && sp.mode !== 'road' && tagCfg.strokeWidth > 0) {
      const crease = createCreaseLinesForMesh(geo, tagCfg.strokeColor, clipPlanes, 24);
      crease.lines.renderOrder = mesh.renderOrder + 0.5;
      tempGeos.push(crease.geometry);
      tempMats.push(crease.material);
      scene.add(crease.lines);
    }
  }
}

export function buildMinimapSvgSplines(
  splines: readonly SceneSpline3d[],
  terrains: readonly SceneObject3d[],
  settings: MinimapSettings,
  proj: MinimapProjection,
): string[] {
  if (splines.length === 0) return [];
  const isMask = settings.renderStyle === 'mask';
  const lines: string[] = ['<g id="scene-splines" fill="none">'];

  for (const sp of splines) {
    const tagKey = sp.mode === 'road' ? 'floor' : sp.mode === 'wall' ? 'wall' : 'cover';
    const tagCfg = settings.tags[tagKey];
    if (!tagCfg.visible) continue;
    const samples = sampleSplinePoints(sp, terrains);
    if (samples.length < 2) continue;

    const pts = samples.map((s) => {
      const pt = projectWorldXZ(s.pos.x, s.pos.z, proj);
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    });
    if (sp.closed) pts.push(pts[0]!);
    const strokeW = Math.max(1.5, sp.width * proj.pixelsPerMeter);
    const color = isMask ? (sp.mode === 'road' ? '#ffffff' : '#000000') : tagCfg.fillColor;
    lines.push(
      `<polyline points="${pts.join(' ')}" stroke="${escapeXml(color)}" stroke-width="${strokeW.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"${sp.mode === 'fence' ? ' stroke-dasharray="4 3"' : ''}/>`,
    );
  }
  lines.push('</g>');
  return lines;
}

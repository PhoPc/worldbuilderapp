import * as THREE from 'three';
import { escapeXml, projectWorldXZ, type MinimapProjection } from '../minimap/minimapSvgBuilder';
import type { MinimapSettings } from '../minimap/minimapTypes';
import type { SceneMarker3d } from '../types';
import { computeCoverSideArrows, computePatrolSegmentArrows } from './markerGeometry';
import { COVER_HEIGHT_METERS } from './markerTypes';

export function expandBoundsWithMarkers(box: THREE.Box3, markers: readonly SceneMarker3d[]): void {
  for (const m of markers) {
    if (m.kind === 'spawn') {
      box.expandByPoint(new THREE.Vector3(m.position.x - 1, m.position.y, m.position.z - 1));
      box.expandByPoint(new THREE.Vector3(m.position.x + 1, m.position.y + 1.8, m.position.z + 1));
    } else if (m.kind === 'trigger') {
      const hx = m.scale.x * 0.5;
      const hz = m.scale.z * 0.5;
      const r = Math.hypot(hx, hz);
      box.expandByPoint(new THREE.Vector3(m.position.x - r, m.position.y - m.scale.y * 0.5, m.position.z - r));
      box.expandByPoint(new THREE.Vector3(m.position.x + r, m.position.y + m.scale.y * 0.5, m.position.z + r));
    } else {
      for (const p of m.points) {
        box.expandByPoint(new THREE.Vector3(p.x - 0.5, p.y, p.z - 0.5));
        box.expandByPoint(new THREE.Vector3(p.x + 0.5, p.y + 1.2, p.z + 0.5));
      }
    }
  }
}

export function appendMarkersToMinimapScene(
  scene: THREE.Scene,
  markers: readonly SceneMarker3d[],
  settings: MinimapSettings,
  tempGeos: THREE.BufferGeometry[],
  tempMats: THREE.Material[],
): void {
  if (!settings.includeTacticalMarkers || markers.length === 0) return;

  const isIso = settings.viewMode === 'isometric';

  for (const m of markers) {
    if (settings.sliceEnabled) {
      const yVal =
        m.kind === 'spawn' || m.kind === 'trigger'
          ? m.position.y
          : m.points.length > 0
            ? m.points[0]!.y
            : 0;
      if (yVal < settings.minY - 1 || yVal > settings.maxY + 1) continue;
    }

    const baseY = isIso ? 0.08 : 0.25;

    if (m.kind === 'spawn') {
      const g = new THREE.Group();
      g.position.set(m.position.x, m.position.y + baseY, m.position.z);
      g.rotation.y = THREE.MathUtils.degToRad(m.rotationY);

      const discGeo = new THREE.CircleGeometry(0.55, 20);
      discGeo.rotateX(-Math.PI / 2);
      const discMat = new THREE.MeshBasicMaterial({ color: m.color, transparent: true, opacity: 0.9, depthTest: false, side: THREE.DoubleSide });
      const ringGeo = new THREE.RingGeometry(0.58, 0.72, 20);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false, side: THREE.DoubleSide });
      const arrowGeo = new THREE.ConeGeometry(0.28, 0.65, 3);
      arrowGeo.rotateX(Math.PI / 2);
      const arrowMat = new THREE.MeshBasicMaterial({ color: m.color, depthTest: false, side: THREE.DoubleSide });

      const disc = new THREE.Mesh(discGeo, discMat);
      const ring = new THREE.Mesh(ringGeo, ringMat);
      const arrow = new THREE.Mesh(arrowGeo, arrowMat);
      arrow.position.set(0, 0.02, 0.95);
      disc.renderOrder = 46; ring.renderOrder = 47; arrow.renderOrder = 47;
      g.add(disc, ring, arrow);
      scene.add(g);
      tempGeos.push(discGeo, ringGeo, arrowGeo);
      tempMats.push(discMat, ringMat, arrowMat);
      continue;
    }

    if (m.kind === 'trigger') {
      const g = new THREE.Group();
      g.position.set(m.position.x, isIso ? m.position.y : m.position.y + baseY, m.position.z);
      g.rotation.set(
        isIso ? THREE.MathUtils.degToRad(m.rotation.x) : 0,
        THREE.MathUtils.degToRad(m.rotation.y),
        isIso ? THREE.MathUtils.degToRad(m.rotation.z) : 0,
      );
      g.scale.set(m.scale.x, isIso ? m.scale.y : 0.1, m.scale.z);

      const boxGeo = new THREE.BoxGeometry(1, 1, 1);
      const fillMat = new THREE.MeshBasicMaterial({ color: m.color, transparent: true, opacity: 0.24, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
      const edgesGeo = new THREE.EdgesGeometry(boxGeo);
      const edgeMat = new THREE.LineBasicMaterial({ color: m.color, depthTest: false });
      const fill = new THREE.Mesh(boxGeo, fillMat);
      const edges = new THREE.LineSegments(edgesGeo, edgeMat);
      fill.renderOrder = 44; edges.renderOrder = 45;
      g.add(fill, edges);
      scene.add(g);
      tempGeos.push(boxGeo, edgesGeo);
      tempMats.push(fillMat, edgeMat);
      continue;
    }

    if (m.kind === 'cover' && m.points.length >= 2) {
      const pts = m.points.map((p) => new THREE.Vector3(p.x, p.y + baseY + 0.1, p.z));
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const lineMat = new THREE.LineBasicMaterial({ color: m.color, depthTest: false });
      const line = new THREE.Line(lineGeo, lineMat);
      line.renderOrder = 45;
      scene.add(line);
      tempGeos.push(lineGeo);
      tempMats.push(lineMat);

      const arrows = computeCoverSideArrows(m.points, m.side, COVER_HEIGHT_METERS[m.coverHeight]);
      const tickGeo = new THREE.ConeGeometry(0.18, 0.36, 3);
      tickGeo.rotateX(Math.PI / 2);
      const tickMat = new THREE.MeshBasicMaterial({ color: m.color, depthTest: false, side: THREE.DoubleSide });
      tempGeos.push(tickGeo);
      tempMats.push(tickMat);
      for (const ar of arrows) {
        const mesh = new THREE.Mesh(tickGeo, tickMat);
        mesh.position.set(ar.x, ar.y, ar.z);
        mesh.rotation.y = ar.rotY;
        mesh.renderOrder = 46;
        scene.add(mesh);
      }
      continue;
    }

    if (m.kind === 'patrol' && m.points.length >= 2) {
      const pts = m.points.map((p) => new THREE.Vector3(p.x, p.y + baseY + 0.12, p.z));
      if (m.closed && pts.length > 2) pts.push(pts[0]!.clone());
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const lineMat = new THREE.LineBasicMaterial({ color: m.color, depthTest: false });
      const line = new THREE.Line(lineGeo, lineMat);
      line.renderOrder = 45;
      scene.add(line);
      tempGeos.push(lineGeo);
      tempMats.push(lineMat);

      const dotGeo = new THREE.CircleGeometry(0.28, 14);
      dotGeo.rotateX(-Math.PI / 2);
      const dotMat = new THREE.MeshBasicMaterial({ color: m.color, depthTest: false, side: THREE.DoubleSide });
      const arrowGeo = new THREE.ConeGeometry(0.2, 0.45, 3);
      arrowGeo.rotateX(Math.PI / 2);
      tempGeos.push(dotGeo, arrowGeo);
      tempMats.push(dotMat);
      for (const p of m.points) {
        const dot = new THREE.Mesh(dotGeo, dotMat);
        dot.position.set(p.x, p.y + baseY + 0.14, p.z);
        dot.renderOrder = 46;
        scene.add(dot);
      }
      for (const ar of computePatrolSegmentArrows(m.points, m.closed)) {
        const cone = new THREE.Mesh(arrowGeo, dotMat);
        cone.position.set(ar.x, ar.y, ar.z);
        cone.rotation.y = ar.rotY;
        cone.renderOrder = 46;
        scene.add(cone);
      }
    }
  }
}

export function buildMinimapSvgMarkers(
  markers: readonly SceneMarker3d[],
  settings: MinimapSettings,
  proj: MinimapProjection,
): string[] {
  if (!settings.includeTacticalMarkers || markers.length === 0) return [];
  const lines: string[] = ['<g id="tactical-markers">'];

  for (const m of markers) {
    const color = escapeXml(m.color);
    if (m.kind === 'spawn') {
      const pt = projectWorldXZ(m.position.x, m.position.z, proj);
      const r = Math.max(5, 0.55 * proj.pixelsPerMeter);
      const rad = THREE.MathUtils.degToRad(m.rotationY);
      const tipX = pt.x + Math.sin(rad) * r * 1.9;
      const tipY = pt.y + Math.cos(rad) * r * 1.9;
      lines.push(`<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="${r.toFixed(1)}" fill="${color}" fill-opacity="0.88" stroke="#ffffff" stroke-width="1.5"/>`);
      lines.push(`<line x1="${pt.x.toFixed(1)}" y1="${pt.y.toFixed(1)}" x2="${tipX.toFixed(1)}" y2="${tipY.toFixed(1)}" stroke="${color}" stroke-width="2.5" stroke-linecap="round"/>`);
      continue;
    }

    if (m.kind === 'trigger') {
      const hw = m.scale.x * 0.5;
      const hd = m.scale.z * 0.5;
      const yawRad = (-m.rotation.y * Math.PI) / 180;
      const cosY = Math.cos(yawRad);
      const sinY = Math.sin(yawRad);
      const corners = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([lx = 0, lz = 0]) => {
        const p = projectWorldXZ(m.position.x + lx * cosY - lz * sinY, m.position.z + lx * sinY + lz * cosY, proj);
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      });
      lines.push(`<polygon points="${corners.join(' ')}" fill="${color}" fill-opacity="0.2" stroke="${color}" stroke-width="2" stroke-dasharray="5 3"/>`);
      continue;
    }

    if (m.kind === 'cover' && m.points.length >= 2) {
      const pts = m.points.map((p) => {
        const sp = projectWorldXZ(p.x, p.z, proj);
        return `${sp.x.toFixed(1)},${sp.y.toFixed(1)}`;
      });
      const sw = m.coverHeight === 'high' ? 5 : 3;
      lines.push(`<polyline points="${pts.join(' ')}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`);
      for (const ar of computeCoverSideArrows(m.points, m.side, COVER_HEIGHT_METERS[m.coverHeight])) {
        const p1 = projectWorldXZ(ar.x, ar.z, proj);
        const p2 = projectWorldXZ(ar.x + Math.sin(ar.rotY) * 0.35, ar.z + Math.cos(ar.rotY) * 0.35, proj);
        lines.push(`<line x1="${p1.x.toFixed(1)}" y1="${p1.y.toFixed(1)}" x2="${p2.x.toFixed(1)}" y2="${p2.y.toFixed(1)}" stroke="${color}" stroke-width="2"/>`);
      }
      continue;
    }

    if (m.kind === 'patrol' && m.points.length >= 2) {
      const pts = m.points.map((p) => {
        const sp = projectWorldXZ(p.x, p.z, proj);
        return `${sp.x.toFixed(1)},${sp.y.toFixed(1)}`;
      });
      if (m.closed && pts.length > 2) pts.push(pts[0]!);
      lines.push(`<polyline points="${pts.join(' ')}" fill="none" stroke="${color}" stroke-width="2" stroke-dasharray="6 4" stroke-linejoin="round"/>`);
      for (const p of m.points) {
        const sp = projectWorldXZ(p.x, p.z, proj);
        lines.push(`<circle cx="${sp.x.toFixed(1)}" cy="${sp.y.toFixed(1)}" r="4" fill="${color}" stroke="#ffffff" stroke-width="1"/>`);
      }
    }
  }

  lines.push('</g>');
  return lines;
}

import * as THREE from 'three';
import type { GlbNameRegistry } from '../export/engineGlbHelpers';
import { projectWorldXZ, type MinimapProjection } from '../minimap/minimapSvgBuilder';
import type { MinimapSettings } from '../minimap/minimapTypes';
import { buildScatterInstancedParts } from './scatterGeometry';
import type { SceneScatter3d } from './scatterTypes';

const dummyObj = new THREE.Object3D();
const scratchEuler = new THREE.Euler(0, 0, 0, 'YXZ');

export function expandBoundsWithScatters(
  box: THREE.Box3,
  scatters: readonly SceneScatter3d[],
): void {
  for (const layer of scatters) {
    for (const inst of layer.instances) {
      const r = Math.max(0.5, inst.scale);
      box.expandByPoint(new THREE.Vector3(inst.position.x - r, inst.position.y, inst.position.z - r));
      box.expandByPoint(new THREE.Vector3(inst.position.x + r, inst.position.y + r * 2.5, inst.position.z + r));
    }
  }
}

export function appendScattersToExportScene(
  scene: THREE.Scene,
  scatters: readonly SceneScatter3d[],
  tempGeometries: THREE.BufferGeometry[],
  tempMaterials: THREE.Material[],
  addGodotCollisionSuffixes = false,
  nameRegistry?: GlbNameRegistry,
): void {
  for (const layer of scatters) {
    if (layer.instances.length === 0) continue;
    const { parts } = buildScatterInstancedParts(
      layer.sourceType,
      layer.presetKind,
      layer.customAssetId,
      layer.colorTint || '#ffffff',
    );
    const group = new THREE.Group();
    group.name = nameRegistry ? nameRegistry.allocateGroupName(layer.name) : layer.name;
    for (const part of parts) {
      tempGeometries.push(part.geometry);
      tempMaterials.push(part.material);
    }
    const shouldCol = addGodotCollisionSuffixes && Boolean(layer.enableCollision);
    for (let i = 0; i < layer.instances.length; i += 1) {
      const inst = layer.instances[i]!;
      scratchEuler.set(
        THREE.MathUtils.degToRad(inst.tiltX),
        THREE.MathUtils.degToRad(inst.rotationY),
        THREE.MathUtils.degToRad(inst.tiltZ),
        'YXZ',
      );
      for (let pIdx = 0; pIdx < parts.length; pIdx += 1) {
        const part = parts[pIdx]!;
        const mesh = new THREE.Mesh(part.geometry, part.material);
        const leafBase = parts.length > 1 ? `${layer.name}_${i}_p${pIdx}` : `${layer.name}_${i}`;
        mesh.name = nameRegistry ? nameRegistry.allocateLeafMeshName(leafBase, shouldCol) : leafBase;
        mesh.position.set(inst.position.x, inst.position.y, inst.position.z);
        mesh.quaternion.setFromEuler(scratchEuler);
        const s = Math.max(0.05, inst.scale);
        mesh.scale.set(s, s, s);
        group.add(mesh);
      }
    }
    scene.add(group);
  }
}

export function appendScattersToMinimapScene(
  scene: THREE.Scene,
  scatters: readonly SceneScatter3d[],
  settings: MinimapSettings,
  clipPlanes: THREE.Plane[],
  tempGeos: THREE.BufferGeometry[],
  tempMats: THREE.Material[],
): void {
  const isMask = settings.renderStyle === 'mask';
  const isShaded = settings.renderStyle === 'shaded';

  for (const layer of scatters) {
    const count = layer.instances.length;
    if (count === 0) continue;
    const isSoft = layer.sourceType === 'preset' && layer.presetKind === 'grass';
    const tagKey = isSoft ? 'floor' : 'cover';
    const tagCfg = settings.tags[tagKey];
    if (!tagCfg.visible) continue;

    const { parts } = buildScatterInstancedParts(
      layer.sourceType,
      layer.presetKind,
      layer.customAssetId,
      layer.colorTint || '#ffffff',
    );
    const keepMats: THREE.Material[] = [];
    for (const part of parts) {
      tempGeos.push(part.geometry);
      let mat: THREE.Material;
      if (isShaded) {
        mat = part.material;
        mat.clippingPlanes = clipPlanes;
        keepMats.push(mat);
      } else {
        part.material.dispose();
        const fill = isMask ? (isSoft ? '#ffffff' : '#000000') : (layer.presetKind === 'rock' ? '#6b7280' : '#2d6a43');
        mat = new THREE.MeshBasicMaterial({ color: fill, clippingPlanes: clipPlanes });
        keepMats.push(mat);
      }
      tempMats.push(mat);
      const im = new THREE.InstancedMesh(part.geometry, mat, count);
      for (let i = 0; i < count; i += 1) {
        const inst = layer.instances[i]!;
        dummyObj.position.set(inst.position.x, inst.position.y, inst.position.z);
        scratchEuler.set(
          THREE.MathUtils.degToRad(inst.tiltX),
          THREE.MathUtils.degToRad(inst.rotationY),
          THREE.MathUtils.degToRad(inst.tiltZ),
          'YXZ',
        );
        dummyObj.quaternion.setFromEuler(scratchEuler);
        const s = Math.max(0.05, inst.scale);
        dummyObj.scale.set(s, s, s);
        dummyObj.updateMatrix();
        im.setMatrixAt(i, dummyObj.matrix);
      }
      im.instanceMatrix.needsUpdate = true;
      im.frustumCulled = false;
      im.renderOrder = isSoft ? 2 : 5;
      scene.add(im);
    }
    void keepMats;
  }
}

export function buildMinimapSvgScatters(
  scatters: readonly SceneScatter3d[],
  settings: MinimapSettings,
  proj: MinimapProjection,
): string[] {
  if (scatters.length === 0) return [];
  const isMask = settings.renderStyle === 'mask';
  const lines: string[] = ['<g id="scene-scatters">'];
  for (const layer of scatters) {
    if (layer.instances.length === 0) continue;
    const isGrass = layer.sourceType === 'preset' && layer.presetKind === 'grass';
    if (isGrass && isMask) continue;
    const fill = isMask ? '#000000' : layer.presetKind === 'rock' ? '#6b7280' : '#2d6a43';
    const baseR = layer.presetKind === 'grass' ? 0.35 : layer.presetKind === 'bush' ? 0.55 : layer.presetKind === 'rock' ? 0.65 : 0.95;
    for (const inst of layer.instances) {
      const pt = projectWorldXZ(inst.position.x, inst.position.z, proj);
      const rPx = Math.max(1.5, baseR * inst.scale * proj.pixelsPerMeter);
      lines.push(`<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="${rPx.toFixed(1)}" fill="${fill}" fill-opacity="${isGrass ? '0.45' : '0.88'}"/>`);
    }
  }
  lines.push('</g>');
  return lines;
}

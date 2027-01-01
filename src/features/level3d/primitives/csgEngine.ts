import * as THREE from 'three';
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg';
import { applyMeshMorph } from '../primitives/meshMorphEngine';
import {
  applyWorldSpaceUVs,
  clampScale3d,
  createPrimitiveGeometry,
  hasActiveMorph,
} from './primitiveGeometry';
import { disposeGeometryBvh } from '../scene/bvhSetup';
import type { PrimitiveKind, SceneObject3d } from '../types';

const tmpCorner = new THREE.Vector3();
const tmpEuler = new THREE.Euler(0, 0, 0, 'XYZ');
const tmpPos = new THREE.Vector3();
const tmpQuat = new THREE.Quaternion();
const tmpScale = new THREE.Vector3();
const tmpTargetMat = new THREE.Matrix4();
const tmpTargetInv = new THREE.Matrix4();
const tmpCutMat = new THREE.Matrix4();
const tmpRelMat = new THREE.Matrix4();
const tmpRelPos = new THREE.Vector3();
const tmpRelQuat = new THREE.Quaternion();
const tmpRelScale = new THREE.Vector3();

export function isCsgCutout(obj: SceneObject3d): boolean {
  return obj.csgOperation === 'subtract';
}

export function isCsgEligibleTarget(obj: SceneObject3d): boolean {
  if (isCsgCutout(obj)) return false;
  return (
    obj.kind === 'cube' ||
    obj.kind === 'cylinder' ||
    obj.kind === 'prism' ||
    obj.kind === 'floor'
  );
}

export function createSafeEmptyGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(0), 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(0), 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(0), 2));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

export function buildObjectMatrix(obj: SceneObject3d, out: THREE.Matrix4): THREE.Matrix4 {
  tmpPos.set(obj.position.x, obj.position.y, obj.position.z);
  tmpEuler.set(
    THREE.MathUtils.degToRad(obj.rotation.x),
    THREE.MathUtils.degToRad(obj.rotation.y),
    THREE.MathUtils.degToRad(obj.rotation.z),
    'XYZ',
  );
  tmpQuat.setFromEuler(tmpEuler);
  tmpScale.set(clampScale3d(obj.scale.x), clampScale3d(obj.scale.y), clampScale3d(obj.scale.z));
  return out.compose(tmpPos, tmpQuat, tmpScale);
}

export function computeObjectWorldBox3(obj: SceneObject3d): THREE.Box3 {
  const box = new THREE.Box3();
  const mat = buildObjectMatrix(obj, new THREE.Matrix4());
  const hy = obj.kind === 'floor' ? 0.025 : 0.5;
  for (const cx of [-0.5, 0.5]) {
    for (const cy of [-hy, hy]) {
      for (const cz of [-0.5, 0.5]) {
        tmpCorner.set(cx, cy, cz).applyMatrix4(mat);
        box.expandByPoint(tmpCorner);
      }
    }
  }
  return box;
}

export function findIntersectingCutouts(
  target: SceneObject3d,
  visibleCutouts: readonly SceneObject3d[],
): SceneObject3d[] {
  if (!isCsgEligibleTarget(target) || visibleCutouts.length === 0) return [];
  const targetBox = computeObjectWorldBox3(target).expandByScalar(0.01);
  const hits: SceneObject3d[] = [];
  for (let i = 0; i < visibleCutouts.length; i += 1) {
    const cut = visibleCutouts[i]!;
    if (cut.id === target.id || cut.hidden) continue;
    const cutBox = computeObjectWorldBox3(cut);
    if (targetBox.intersectsBox(cutBox)) hits.push(cut);
  }
  return hits;
}

export function serializeObjCsgKey(obj: SceneObject3d): string {
  const m = obj.morph;
  return [
    obj.id,
    obj.kind,
    obj.position.x, obj.position.y, obj.position.z,
    obj.rotation.x, obj.rotation.y, obj.rotation.z,
    obj.scale.x, obj.scale.y, obj.scale.z,
    obj.uvTileScale,
    m ? `${m.taper}:${m.bend}:${m.bendAxis}:${m.twist}:${m.shearX}:${m.shearZ}:${m.bulge}` : '0',
  ].join('|');
}

export function buildCsgSignature(
  target: SceneObject3d,
  cutouts: readonly SceneObject3d[],
): string {
  return `${serializeObjCsgKey(target)}::${cutouts.map(serializeObjCsgKey).sort().join(';')}`;
}

export function normalizeCsgGeometry(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = source.index ? source.toNonIndexed() : source.clone();
  const posAttr = geo.getAttribute('position');
  const vertCount = posAttr ? posAttr.count : 0;

  if (!geo.getAttribute('normal') && vertCount > 0) {
    geo.computeVertexNormals();
  }
  if (!geo.getAttribute('uv')) {
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(vertCount * 2), 2));
  }

  for (const attrName of Object.keys(geo.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
      geo.deleteAttribute(attrName);
    }
  }
  return geo;
}

export function buildPreparedPrimitiveGeo(
  obj: SceneObject3d,
  uvTileScale: number,
  isFloorTarget: boolean,
): THREE.BufferGeometry {
  const kind: PrimitiveKind = obj.kind === 'custom' || obj.kind === 'terrain' ? 'cube' : obj.kind;
  const raw = isFloorTarget
    ? new THREE.BoxGeometry(1, 0.04, 1)
    : createPrimitiveGeometry(kind, obj.morph);
  if (!isFloorTarget && hasActiveMorph(obj.morph)) {
    applyMeshMorph(raw, obj.morph);
  }
  applyWorldSpaceUVs(raw, kind, obj.scale, uvTileScale);
  const normalized = normalizeCsgGeometry(raw);
  raw.dispose();
  return normalized;
}

export function disposeBrushGeo(brush: Brush | null): void {
  if (!brush) return;
  disposeGeometryBvh(brush.geometry);
  brush.geometry.dispose();
}

export function buildCarvedPrimitiveGeometry(
  target: SceneObject3d,
  cutouts: readonly SceneObject3d[],
): THREE.BufferGeometry {
  if (!isCsgEligibleTarget(target) || cutouts.length === 0) {
    return buildPreparedPrimitiveGeo(target, target.uvTileScale, target.kind === 'floor');
  }

  const evaluator = new Evaluator();
  evaluator.useGroups = false;
  evaluator.attributes = ['position', 'normal', 'uv'];

  buildObjectMatrix(target, tmpTargetMat);
  tmpTargetInv.copy(tmpTargetMat).invert();

  const baseGeo = buildPreparedPrimitiveGeo(target, target.uvTileScale, target.kind === 'floor');
  let currentBrush: Brush | null = new Brush(baseGeo);
  currentBrush.updateMatrixWorld(true);

  try {
    for (let i = 0; i < cutouts.length; i += 1) {
      const cut = cutouts[i]!;
      const cutGeo = buildPreparedPrimitiveGeo(cut, target.uvTileScale, false);
      const cutBrush = new Brush(cutGeo);

      buildObjectMatrix(cut, tmpCutMat);
      tmpRelMat.copy(tmpTargetInv).multiply(tmpCutMat);
      tmpRelMat.decompose(tmpRelPos, tmpRelQuat, tmpRelScale);
      cutBrush.position.copy(tmpRelPos);
      cutBrush.quaternion.copy(tmpRelQuat);
      cutBrush.scale.copy(tmpRelScale);
      cutBrush.updateMatrixWorld(true);

      let nextBrush: Brush | null = null;
      try {
        nextBrush = evaluator.evaluate(currentBrush, cutBrush, SUBTRACTION);
      } catch {
        // Skip invalid CSG operation without crashing viewport
        disposeBrushGeo(cutBrush);
        continue;
      }

      disposeBrushGeo(cutBrush);
      disposeBrushGeo(currentBrush);
      currentBrush = nextBrush;

      const posAttr = currentBrush.geometry.getAttribute('position');
      if (!posAttr || posAttr.count < 3) {
        disposeBrushGeo(currentBrush);
        return createSafeEmptyGeometry();
      }
    }

    const finalGeo = currentBrush.geometry;
    finalGeo.computeBoundingBox();
    finalGeo.computeBoundingSphere();
    return finalGeo;
  } catch {
    disposeBrushGeo(currentBrush);
    return createSafeEmptyGeometry();
  }
}

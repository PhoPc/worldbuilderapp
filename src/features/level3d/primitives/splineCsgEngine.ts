import * as THREE from 'three';
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg';
import { disposeGeometryBvh } from '../scene/bvhSetup';
import { buildSplineGeometry } from '../splines/splineMeshEngine';
import type { SceneObject3d, SceneSpline3d } from '../types';
import {
  buildObjectMatrix,
  buildPreparedPrimitiveGeo,
  computeObjectWorldBox3,
  createSafeEmptyGeometry,
  disposeBrushGeo,
  normalizeCsgGeometry,
  serializeObjCsgKey,
} from './csgEngine';

const tmpBox = new THREE.Box3();
const tmpCutMat = new THREE.Matrix4();
const tmpCutPos = new THREE.Vector3();
const tmpCutQuat = new THREE.Quaternion();
const tmpCutScale = new THREE.Vector3();

export function findIntersectingCutoutsForSplineBox(
  box: THREE.Box3 | null,
  visibleCutouts: readonly SceneObject3d[],
): SceneObject3d[] {
  if (!box || box.isEmpty() || visibleCutouts.length === 0) return [];
  tmpBox.copy(box).expandByScalar(0.01);
  const hits: SceneObject3d[] = [];
  for (let i = 0; i < visibleCutouts.length; i += 1) {
    const cut = visibleCutouts[i]!;
    if (cut.hidden) continue;
    const cutBox = computeObjectWorldBox3(cut);
    if (tmpBox.intersectsBox(cutBox)) hits.push(cut);
  }
  return hits;
}

export function buildSplineCsgSignature(
  spline: SceneSpline3d,
  baseRevision: number,
  cutouts: readonly SceneObject3d[],
): string {
  return `${spline.id}|${spline.mode}|${baseRevision}::${cutouts.map(serializeObjCsgKey).sort().join(';')}`;
}

export function buildCarvedSplineWallGeometry(
  baseGeometry: THREE.BufferGeometry,
  spline: SceneSpline3d,
  cutouts: readonly SceneObject3d[],
): THREE.BufferGeometry {
  if (spline.mode !== 'wall' || cutouts.length === 0) {
    const copy = normalizeCsgGeometry(baseGeometry);
    copy.computeBoundingBox();
    copy.computeBoundingSphere();
    return copy;
  }

  const evaluator = new Evaluator();
  evaluator.useGroups = false;
  evaluator.attributes = ['position', 'normal', 'uv'];

  const uvTile = Math.max(0.1, spline.uvTile[0] || 2);
  let currentBrush: Brush | null = new Brush(normalizeCsgGeometry(baseGeometry));
  currentBrush.updateMatrixWorld(true);

  try {
    for (let i = 0; i < cutouts.length; i += 1) {
      const cut = cutouts[i]!;
      const cutGeo = buildPreparedPrimitiveGeo(cut, uvTile, false);
      const cutBrush = new Brush(cutGeo);

      buildObjectMatrix(cut, tmpCutMat).decompose(tmpCutPos, tmpCutQuat, tmpCutScale);
      cutBrush.position.copy(tmpCutPos);
      cutBrush.quaternion.copy(tmpCutQuat);
      cutBrush.scale.copy(tmpCutScale);
      cutBrush.updateMatrixWorld(true);

      let nextBrush: Brush | null = null;
      try {
        nextBrush = evaluator.evaluate(currentBrush, cutBrush, SUBTRACTION);
      } catch {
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

export function buildFinalSplineGeometry(
  spline: SceneSpline3d,
  terrains: readonly SceneObject3d[],
  visibleCutouts: readonly SceneObject3d[],
): THREE.BufferGeometry {
  const baseGeo = buildSplineGeometry(spline, terrains);
  if (spline.mode !== 'wall' || visibleCutouts.length === 0) {
    return baseGeo;
  }
  const hits = findIntersectingCutoutsForSplineBox(baseGeo.boundingBox, visibleCutouts);
  if (hits.length === 0) return baseGeo;

  const carved = buildCarvedSplineWallGeometry(baseGeo, spline, hits);
  disposeGeometryBvh(baseGeo);
  baseGeo.dispose();
  return carved;
}

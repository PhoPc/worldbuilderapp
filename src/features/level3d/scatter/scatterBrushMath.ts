import * as THREE from 'three';
import { isCsgCutout } from '../primitives/csgEngine';
import { getTerrainHeightAtWorld } from '../primitives/terrainMorphEngine';
import { GROUND_PLANE } from '../scene/sceneCameraUtils';
import { makeLevel3dId } from '../store/level3dSpawnHelpers';
import type { SceneObject3d } from '../types';
import type { ScatterBrushState, ScatterInstance3d } from './scatterTypes';

const tmpRaycaster = new THREE.Raycaster();
const tmpNormalMat = new THREE.Matrix3();
const tmpNormal = new THREE.Vector3(0, 1, 0);
const tmpHit = new THREE.Vector3();
const tmpOrigin = new THREE.Vector3();
const tmpDown = new THREE.Vector3(0, -1, 0);

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

export function collectScatterSurfaceTargets(
  objectMap: Map<string, THREE.Object3D>,
  objects: readonly SceneObject3d[],
): THREE.Object3D[] {
  const targets: THREE.Object3D[] = [];
  for (let i = 0; i < objects.length; i += 1) {
    const obj = objects[i]!;
    if (obj.hidden || isCsgCutout(obj)) continue;
    const node = objectMap.get(obj.id);
    if (node && node.visible) targets.push(node);
  }
  return targets;
}

export function raycastScatterSurface(
  origin: THREE.Vector3,
  direction: THREE.Vector3,
  targets: readonly THREE.Object3D[],
): { point: THREE.Vector3; normal: THREE.Vector3 } | null {
  tmpRaycaster.set(origin, direction);
  tmpRaycaster.near = 0.01;
  tmpRaycaster.far = 600;

  if (targets.length > 0) {
    const hits = tmpRaycaster.intersectObjects(targets as THREE.Object3D[], true);
    for (let i = 0; i < hits.length; i += 1) {
      const h = hits[i]!;
      const ud = h.object.userData;
      if (ud?.isScatter || ud?.noCollision || ud?.isBrushRing || ud?.isCutout || ud?.isMarker || ud?.kind === 'text3d') {
        continue;
      }
      if (!(h.object instanceof THREE.Mesh)) continue;
      if (h.face) {
        tmpNormalMat.getNormalMatrix(h.object.matrixWorld);
        tmpNormal.copy(h.face.normal).applyMatrix3(tmpNormalMat).normalize();
        if (tmpNormal.y < 0) tmpNormal.negate();
      } else {
        tmpNormal.set(0, 1, 0);
      }
      return { point: h.point.clone(), normal: tmpNormal.clone() };
    }
  }

  if (tmpRaycaster.ray.intersectPlane(GROUND_PLANE, tmpHit)) {
    return { point: tmpHit.clone(), normal: new THREE.Vector3(0, 1, 0) };
  }
  return null;
}

export function generateScatterStrokeAdditions(
  center: THREE.Vector3,
  brush: ScatterBrushState,
  existing: readonly ScatterInstance3d[],
  targets: readonly THREE.Object3D[],
  maxCap: number,
): ScatterInstance3d[] {
  const remaining = maxCap - existing.length;
  if (remaining <= 0) return [];

  const added: ScatterInstance3d[] = [];
  const minSp = Math.max(0.15, brush.minSpacing);
  const minSpSq = minSp * minSp;
  const loScale = Math.max(0.1, Math.min(brush.minScale, brush.maxScale));
  const hiScale = Math.max(loScale, Math.max(brush.minScale, brush.maxScale));
  const maxSlopeCos = Math.cos(THREE.MathUtils.degToRad(Math.max(1, Math.min(89, brush.maxSlopeDeg))));
  const attempts = Math.min(remaining, Math.max(1, Math.round(brush.density)));

  for (let i = 0; i < attempts * 2 && added.length < attempts; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const dist = Math.sqrt(Math.random()) * brush.radius;
    const wx = center.x + Math.cos(angle) * dist;
    const wz = center.z + Math.sin(angle) * dist;

    tmpOrigin.set(wx, center.y + 45, wz);
    const hit = raycastScatterSurface(tmpOrigin, tmpDown, targets);
    if (!hit) continue;
    if (hit.normal.y < maxSlopeCos) continue;

    let tooClose = false;
    for (let j = 0; j < existing.length; j += 1) {
      const p = existing[j]!.position;
      const dx = p.x - hit.point.x;
      const dz = p.z - hit.point.z;
      if (dx * dx + dz * dz < minSpSq) { tooClose = true; break; }
    }
    if (tooClose) continue;
    for (let j = 0; j < added.length; j += 1) {
      const p = added[j]!.position;
      const dx = p.x - hit.point.x;
      const dz = p.z - hit.point.z;
      if (dx * dx + dz * dz < minSpSq) { tooClose = true; break; }
    }
    if (tooClose) continue;

    const tiltX = brush.alignNormal ? round3(THREE.MathUtils.radToDeg(Math.atan2(hit.normal.z, hit.normal.y))) : 0;
    const tiltZ = brush.alignNormal ? round3(THREE.MathUtils.radToDeg(-Math.atan2(hit.normal.x, hit.normal.y))) : 0;
    added.push({
      id: makeLevel3dId('inst'),
      position: { x: round3(hit.point.x), y: round3(hit.point.y), z: round3(hit.point.z) },
      rotationY: brush.randomRotationY ? Math.round(Math.random() * 360) : 0,
      scale: round3(loScale + Math.random() * (hiScale - loScale)),
      tiltX,
      tiltZ,
    });
  }
  return added;
}

export function eraseScatterInstancesInRadius(
  instances: readonly ScatterInstance3d[],
  center: THREE.Vector3,
  radius: number,
): ScatterInstance3d[] {
  const rSq = radius * radius;
  return instances.filter((inst) => {
    const dx = inst.position.x - center.x;
    const dz = inst.position.z - center.z;
    return dx * dx + dz * dz > rSq;
  });
}

export function snapScatterInstancesToGround(
  instances: readonly ScatterInstance3d[],
  objects: readonly SceneObject3d[],
  objectMap: Map<string, THREE.Object3D>,
): ScatterInstance3d[] {
  const terrains = objects.filter((o) => o.kind === 'terrain' && !o.hidden);
  const targets = collectScatterSurfaceTargets(objectMap, objects);
  return instances.map((inst) => {
    let bestY: number | null = null;
    for (let i = 0; i < terrains.length; i += 1) {
      const th = getTerrainHeightAtWorld(terrains[i]!, inst.position.x, inst.position.z);
      if (th !== null && (bestY === null || th > bestY)) bestY = th;
    }
    if (bestY === null) {
      tmpOrigin.set(inst.position.x, 80, inst.position.z);
      const hit = raycastScatterSurface(tmpOrigin, tmpDown, targets);
      bestY = hit ? hit.point.y : 0;
    }
    return {
      ...inst,
      position: { x: inst.position.x, y: round3(bestY), z: inst.position.z },
    };
  });
}

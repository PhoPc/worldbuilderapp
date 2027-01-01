import * as THREE from 'three';
import { computeMarkerCenter } from '../markers/markerStoreHelpers';
import { clampScale3d } from '../primitives/primitiveGeometry';
import { computeSplineCenter } from '../splines/splineMeshEngine';
import type { BatchItemPatch } from '../store/level3dHistory';
import type { SceneItemKind, SceneLight3d, SceneMarker3d, SceneObject3d, SceneSpline3d, SceneText3d, Vec3 } from '../types';

export interface MultiDragItemSnapshot {
  id: string;
  kind: SceneItemKind;
  markerKind?: SceneMarker3d['kind'];
  before: { position: Vec3; rotation: Vec3; scale?: Vec3; points?: Vec3[]; rotationY?: number };
  initialPos: THREE.Vector3;
  initialQuat: THREE.Quaternion;
  initialScale: THREE.Vector3;
  initialPoints?: THREE.Vector3[];
}

const tmpBox = new THREE.Box3();
const tmpItemBox = new THREE.Box3();
const tmpCenter = new THREE.Vector3();
const tmpOffset = new THREE.Vector3();
const tmpNextPos = new THREE.Vector3();
const tmpNextQuat = new THREE.Quaternion();
const tmpEuler = new THREE.Euler(0, 0, 0, 'XYZ');

function round3(value: number): number { return Math.round(value * 1000) / 1000; }

function degEulerToQuat(rot: Vec3): THREE.Quaternion {
  return new THREE.Quaternion().setFromEuler(
    new THREE.Euler(THREE.MathUtils.degToRad(rot.x), THREE.MathUtils.degToRad(rot.y), THREE.MathUtils.degToRad(rot.z), 'XYZ'),
  );
}

function quatToDegVec3(quat: THREE.Quaternion): Vec3 {
  tmpEuler.setFromQuaternion(quat, 'XYZ');
  return { x: round3(THREE.MathUtils.radToDeg(tmpEuler.x)), y: round3(THREE.MathUtils.radToDeg(tmpEuler.y)), z: round3(THREE.MathUtils.radToDeg(tmpEuler.z)) };
}

export function computeCommonPivotCenter(
  ids: readonly string[],
  objectMap: Map<string, THREE.Object3D>,
  objects: readonly SceneObject3d[],
  lights: readonly SceneLight3d[],
  texts: readonly SceneText3d[],
  splines: readonly SceneSpline3d[] = [],
  markers: readonly SceneMarker3d[] = [],
): THREE.Vector3 {
  tmpBox.makeEmpty();
  const objById = new Map(objects.map((o) => [o.id, o]));
  const lightById = new Map(lights.map((l) => [l.id, l]));
  const textById = new Map(texts.map((t) => [t.id, t]));
  const splineById = new Map(splines.map((s) => [s.id, s]));
  const markerById = new Map(markers.map((m) => [m.id, m]));

  for (const id of ids) {
    const node = objectMap.get(id);
    if (objById.has(id) || textById.has(id)) {
      if (node) {
        node.updateMatrixWorld(true);
        tmpItemBox.setFromObject(node);
        if (!tmpItemBox.isEmpty()) { tmpBox.union(tmpItemBox); continue; }
      }
      const fallback = objById.get(id)?.position ?? textById.get(id)?.position;
      if (fallback) tmpBox.expandByPoint(new THREE.Vector3(fallback.x, fallback.y, fallback.z));
    } else if (lightById.has(id)) {
      const lp = lightById.get(id)!.position;
      tmpBox.expandByPoint(new THREE.Vector3(lp.x, lp.y, lp.z));
    } else if (splineById.has(id)) {
      const sp = splineById.get(id)!;
      for (const p of sp.points) tmpBox.expandByPoint(new THREE.Vector3(p.x, p.y, p.z));
    } else if (markerById.has(id)) {
      const mk = markerById.get(id)!;
      if (mk.kind === 'spawn' || mk.kind === 'trigger') {
        tmpBox.expandByPoint(new THREE.Vector3(mk.position.x, mk.position.y, mk.position.z));
      } else {
        for (const p of mk.points) tmpBox.expandByPoint(new THREE.Vector3(p.x, p.y, p.z));
      }
    }
  }

  if (tmpBox.isEmpty()) return new THREE.Vector3(0, 0, 0);
  tmpBox.getCenter(tmpCenter);
  return tmpCenter.clone();
}

export function captureMultiDragSnapshots(
  ids: readonly string[],
  objects: readonly SceneObject3d[],
  lights: readonly SceneLight3d[],
  texts: readonly SceneText3d[],
  splines: readonly SceneSpline3d[] = [],
  markers: readonly SceneMarker3d[] = [],
): MultiDragItemSnapshot[] {
  const snapshots: MultiDragItemSnapshot[] = [];
  const idSet = new Set(ids);

  for (const obj of objects) {
    if (!idSet.has(obj.id)) continue;
    snapshots.push({
      id: obj.id, kind: 'object',
      before: { position: { ...obj.position }, rotation: { ...obj.rotation }, scale: { ...obj.scale } },
      initialPos: new THREE.Vector3(obj.position.x, obj.position.y, obj.position.z),
      initialQuat: degEulerToQuat(obj.rotation),
      initialScale: new THREE.Vector3(obj.scale.x, obj.scale.y, obj.scale.z),
    });
  }
  for (const light of lights) {
    if (!idSet.has(light.id)) continue;
    snapshots.push({
      id: light.id, kind: 'light',
      before: { position: { ...light.position }, rotation: { ...light.rotation } },
      initialPos: new THREE.Vector3(light.position.x, light.position.y, light.position.z),
      initialQuat: degEulerToQuat(light.rotation),
      initialScale: new THREE.Vector3(1, 1, 1),
    });
  }
  for (const text of texts) {
    if (!idSet.has(text.id)) continue;
    snapshots.push({
      id: text.id, kind: 'text',
      before: { position: { ...text.position }, rotation: { ...text.rotation }, scale: { ...text.scale } },
      initialPos: new THREE.Vector3(text.position.x, text.position.y, text.position.z),
      initialQuat: degEulerToQuat(text.rotation),
      initialScale: new THREE.Vector3(text.scale.x, text.scale.y, text.scale.z),
    });
  }
  for (const spline of splines) {
    if (!idSet.has(spline.id)) continue;
    const c = computeSplineCenter(spline);
    snapshots.push({
      id: spline.id, kind: 'spline',
      before: { position: c, rotation: { x: 0, y: 0, z: 0 }, points: spline.points.map((p) => ({ ...p })) },
      initialPos: new THREE.Vector3(c.x, c.y, c.z),
      initialQuat: new THREE.Quaternion(),
      initialScale: new THREE.Vector3(1, 1, 1),
      initialPoints: spline.points.map((p) => new THREE.Vector3(p.x, p.y, p.z)),
    });
  }
  for (const m of markers) {
    if (!idSet.has(m.id)) continue;
    if (m.kind === 'spawn') {
      snapshots.push({
        id: m.id, kind: 'marker', markerKind: 'spawn',
        before: { position: { ...m.position }, rotation: { x: 0, y: m.rotationY, z: 0 }, rotationY: m.rotationY },
        initialPos: new THREE.Vector3(m.position.x, m.position.y, m.position.z),
        initialQuat: degEulerToQuat({ x: 0, y: m.rotationY, z: 0 }),
        initialScale: new THREE.Vector3(1, 1, 1),
      });
    } else if (m.kind === 'trigger') {
      snapshots.push({
        id: m.id, kind: 'marker', markerKind: 'trigger',
        before: { position: { ...m.position }, rotation: { ...m.rotation }, scale: { ...m.scale } },
        initialPos: new THREE.Vector3(m.position.x, m.position.y, m.position.z),
        initialQuat: degEulerToQuat(m.rotation),
        initialScale: new THREE.Vector3(m.scale.x, m.scale.y, m.scale.z),
      });
    } else {
      const c = computeMarkerCenter(m);
      snapshots.push({
        id: m.id, kind: 'marker', markerKind: m.kind,
        before: { position: c, rotation: { x: 0, y: 0, z: 0 }, points: m.points.map((p) => ({ ...p })) },
        initialPos: new THREE.Vector3(c.x, c.y, c.z),
        initialQuat: new THREE.Quaternion(),
        initialScale: new THREE.Vector3(1, 1, 1),
        initialPoints: m.points.map((p) => new THREE.Vector3(p.x, p.y, p.z)),
      });
    }
  }
  return snapshots;
}

export function applyMultiPivotDelta(
  mode: 'translate' | 'rotate' | 'scale',
  pivotStartPos: THREE.Vector3,
  pivot: THREE.Object3D,
  snapshots: readonly MultiDragItemSnapshot[],
  objectMap: Map<string, THREE.Object3D>,
): BatchItemPatch[] {
  const patches: BatchItemPatch[] = [];
  const deltaPos = tmpOffset.copy(pivot.position).sub(pivotStartPos);
  const clampedScaleX = Math.max(0.05, pivot.scale.x);
  const clampedScaleY = Math.max(0.05, pivot.scale.y);
  const clampedScaleZ = Math.max(0.05, pivot.scale.z);

  if (mode === 'scale' && (pivot.scale.x !== clampedScaleX || pivot.scale.y !== clampedScaleY || pivot.scale.z !== clampedScaleZ)) {
    pivot.scale.set(clampedScaleX, clampedScaleY, clampedScaleZ);
  }

  for (const snap of snapshots) {
    if ((snap.kind === 'spline' || snap.kind === 'marker') && snap.initialPoints) {
      const nextPoints: Vec3[] = snap.initialPoints.map((pt) => {
        if (mode === 'translate') {
          tmpNextPos.copy(pt).add(deltaPos);
        } else if (mode === 'rotate') {
          tmpNextPos.copy(pt).sub(pivotStartPos).applyQuaternion(pivot.quaternion).add(pivotStartPos);
        } else {
          tmpNextPos.set(
            pivotStartPos.x + (pt.x - pivotStartPos.x) * clampedScaleX,
            pivotStartPos.y + (pt.y - pivotStartPos.y) * clampedScaleY,
            pivotStartPos.z + (pt.z - pivotStartPos.z) * clampedScaleZ,
          );
        }
        return { x: round3(tmpNextPos.x), y: round3(tmpNextPos.y), z: round3(tmpNextPos.z) };
      });
      if (snap.kind === 'spline') patches.push({ kind: 'spline', id: snap.id, before: { points: snap.before.points }, after: { points: nextPoints } });
      else patches.push({ kind: 'marker', id: snap.id, before: { points: snap.before.points }, after: { points: nextPoints } });
      continue;
    }

    const node = objectMap.get(snap.id);
    if (mode === 'translate') {
      tmpNextPos.copy(snap.initialPos).add(deltaPos);
      const position: Vec3 = { x: round3(tmpNextPos.x), y: round3(tmpNextPos.y), z: round3(tmpNextPos.z) };
      if (node) { node.position.copy(tmpNextPos); node.updateMatrixWorld(true); }
      if (snap.kind === 'object') patches.push({ kind: 'object', id: snap.id, before: { position: snap.before.position }, after: { position } });
      else if (snap.kind === 'light') patches.push({ kind: 'light', id: snap.id, before: { position: snap.before.position }, after: { position } });
      else if (snap.kind === 'marker') patches.push({ kind: 'marker', id: snap.id, before: { position: snap.before.position }, after: { position } });
      else patches.push({ kind: 'text', id: snap.id, before: { position: snap.before.position }, after: { position } });
      continue;
    }

    if (mode === 'rotate') {
      tmpNextPos.copy(snap.initialPos).sub(pivotStartPos).applyQuaternion(pivot.quaternion).add(pivotStartPos);
      tmpNextQuat.copy(pivot.quaternion).multiply(snap.initialQuat);
      const position: Vec3 = { x: round3(tmpNextPos.x), y: round3(tmpNextPos.y), z: round3(tmpNextPos.z) };
      const rotation = quatToDegVec3(tmpNextQuat);
      if (node) { node.position.copy(tmpNextPos); node.quaternion.copy(tmpNextQuat); node.updateMatrixWorld(true); }
      if (snap.kind === 'object') patches.push({ kind: 'object', id: snap.id, before: { position: snap.before.position, rotation: snap.before.rotation }, after: { position, rotation } });
      else if (snap.kind === 'light') patches.push({ kind: 'light', id: snap.id, before: { position: snap.before.position, rotation: snap.before.rotation }, after: { position, rotation } });
      else if (snap.kind === 'marker' && snap.markerKind === 'spawn') patches.push({ kind: 'marker', id: snap.id, before: { position: snap.before.position, rotationY: snap.before.rotationY }, after: { position, rotationY: rotation.y } });
      else if (snap.kind === 'marker') patches.push({ kind: 'marker', id: snap.id, before: { position: snap.before.position, rotation: snap.before.rotation }, after: { position, rotation } });
      else patches.push({ kind: 'text', id: snap.id, before: { position: snap.before.position, rotation: snap.before.rotation }, after: { position, rotation } });
      continue;
    }

    tmpNextPos.set(
      pivotStartPos.x + (snap.initialPos.x - pivotStartPos.x) * clampedScaleX,
      pivotStartPos.y + (snap.initialPos.y - pivotStartPos.y) * clampedScaleY,
      pivotStartPos.z + (snap.initialPos.z - pivotStartPos.z) * clampedScaleZ,
    );
    const position: Vec3 = { x: round3(tmpNextPos.x), y: round3(tmpNextPos.y), z: round3(tmpNextPos.z) };
    if (node) node.position.copy(tmpNextPos);
    if (snap.kind === 'light' || (snap.kind === 'marker' && snap.markerKind === 'spawn')) {
      if (node) node.updateMatrixWorld(true);
      if (snap.kind === 'light') patches.push({ kind: 'light', id: snap.id, before: { position: snap.before.position }, after: { position } });
      else patches.push({ kind: 'marker', id: snap.id, before: { position: snap.before.position }, after: { position } });
      continue;
    }
    const scale: Vec3 = {
      x: clampScale3d(snap.initialScale.x * clampedScaleX),
      y: clampScale3d(snap.initialScale.y * clampedScaleY),
      z: clampScale3d(snap.initialScale.z * clampedScaleZ),
    };
    if (node) { node.scale.set(scale.x, scale.y, scale.z); node.updateMatrixWorld(true); }
    if (snap.kind === 'object') patches.push({ kind: 'object', id: snap.id, before: { position: snap.before.position, scale: snap.before.scale }, after: { position, scale } });
    else if (snap.kind === 'marker') patches.push({ kind: 'marker', id: snap.id, before: { position: snap.before.position, scale: snap.before.scale }, after: { position, scale } });
    else patches.push({ kind: 'text', id: snap.id, before: { position: snap.before.position, scale: snap.before.scale }, after: { position, scale } });
  }
  return patches;
}

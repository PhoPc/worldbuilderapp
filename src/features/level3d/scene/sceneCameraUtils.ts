import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { isCsgCutout } from '../primitives/csgEngine';
import type { SceneObject3d } from '../types';

export const GROUND_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
export const MIN_ORBIT_TARGET_DIST = 4.0;
export const DOLLY_THROUGH_DIST = 2.5;
export const MIN_PAN_DIST_FLOOR = 5.0;

export function collectSolidSceneObjects(
  objectMap: Map<string, THREE.Object3D>,
  objects: readonly SceneObject3d[],
): THREE.Object3D[] {
  const solids: THREE.Object3D[] = [];
  for (const obj of objects) {
    if (obj.hidden || isCsgCutout(obj)) continue;
    const node = objectMap.get(obj.id);
    if (node && node.visible) solids.push(node);
  }
  return solids;
}

export function computeForwardTarget(
  camera: THREE.Camera,
  objectMap: Map<string, THREE.Object3D>,
  objects: readonly SceneObject3d[],
): THREE.Vector3 {
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  if (dir.lengthSq() < 1e-6) dir.set(0, -0.5, -1).normalize();
  dir.normalize();

  const rc = new THREE.Raycaster(camera.position.clone(), dir, 0.25, 400);
  const solids = collectSolidSceneObjects(objectMap, objects);
  if (solids.length > 0) {
    const hits = rc.intersectObjects(solids, true);
    const meshHit = hits.find(
      (h) => h.object instanceof THREE.Mesh && h.object.userData?.kind !== 'text3d',
    );
    if (meshHit) {
      if (meshHit.distance >= MIN_ORBIT_TARGET_DIST) {
        return meshHit.point.clone();
      }
      return camera.position.clone().addScaledVector(dir, MIN_ORBIT_TARGET_DIST);
    }
  }

  const groundHit = new THREE.Vector3();
  if (rc.ray.intersectPlane(GROUND_PLANE, groundHit)) {
    const dist = camera.position.distanceTo(groundHit);
    if (dist > 0.1 && dist <= 160) {
      if (dist >= MIN_ORBIT_TARGET_DIST) return groundHit;
      return camera.position.clone().addScaledVector(dir, MIN_ORBIT_TARGET_DIST);
    }
  }

  return camera.position.clone().addScaledVector(dir, 12);
}

export function ensureMinTargetDistance(
  camera: THREE.Camera,
  target: THREE.Vector3,
  minDist = MIN_ORBIT_TARGET_DIST,
): THREE.Vector3 {
  const dist = camera.position.distanceTo(target);
  if (dist >= minDist) return target;
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  if (dir.lengthSq() < 1e-6) dir.set(0, -0.5, -1).normalize();
  return camera.position.clone().addScaledVector(dir.normalize(), minDist);
}

export function attachPerspectiveDollyWheel(
  domElement: HTMLElement,
  camera: THREE.Camera,
  orbitRef: React.MutableRefObject<OrbitControlsImpl | null>,
  savedTargetRef: React.MutableRefObject<THREE.Vector3>,
  enabled: boolean,
): () => void {
  if (!enabled) return () => undefined;
  const forward = new THREE.Vector3();

  const onWheel = (event: WheelEvent) => {
    if (event.deltaY >= 0) return;
    const orbit = orbitRef.current;
    if (!orbit) return;
    const dist = camera.position.distanceTo(orbit.target);
    if (dist > DOLLY_THROUGH_DIST) return;

    event.preventDefault();
    event.stopPropagation();

    camera.getWorldDirection(forward).normalize();
    const step = Math.min(2.0, Math.max(0.25, Math.abs(event.deltaY) * 0.008));
    camera.position.addScaledVector(forward, step);
    orbit.target.copy(camera.position).addScaledVector(forward, DOLLY_THROUGH_DIST);
    savedTargetRef.current.copy(orbit.target);
    orbit.update();
  };

  domElement.addEventListener('wheel', onWheel, { passive: false, capture: true });
  return () => {
    domElement.removeEventListener('wheel', onWheel, { capture: true });
  };
}

export function updatePerspectivePanSpeedFloor(
  camera: THREE.Camera,
  orbit: OrbitControlsImpl,
): void {
  const dist = camera.position.distanceTo(orbit.target);
  orbit.panSpeed =
    dist < MIN_PAN_DIST_FLOOR ? Math.min(5.0, MIN_PAN_DIST_FLOOR / Math.max(dist, 0.8)) : 1.0;
}

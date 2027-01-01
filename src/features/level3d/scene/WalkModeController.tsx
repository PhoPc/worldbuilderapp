import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { filterVisibleObjects, filterVisibleScatters, filterVisibleSplines } from '../store/level3dGroupHelpers';
import { useLevel3dStore } from '../store/useLevel3dStore';
import { computeIsoCameraPose, computeTpsCameraPose, lerpAngleRad } from '../walk/walkCameraMath';
import { WalkCameraRig } from '../walk/WalkCameraRig';
import { WalkPlayerAvatar } from '../walk/WalkPlayerAvatar';
import { ISO_DEFAULT_WIDTH, ISO_MAX_WIDTH, ISO_MIN_WIDTH, TPS_DEFAULT_DIST, TPS_MAX_DIST, TPS_MIN_DIST } from '../walk/walkTypes';
import { disposeWalkCollisionCache } from './walkCollisionCache';
import {
  canStandUpAt,
  collectWalkCollisionCache,
  PLAYER_CROUCH_EYE_HEIGHT,
  PLAYER_EYE_HEIGHT,
  stepWalkPhysics,
  type WalkCollisionCache,
  type WalkPhysicsState,
} from './walkPhysics';

interface WalkModeControllerProps {
  enabled: boolean;
  objectMapRef: React.MutableRefObject<Map<string, THREE.Object3D>>;
}

const LOOK_SENSITIVITY = 0.0024;
const CROUCH_SCALE_Y = 1.1 / 1.8;
const EMPTY_CACHE: WalkCollisionCache = { entries: [], terrains: [] };
const tmpCamPos = new THREE.Vector3();
const tmpLookAt = new THREE.Vector3();

export function WalkModeController({ enabled, objectMapRef }: WalkModeControllerProps) {
  const { gl, size } = useThree();
  const walkCamRef = useRef<THREE.Camera | null>(null);
  const walkSpawnPoint = useLevel3dStore((s) => s.walkSpawnPoint);
  const walkCameraMode = useLevel3dStore((s) => s.walkCameraMode);
  const walkCrouching = useLevel3dStore((s) => s.walkCrouching);
  const walkIsoPitchDeg = useLevel3dStore((s) => s.walkIsoPitchDeg);
  const objects = useLevel3dStore((s) => s.objects);
  const splines = useLevel3dStore((s) => s.splines);
  const scatters = useLevel3dStore((s) => s.scatters);
  const groups = useLevel3dStore((s) => s.groups);
  const exitWalkMode = useLevel3dStore((s) => s.exitWalkMode);
  const cycleWalkCameraMode = useLevel3dStore((s) => s.cycleWalkCameraMode);
  const setWalkCrouching = useLevel3dStore((s) => s.setWalkCrouching);
  const toggleWalkShowMarkers = useLevel3dStore((s) => s.toggleWalkShowMarkers);

  const keysRef = useRef<Set<string>>(new Set());
  const jumpQueuedRef = useRef(false);
  const dragLookRef = useRef(false);
  const intentionalUnlockRef = useRef(false);
  const eulerRef = useRef(new THREE.Euler(0, 0, 0, 'YXZ'));
  const physicsRef = useRef<WalkPhysicsState>({ x: 0, feetY: 0.02, z: 4, vy: 0, grounded: true });
  const walkCacheRef = useRef<WalkCollisionCache>(EMPTY_CACHE);
  const avatarGroupRef = useRef<THREE.Group | null>(null);
  const avatarBodyRef = useRef<THREE.Group | null>(null);
  const avatarYawRef = useRef(0);
  const eyeHeightRef = useRef(PLAYER_EYE_HEIGHT);
  const bodyScaleYRef = useRef(1);
  const tpsTargetDistRef = useRef(TPS_DEFAULT_DIST);
  const tpsCurrentDistRef = useRef(TPS_DEFAULT_DIST);
  const isoTargetYawRef = useRef(Math.PI / 4);
  const isoCurrentYawRef = useRef(Math.PI / 4);
  const isoViewWidthRef = useRef(ISO_DEFAULT_WIDTH);
  const lastShadowStateRef = useRef({ x: 0, y: 0, z: 0, yaw: 0, scY: 1 });
  const perfAccumRef = useRef({ sumMs: 0, frames: 0, maxMs: 0 });
  const modeRef = useRef(walkCameraMode);
  modeRef.current = walkCameraMode;
  const crouchRef = useRef(walkCrouching);
  crouchRef.current = walkCrouching;
  const isoPitchRef = useRef(walkIsoPitchDeg);
  isoPitchRef.current = walkIsoPitchDeg;

  useEffect(() => {
    disposeWalkCollisionCache(walkCacheRef.current);
    if (!enabled) { walkCacheRef.current = EMPTY_CACHE; return; }
    walkCacheRef.current = collectWalkCollisionCache(
      filterVisibleObjects(objects, groups), objectMapRef.current,
      filterVisibleSplines(splines, groups), filterVisibleScatters(scatters, groups),
    );
    return () => { disposeWalkCollisionCache(walkCacheRef.current); walkCacheRef.current = EMPTY_CACHE; };
  }, [enabled, groups, objectMapRef, objects, scatters, splines]);

  // Release pointer lock cleanly whenever switching into Iso (without exiting Walk)
  useEffect(() => {
    if (!enabled) return;
    if (walkCameraMode === 'iso' && document.pointerLockElement) {
      intentionalUnlockRef.current = true;
      document.exitPointerLock?.();
      window.setTimeout(() => { intentionalUnlockRef.current = false; }, 120);
    }
    if (walkCameraMode === 'fps') gl.shadowMap.needsUpdate = true;
    else gl.shadowMap.needsUpdate = true;
  }, [enabled, gl, walkCameraMode]);

  useEffect(() => {
    if (!enabled) {
      delete gl.domElement.dataset.walkStepMs;
      delete gl.domElement.dataset.walkStepMaxMs;
      return;
    }
    const spawn = walkSpawnPoint ?? { x: 0, y: 0, z: 4 };
    physicsRef.current = { x: spawn.x, feetY: Math.max(0, spawn.y) + 0.02, z: spawn.z, vy: 0, grounded: true };
    eulerRef.current.set(0, 0, 0, 'YXZ');
    avatarYawRef.current = 0;
    eyeHeightRef.current = PLAYER_EYE_HEIGHT;
    bodyScaleYRef.current = 1;
    tpsCurrentDistRef.current = tpsTargetDistRef.current;
    perfAccumRef.current = { sumMs: 0, frames: 0, maxMs: 0 };

    const raf = window.requestAnimationFrame(() => {
      disposeWalkCollisionCache(walkCacheRef.current);
      const st = useLevel3dStore.getState();
      walkCacheRef.current = collectWalkCollisionCache(
        filterVisibleObjects(st.objects, st.groups), objectMapRef.current,
        filterVisibleSplines(st.splines, st.groups), filterVisibleScatters(st.scatters, st.groups),
      );
      gl.shadowMap.needsUpdate = true;
    });

    const keys = keysRef.current;
    keys.clear();
    const dom = gl.domElement;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (document.pointerLockElement === null && !intentionalUnlockRef.current) { event.preventDefault(); exitWalkMode(); }
        return;
      }
      if (event.code === 'KeyV' && !event.repeat) { event.preventDefault(); cycleWalkCameraMode(); return; }
      if (event.code === 'KeyM' && !event.repeat) { event.preventDefault(); toggleWalkShowMarkers(); return; }
      if (event.code === 'KeyC' && !event.repeat) {
        event.preventDefault();
        if (crouchRef.current) {
          const p = physicsRef.current;
          if (canStandUpAt(p.x, p.feetY, p.z, walkCacheRef.current)) setWalkCrouching(false);
        } else setWalkCrouching(true);
        return;
      }
      if (modeRef.current === 'iso' && !event.repeat) {
        if (event.code === 'KeyQ') { event.preventDefault(); isoTargetYawRef.current -= Math.PI / 4; return; }
        if (event.code === 'KeyE') { event.preventDefault(); isoTargetYawRef.current += Math.PI / 4; return; }
      }
      if (event.code === 'Space') { event.preventDefault(); jumpQueuedRef.current = true; }
      keys.add(event.code);
    };
    const onKeyUp = (event: KeyboardEvent) => keys.delete(event.code);
    const onBlur = () => { keys.clear(); dragLookRef.current = false; };
    const onWheel = (event: WheelEvent) => {
      if (modeRef.current === 'tps') {
        event.preventDefault();
        event.stopPropagation();
        tpsTargetDistRef.current = Math.max(TPS_MIN_DIST, Math.min(TPS_MAX_DIST, tpsTargetDistRef.current + event.deltaY * 0.004));
      } else if (modeRef.current === 'iso') {
        event.preventDefault();
        event.stopPropagation();
        isoViewWidthRef.current = Math.max(ISO_MIN_WIDTH, Math.min(ISO_MAX_WIDTH, isoViewWidthRef.current + event.deltaY * 0.012));
      }
    };
    const onMouseDown = (event: MouseEvent) => {
      if (event.button !== 0 || modeRef.current === 'iso') return;
      dragLookRef.current = true;
      if (document.pointerLockElement !== dom && typeof dom.requestPointerLock === 'function') {
        try {
          const res = dom.requestPointerLock() as unknown as Promise<void> | undefined;
          if (res && typeof res.catch === 'function') res.catch(() => {});
        } catch { /* Drag look stays active */ }
      }
    };
    const onMouseUp = () => { dragLookRef.current = false; };
    const onMouseMove = (event: MouseEvent) => {
      if (modeRef.current === 'iso') return;
      if (document.pointerLockElement !== dom && !dragLookRef.current) return;
      eulerRef.current.y -= event.movementX * LOOK_SENSITIVITY;
      const minPitch = modeRef.current === 'tps' ? -0.45 : -Math.PI * 0.45;
      const maxPitch = modeRef.current === 'tps' ? 1.15 : Math.PI * 0.45;
      eulerRef.current.x = Math.max(minPitch, Math.min(maxPitch, eulerRef.current.x - event.movementY * LOOK_SENSITIVITY));
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    dom.addEventListener('wheel', onWheel, { passive: false });
    dom.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);
    return () => {
      window.cancelAnimationFrame(raf);
      keys.clear(); dragLookRef.current = false; jumpQueuedRef.current = false;
      delete dom.dataset.walkStepMs; delete dom.dataset.walkStepMaxMs;
      if (document.pointerLockElement === dom) document.exitPointerLock?.();
      gl.shadowMap.needsUpdate = true;
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      dom.removeEventListener('wheel', onWheel);
      dom.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
    };
  }, [cycleWalkCameraMode, enabled, exitWalkMode, gl, objectMapRef, setWalkCrouching, toggleWalkShowMarkers, walkSpawnPoint]);

  useFrame((_, delta) => {
    const activeCam = walkCamRef.current;
    if (!enabled || !activeCam) return;
    const dt = Math.min(0.05, Math.max(0.001, delta));
    const keys = keysRef.current;
    const mode = modeRef.current;
    const crouching = crouchRef.current;
    const forward = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const right = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const jump = jumpQueuedRef.current; jumpQueuedRef.current = false;

    const moveYaw = mode === 'iso' ? isoCurrentYawRef.current : eulerRef.current.y;
    const t0 = performance.now();
    const next = stepWalkPhysics(physicsRef.current, { forward, right, sprint, jump, crouching, yawRad: moveYaw }, walkCacheRef.current, dt);
    const elapsedMs = performance.now() - t0;
    const acc = perfAccumRef.current; acc.sumMs += elapsedMs; acc.frames += 1; if (elapsedMs > acc.maxMs) acc.maxMs = elapsedMs;
    if (acc.frames >= 10) { gl.domElement.dataset.walkStepMs = (acc.sumMs / acc.frames).toFixed(3); gl.domElement.dataset.walkStepMaxMs = acc.maxMs.toFixed(3); acc.sumMs = 0; acc.frames = 0; }
    physicsRef.current = next;

    // Smooth crouch height interpolation for FPS eye and TPS/Iso avatar body
    eyeHeightRef.current = THREE.MathUtils.lerp(eyeHeightRef.current, crouching ? PLAYER_CROUCH_EYE_HEIGHT : PLAYER_EYE_HEIGHT, Math.min(1, dt * 14));
    bodyScaleYRef.current = THREE.MathUtils.lerp(bodyScaleYRef.current, crouching ? CROUCH_SCALE_Y : 1, Math.min(1, dt * 14));

    if (mode === 'iso') {
      isoCurrentYawRef.current = lerpAngleRad(isoCurrentYawRef.current, isoTargetYawRef.current, Math.min(1, dt * 10));
      if (forward !== 0 || right !== 0) {
        const mx = -Math.sin(moveYaw) * forward + Math.cos(moveYaw) * right;
        const mz = -Math.cos(moveYaw) * forward - Math.sin(moveYaw) * right;
        avatarYawRef.current = lerpAngleRad(avatarYawRef.current, Math.atan2(-mx, -mz), Math.min(1, dt * 14));
      }
      computeIsoCameraPose(next.x, next.feetY, next.z, isoCurrentYawRef.current, isoPitchRef.current, tmpCamPos, tmpLookAt);
      activeCam.position.copy(tmpCamPos);
      activeCam.lookAt(tmpLookAt);
      if (activeCam instanceof THREE.OrthographicCamera) {
        const desiredZoom = Math.max(4, Math.min(200, Math.min(size.width, size.height) / isoViewWidthRef.current));
        if (Math.abs(activeCam.zoom - desiredZoom) > 0.05) { activeCam.zoom = desiredZoom; activeCam.updateProjectionMatrix(); }
      }
    } else if (mode === 'tps') {
      avatarYawRef.current = lerpAngleRad(avatarYawRef.current, eulerRef.current.y, Math.min(1, dt * 16));
      tpsCurrentDistRef.current = computeTpsCameraPose(
        next.x, next.feetY, next.z, eulerRef.current.y, eulerRef.current.x,
        tpsTargetDistRef.current, tpsCurrentDistRef.current, crouching, walkCacheRef.current, dt, tmpCamPos, tmpLookAt,
      );
      activeCam.position.copy(tmpCamPos);
      activeCam.lookAt(tmpLookAt);
    } else {
      activeCam.position.set(next.x, next.feetY + eyeHeightRef.current, next.z);
      activeCam.quaternion.setFromEuler(eulerRef.current);
    }

    if (avatarGroupRef.current && mode !== 'fps') {
      avatarGroupRef.current.position.set(next.x, next.feetY, next.z);
      avatarGroupRef.current.rotation.y = avatarYawRef.current;
      if (avatarBodyRef.current) avatarBodyRef.current.scale.set(1, bodyScaleYRef.current, 1);
      const ls = lastShadowStateRef.current;
      if (Math.hypot(next.x - ls.x, next.feetY - ls.y, next.z - ls.z) > 0.005 || Math.abs(bodyScaleYRef.current - ls.scY) > 0.005 || Math.abs(avatarYawRef.current - ls.yaw) > 0.01) {
        ls.x = next.x; ls.y = next.feetY; ls.z = next.z; ls.yaw = avatarYawRef.current; ls.scY = bodyScaleYRef.current;
        gl.shadowMap.needsUpdate = true;
      }
    }
  });

  return (
    <>
      <WalkCameraRig enabled={enabled} walkCameraMode={walkCameraMode} isoViewWidth={isoViewWidthRef.current} cameraRef={walkCamRef} />
      <WalkPlayerAvatar visible={enabled && walkCameraMode !== 'fps'} groupRef={avatarGroupRef} bodyRef={avatarBodyRef} />
    </>
  );
}

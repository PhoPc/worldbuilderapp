import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { filterVisibleObjects, filterVisibleScatters, filterVisibleSplines } from '../store/level3dGroupHelpers';
import { useLevel3dStore } from '../store/useLevel3dStore';
import { disposeWalkCollisionCache } from './walkCollisionCache';
import {
  collectWalkCollisionCache,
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
const EMPTY_CACHE: WalkCollisionCache = { entries: [], terrains: [] };

export function WalkModeController({ enabled, objectMapRef }: WalkModeControllerProps) {
  const { camera, gl } = useThree();
  const walkSpawnPoint = useLevel3dStore((state) => state.walkSpawnPoint);
  const objects = useLevel3dStore((state) => state.objects);
  const splines = useLevel3dStore((state) => state.splines);
  const scatters = useLevel3dStore((state) => state.scatters);
  const groups = useLevel3dStore((state) => state.groups);
  const exitWalkMode = useLevel3dStore((state) => state.exitWalkMode);

  const keysRef = useRef<Set<string>>(new Set());
  const jumpQueuedRef = useRef(false);
  const dragLookRef = useRef(false);
  const eulerRef = useRef(new THREE.Euler(0, 0, 0, 'YXZ'));
  const physicsRef = useRef<WalkPhysicsState>({ x: 0, feetY: 0.02, z: 4, vy: 0, grounded: true });
  const walkCacheRef = useRef<WalkCollisionCache>(EMPTY_CACHE);
  const perfAccumRef = useRef<{ sumMs: number; frames: number; maxMs: number }>({
    sumMs: 0,
    frames: 0,
    maxMs: 0,
  });

  useEffect(() => {
    disposeWalkCollisionCache(walkCacheRef.current);
    if (!enabled) {
      walkCacheRef.current = EMPTY_CACHE;
      return;
    }
    walkCacheRef.current = collectWalkCollisionCache(
      filterVisibleObjects(objects, groups),
      objectMapRef.current,
      filterVisibleSplines(splines, groups),
      filterVisibleScatters(scatters, groups),
    );
    return () => {
      disposeWalkCollisionCache(walkCacheRef.current);
      walkCacheRef.current = EMPTY_CACHE;
    };
  }, [enabled, groups, objectMapRef, objects, scatters, splines]);

  useEffect(() => {
    if (!enabled) {
      delete gl.domElement.dataset.walkStepMs;
      delete gl.domElement.dataset.walkStepMaxMs;
      return;
    }
    const spawn = walkSpawnPoint ?? { x: 0, y: 0, z: 4 };
    physicsRef.current = {
      x: spawn.x,
      feetY: Math.max(0, spawn.y) + 0.02,
      z: spawn.z,
      vy: 0,
      grounded: true,
    };
    eulerRef.current.set(0, 0, 0, 'YXZ');
    camera.position.set(spawn.x, physicsRef.current.feetY + PLAYER_EYE_HEIGHT, spawn.z);
    camera.quaternion.setFromEuler(eulerRef.current);
    perfAccumRef.current = { sumMs: 0, frames: 0, maxMs: 0 };

    // Refresh collision cache once after spawn frame mounts
    const raf = window.requestAnimationFrame(() => {
      disposeWalkCollisionCache(walkCacheRef.current);
      const st = useLevel3dStore.getState();
      walkCacheRef.current = collectWalkCollisionCache(
        filterVisibleObjects(st.objects, st.groups),
        objectMapRef.current,
        filterVisibleSplines(st.splines, st.groups),
        filterVisibleScatters(st.scatters, st.groups),
      );
    });

    const keys = keysRef.current;
    keys.clear();
    const dom = gl.domElement;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (document.pointerLockElement === null) {
          event.preventDefault();
          exitWalkMode();
        }
        return;
      }
      if (event.code === 'Space') {
        event.preventDefault();
        jumpQueuedRef.current = true;
      }
      keys.add(event.code);
    };
    const onKeyUp = (event: KeyboardEvent) => keys.delete(event.code);
    const onBlur = () => {
      keys.clear();
      dragLookRef.current = false;
    };

    const onMouseDown = (event: MouseEvent) => {
      if (event.button === 0) {
        dragLookRef.current = true;
        if (document.pointerLockElement !== dom && typeof dom.requestPointerLock === 'function') {
          try {
            const result = dom.requestPointerLock() as unknown as Promise<void> | undefined;
            if (result && typeof result.catch === 'function') {
              result.catch(() => {
                // Embedded webviews may reject pointer lock; drag-look fallback stays active
              });
            }
          } catch {
            // Fallback drag look remains active
          }
        }
      }
    };
    const onMouseUp = () => {
      dragLookRef.current = false;
    };
    const onMouseMove = (event: MouseEvent) => {
      if (document.pointerLockElement !== dom && !dragLookRef.current) return;
      eulerRef.current.y -= event.movementX * LOOK_SENSITIVITY;
      eulerRef.current.x = Math.max(
        -Math.PI * 0.45,
        Math.min(Math.PI * 0.45, eulerRef.current.x - event.movementY * LOOK_SENSITIVITY),
      );
      camera.quaternion.setFromEuler(eulerRef.current);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    dom.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);

    return () => {
      window.cancelAnimationFrame(raf);
      keys.clear();
      dragLookRef.current = false;
      jumpQueuedRef.current = false;
      delete dom.dataset.walkStepMs;
      delete dom.dataset.walkStepMaxMs;
      if (document.pointerLockElement === dom) {
        document.exitPointerLock?.();
      }
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      dom.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
    };
  }, [camera, enabled, exitWalkMode, gl, objectMapRef, walkSpawnPoint]);

  useFrame((_, delta) => {
    if (!enabled) return;
    const keys = keysRef.current;
    const forward = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const right = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const jump = jumpQueuedRef.current;
    jumpQueuedRef.current = false;

    const t0 = performance.now();
    const next = stepWalkPhysics(
      physicsRef.current,
      { forward, right, sprint, jump, yawRad: eulerRef.current.y },
      walkCacheRef.current,
      delta,
    );
    const elapsedMs = performance.now() - t0;

    const acc = perfAccumRef.current;
    acc.sumMs += elapsedMs;
    acc.frames += 1;
    if (elapsedMs > acc.maxMs) acc.maxMs = elapsedMs;
    if (acc.frames >= 10) {
      gl.domElement.dataset.walkStepMs = (acc.sumMs / acc.frames).toFixed(3);
      gl.domElement.dataset.walkStepMaxMs = acc.maxMs.toFixed(3);
      acc.sumMs = 0;
      acc.frames = 0;
    }

    physicsRef.current = next;
    camera.position.set(next.x, next.feetY + PLAYER_EYE_HEIGHT, next.z);
  });

  return null;
}

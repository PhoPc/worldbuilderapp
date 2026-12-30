import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useLevel3dStore } from '../store/useLevel3dStore';
import {
  buildWalkColliders,
  PLAYER_EYE_HEIGHT,
  stepWalkPhysics,
  type ColliderBox,
  type WalkPhysicsState,
} from './walkPhysics';

interface WalkModeControllerProps {
  enabled: boolean;
}

const LOOK_SENSITIVITY = 0.0024;

export function WalkModeController({ enabled }: WalkModeControllerProps) {
  const { camera, gl } = useThree();
  const walkSpawnPoint = useLevel3dStore((state) => state.walkSpawnPoint);
  const objects = useLevel3dStore((state) => state.objects);
  const exitWalkMode = useLevel3dStore((state) => state.exitWalkMode);

  const keysRef = useRef<Set<string>>(new Set());
  const jumpQueuedRef = useRef(false);
  const dragLookRef = useRef(false);
  const eulerRef = useRef(new THREE.Euler(0, 0, 0, 'YXZ'));
  const physicsRef = useRef<WalkPhysicsState>({ x: 0, feetY: 0.02, z: 4, vy: 0, grounded: true });
  const collidersRef = useRef<ColliderBox[]>([]);
  const terrainsRef = useRef<typeof objects>([]);

  useEffect(() => {
    collidersRef.current = buildWalkColliders(objects);
    terrainsRef.current = objects.filter((obj) => obj.kind === 'terrain');
  }, [objects]);

  useEffect(() => {
    if (!enabled) return;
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

    const keys = keysRef.current;
    keys.clear();
    const dom = gl.domElement;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        // First Esc unlocks Pointer Lock (handled by browser); next Esc exits Walk mode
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
      keys.clear();
      dragLookRef.current = false;
      jumpQueuedRef.current = false;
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
  }, [camera, enabled, exitWalkMode, gl, walkSpawnPoint]);

  useFrame((_, delta) => {
    if (!enabled) return;
    const keys = keysRef.current;
    const forward = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const right = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const jump = jumpQueuedRef.current;
    jumpQueuedRef.current = false;

    const next = stepWalkPhysics(
      physicsRef.current,
      { forward, right, sprint, jump, yawRad: eulerRef.current.y },
      collidersRef.current,
      terrainsRef.current,
      delta,
    );
    physicsRef.current = next;
    camera.position.set(next.x, next.feetY + PLAYER_EYE_HEIGHT, next.z);
  });

  return null;
}

import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

interface FreeCameraControllerProps {
  enabled: boolean;
  onCameraBasisChange: (quat: THREE.Quaternion) => void;
}

const FLY_SPEED = 7.5;
const FLY_SPRINT_MULT = 2.6;
const LOOK_SENSITIVITY = 0.0028;

export function FreeCameraController({ enabled, onCameraBasisChange }: FreeCameraControllerProps) {
  const { camera, gl } = useThree();
  const keysRef = useRef<Set<string>>(new Set());
  const eulerRef = useRef(new THREE.Euler(0, 0, 0, 'YXZ'));
  const draggingRef = useRef(false);
  const lastQuatRef = useRef(new THREE.Quaternion());
  const forwardRef = useRef(new THREE.Vector3());
  const rightRef = useRef(new THREE.Vector3());

  useEffect(() => {
    if (!enabled) return;
    eulerRef.current.setFromQuaternion(camera.quaternion, 'YXZ');
    const keys = keysRef.current;
    keys.clear();

    const isInput = (t: EventTarget | null) =>
      t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT');

    const onKeyDown = (event: KeyboardEvent) => {
      if (isInput(event.target)) return;
      keys.add(event.code);
    };
    const onKeyUp = (event: KeyboardEvent) => keys.delete(event.code);
    const onBlur = () => {
      keys.clear();
      draggingRef.current = false;
    };

    const dom = gl.domElement;
    const onMouseDown = (event: MouseEvent) => {
      if (event.button === 2) {
        draggingRef.current = true;
      }
    };
    const onMouseUp = () => {
      draggingRef.current = false;
    };
    const onMouseMove = (event: MouseEvent) => {
      if (!draggingRef.current && document.pointerLockElement !== dom) return;
      eulerRef.current.y -= event.movementX * LOOK_SENSITIVITY;
      eulerRef.current.x = Math.max(
        -Math.PI * 0.47,
        Math.min(Math.PI * 0.47, eulerRef.current.x - event.movementY * LOOK_SENSITIVITY),
      );
      camera.quaternion.setFromEuler(eulerRef.current);
    };
    const onContextMenu = (event: MouseEvent) => {
      event.preventDefault();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    dom.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);
    dom.addEventListener('contextmenu', onContextMenu);

    return () => {
      keys.clear();
      draggingRef.current = false;
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      dom.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      dom.removeEventListener('contextmenu', onContextMenu);
    };
  }, [camera, enabled, gl]);

  useFrame((_, rawDelta) => {
    if (!enabled) return;
    const dt = Math.min(0.05, rawDelta);
    const keys = keysRef.current;
    const speed = FLY_SPEED * (keys.has('ShiftLeft') || keys.has('ShiftRight') ? FLY_SPRINT_MULT : 1);

    const forward = forwardRef.current.set(0, 0, -1).applyQuaternion(camera.quaternion);
    const right = rightRef.current.set(1, 0, 0).applyQuaternion(camera.quaternion);

    let dx = 0;
    let dy = 0;
    let dz = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) {
      dx += forward.x; dy += forward.y; dz += forward.z;
    }
    if (keys.has('KeyS') || keys.has('ArrowDown')) {
      dx -= forward.x; dy -= forward.y; dz -= forward.z;
    }
    if (keys.has('KeyD') || keys.has('ArrowRight')) {
      dx += right.x; dy += right.y; dz += right.z;
    }
    if (keys.has('KeyA') || keys.has('ArrowLeft')) {
      dx -= right.x; dy -= right.y; dz -= right.z;
    }
    if (keys.has('KeyE')) dy += 1;
    if (keys.has('KeyQ')) dy -= 1;

    const len = Math.hypot(dx, dy, dz);
    if (len > 0.001) {
      camera.position.x += (dx / len) * speed * dt;
      camera.position.y += (dy / len) * speed * dt;
      camera.position.z += (dz / len) * speed * dt;
    }

    if (lastQuatRef.current.angleTo(camera.quaternion) > 0.004) {
      lastQuatRef.current.copy(camera.quaternion);
      onCameraBasisChange(camera.quaternion);
    }
  });

  return null;
}

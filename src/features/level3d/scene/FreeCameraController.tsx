import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

interface FreeCameraControllerProps {
  enabled: boolean;
  onCameraBasisChange: (quat: THREE.Quaternion) => void;
}

// Lightweight synchronous flag shared with Level3dEditorShell so Q/W/E/R/M work when RMB is not held
export const freeCamRmbRef = { active: false };

const DEFAULT_FLY_SPEED = 8.0;
const MIN_FLY_SPEED = 2.0;
const MAX_FLY_SPEED = 40.0;
const FLY_SPRINT_MULT = 2.4;
const LOOK_SENSITIVITY = 0.0028;

export function FreeCameraController({ enabled, onCameraBasisChange }: FreeCameraControllerProps) {
  const { camera, gl } = useThree();
  const keysRef = useRef<Set<string>>(new Set());
  const eulerRef = useRef(new THREE.Euler(0, 0, 0, 'YXZ'));
  const rmbDownRef = useRef(false);
  const flySpeedRef = useRef(DEFAULT_FLY_SPEED);
  const lastQuatRef = useRef(new THREE.Quaternion());
  const forwardRef = useRef(new THREE.Vector3());
  const rightRef = useRef(new THREE.Vector3());

  useEffect(() => {
    if (!enabled) {
      rmbDownRef.current = false;
      freeCamRmbRef.active = false;
      keysRef.current.clear();
      return;
    }

    eulerRef.current.setFromQuaternion(camera.quaternion, 'YXZ');
    const keys = keysRef.current;
    const dom = gl.domElement;

    const releaseRmb = () => {
      rmbDownRef.current = false;
      freeCamRmbRef.active = false;
      keys.clear();
    };
    releaseRmb();

    const isInput = (t: EventTarget | null) =>
      t instanceof HTMLElement &&
      (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);

    const onKeyDown = (event: KeyboardEvent) => {
      if (isInput(event.target)) return;
      if (!rmbDownRef.current) return;
      keys.add(event.code);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      keys.delete(event.code);
    };

    const onRightDown = (event: MouseEvent | PointerEvent) => {
      if (event.button === 2) {
        rmbDownRef.current = true;
        freeCamRmbRef.active = true;
      }
    };
    const onPointerUp = (event: MouseEvent | PointerEvent) => {
      if (event.button === 2 || rmbDownRef.current) {
        releaseRmb();
      }
    };
    const onMouseMove = (event: MouseEvent) => {
      if (!rmbDownRef.current && document.pointerLockElement !== dom) return;
      eulerRef.current.y -= event.movementX * LOOK_SENSITIVITY;
      eulerRef.current.x = Math.max(
        -Math.PI * 0.47,
        Math.min(Math.PI * 0.47, eulerRef.current.x - event.movementY * LOOK_SENSITIVITY),
      );
      camera.quaternion.setFromEuler(eulerRef.current);
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      if (rmbDownRef.current) {
        const factor = event.deltaY < 0 ? 1.15 : 1 / 1.15;
        flySpeedRef.current = Math.max(MIN_FLY_SPEED, Math.min(MAX_FLY_SPEED, flySpeedRef.current * factor));
        return;
      }
      const forward = forwardRef.current.set(0, 0, -1).applyQuaternion(camera.quaternion);
      const step = Math.sign(-event.deltaY) * Math.min(3.5, Math.max(0.5, Math.abs(event.deltaY) * 0.012));
      camera.position.addScaledVector(forward, step);
    };
    const onContextMenu = (event: MouseEvent) => {
      event.preventDefault();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', releaseRmb);
    window.addEventListener('mouseup', onPointerUp);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('mousemove', onMouseMove);
    dom.addEventListener('mousedown', onRightDown);
    dom.addEventListener('pointerdown', onRightDown);
    dom.addEventListener('wheel', onWheel, { passive: false });
    dom.addEventListener('contextmenu', onContextMenu);

    return () => {
      releaseRmb();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', releaseRmb);
      window.removeEventListener('mouseup', onPointerUp);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('mousemove', onMouseMove);
      dom.removeEventListener('mousedown', onRightDown);
      dom.removeEventListener('pointerdown', onRightDown);
      dom.removeEventListener('wheel', onWheel);
      dom.removeEventListener('contextmenu', onContextMenu);
    };
  }, [camera, enabled, gl]);

  useFrame((_, rawDelta) => {
    if (!enabled) return;
    if (rmbDownRef.current) {
      const dt = Math.min(0.05, rawDelta);
      const keys = keysRef.current;
      const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
      const speed = flySpeedRef.current * (sprint ? FLY_SPRINT_MULT : 1);

      const forward = forwardRef.current.set(0, 0, -1).applyQuaternion(camera.quaternion);
      const right = rightRef.current.set(1, 0, 0).applyQuaternion(camera.quaternion);

      let dx = 0;
      let dy = 0;
      let dz = 0;
      if (keys.has('KeyW') || keys.has('ArrowUp')) { dx += forward.x; dy += forward.y; dz += forward.z; }
      if (keys.has('KeyS') || keys.has('ArrowDown')) { dx -= forward.x; dy -= forward.y; dz -= forward.z; }
      if (keys.has('KeyD') || keys.has('ArrowRight')) { dx += right.x; dy += right.y; dz += right.z; }
      if (keys.has('KeyA') || keys.has('ArrowLeft')) { dx -= right.x; dy -= right.y; dz -= right.z; }
      if (keys.has('KeyE')) dy += 1;
      if (keys.has('KeyQ')) dy -= 1;

      const len = Math.hypot(dx, dy, dz);
      if (len > 0.001) {
        camera.position.x += (dx / len) * speed * dt;
        camera.position.y += (dy / len) * speed * dt;
        camera.position.z += (dz / len) * speed * dt;
      }
    }

    if (lastQuatRef.current.angleTo(camera.quaternion) > 0.004) {
      lastQuatRef.current.copy(camera.quaternion);
      onCameraBasisChange(camera.quaternion);
    }
  });

  return null;
}

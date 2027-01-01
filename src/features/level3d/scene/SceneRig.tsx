import { useEffect, useMemo, useRef } from 'react';
import { OrbitControls, OrthographicCamera, PerspectiveCamera } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useLevel3dStore } from '../store/useLevel3dStore';
import type { CameraMode, CameraViewPreset } from '../types';
import { AntiAliasedGrid } from './AntiAliasedGrid';
import { computeEnvironmentLight } from './environmentMath';
import {
  attachPerspectiveDollyWheel,
  collectSolidSceneObjects,
  computeForwardTarget,
  ensureMinTargetDistance,
  GROUND_PLANE,
  updatePerspectivePanSpeedFloor,
} from './sceneCameraUtils';
import { ShadowMapSync } from './ShadowMapSync';

export interface ScenePalette {
  canvasBg: string;
  gridCell: string;
  gridSection: string;
  accent: string;
}

export interface GroundRaycastHandle {
  projectToGround: (clientX: number, clientY: number) => THREE.Vector3 | null;
  raycastSurface: (clientX: number, clientY: number) => THREE.Vector3 | null;
  getOrbitTarget: () => THREE.Vector3;
}

interface SceneRigProps {
  palette: ScenePalette;
  orbitRef: React.MutableRefObject<OrbitControlsImpl | null>;
  raycastRef: React.MutableRefObject<GroundRaycastHandle | null>;
  objectMapRef: React.MutableRefObject<Map<string, THREE.Object3D>>;
  pegmanHoverPoint: THREE.Vector3 | null;
  onCameraBasisChange: (quat: THREE.Quaternion) => void;
}

const PRESET_DIRECTIONS: Record<CameraViewPreset, THREE.Vector3> = {
  top: new THREE.Vector3(0, 1, 0.001).normalize(), bottom: new THREE.Vector3(0, -1, 0.001).normalize(),
  front: new THREE.Vector3(0, 0.02, 1).normalize(), back: new THREE.Vector3(0, 0.02, -1).normalize(),
  left: new THREE.Vector3(-1, 0.02, 0).normalize(), right: new THREE.Vector3(1, 0.02, 0).normalize(),
  iso: new THREE.Vector3(1, 0.85, 1).normalize(),
};
interface AnimationGoal { position: THREE.Vector3; target: THREE.Vector3; orthoZoom?: number; }

export function SceneRig({
  palette, orbitRef, raycastRef, objectMapRef, pegmanHoverPoint, onCameraBasisChange,
}: SceneRigProps) {
  const { camera, gl, size } = useThree();
  const cameraMode = useLevel3dStore((state) => state.cameraMode);
  const gridVisible = useLevel3dStore((state) => state.gridVisible);
  const cameraRequest = useLevel3dStore((state) => state.cameraRequest);
  const environment = useLevel3dStore((state) => state.environment);
  const isDraggingTransform = useLevel3dStore((state) => state.isDraggingTransform);
  const isTerrainBrushActive = useLevel3dStore((state) => state.isTerrainBrushActive);
  const animGoalRef = useRef<AnimationGoal | null>(null);
  const lastQuatRef = useRef<THREE.Quaternion>(new THREE.Quaternion());
  const lastPosRef = useRef<THREE.Vector3>(new THREE.Vector3(Infinity, Infinity, Infinity));
  const savedTargetRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0.5, 0));
  const savedOrthoZoomRef = useRef<number>(34);
  const hasInitializedRef = useRef(false);
  const prevCameraModeRef = useRef<CameraMode>('perspective');
  const prevCameraRef = useRef<THREE.Camera>(camera);
  const envComputed = useMemo(() => computeEnvironmentLight(environment), [environment]);
  const isOrbitMode = cameraMode === 'perspective' || cameraMode === 'orthographic';
  const orbitEnabled = isOrbitMode && !isDraggingTransform && !isTerrainBrushActive;

  useEffect(() => {
    const makeRaycaster = (clientX: number, clientY: number) => {
      const rect = gl.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
      const rc = new THREE.Raycaster();
      rc.setFromCamera(ndc, camera);
      return rc;
    };
    raycastRef.current = {
      projectToGround: (cx, cy) => {
        const rc = makeRaycaster(cx, cy); const hit = new THREE.Vector3();
        return rc && rc.ray.intersectPlane(GROUND_PLANE, hit) ? hit : null;
      },
      raycastSurface: (cx, cy) => {
        const rc = makeRaycaster(cx, cy); if (!rc) return null;
        const solids = collectSolidSceneObjects(objectMapRef.current, useLevel3dStore.getState().objects);
        const firstHit = rc.intersectObjects(solids, true).find((h) => h.object.type === 'Mesh');
        if (firstHit) return firstHit.point.clone();
        const hit = new THREE.Vector3();
        return rc.ray.intersectPlane(GROUND_PLANE, hit) ? hit : null;
      },
      getOrbitTarget: () => savedTargetRef.current.clone(),
    };
    return () => { raycastRef.current = null; };
  }, [camera, gl, objectMapRef, raycastRef]);

  useEffect(() => {
    return attachPerspectiveDollyWheel(gl.domElement, camera, orbitRef, savedTargetRef, cameraMode === 'perspective');
  }, [camera, cameraMode, gl, orbitRef]);

  useEffect(() => {
    const prevMode = prevCameraModeRef.current;
    const prevCam = prevCameraRef.current;
    prevCameraModeRef.current = cameraMode;
    prevCameraRef.current = camera;
    if (cameraMode === 'walk') return;

    const alignCamera = () => {
      const orbit = orbitRef.current;
      const currentObjects = useLevel3dStore.getState().objects;

      if (!hasInitializedRef.current) {
        hasInitializedRef.current = true;
        camera.position.set(12, 10, 12);
        camera.up.set(0, 1, 0);
        camera.lookAt(savedTargetRef.current);
        if (orbit) { orbit.target.copy(savedTargetRef.current); orbit.update(); }
        onCameraBasisChange(camera.quaternion);
        return;
      }

      if (prevMode === 'walk') {
        if (orbit) { orbit.target.copy(savedTargetRef.current); orbit.update(); }
      } else if (cameraMode === 'perspective') {
        if (prevMode === 'free') {
          camera.position.copy(prevCam.position);
          camera.quaternion.copy(prevCam.quaternion);
          camera.up.set(0, 1, 0);
          const nextTarget = computeForwardTarget(camera, objectMapRef.current, currentObjects);
          savedTargetRef.current.copy(nextTarget);
          if (orbit) { orbit.target.copy(nextTarget); orbit.update(); }
        } else if (prevMode === 'orthographic') {
          const target = savedTargetRef.current.clone();
          const dist = Math.max(12, Math.min(120, 480 / Math.max(savedOrthoZoomRef.current, 2)));
          camera.position.copy(target).addScaledVector(PRESET_DIRECTIONS.iso, dist);
          camera.up.set(0, 1, 0);
          camera.lookAt(target);
          const validTarget = ensureMinTargetDistance(camera, target);
          savedTargetRef.current.copy(validTarget);
          if (orbit) { orbit.target.copy(validTarget); orbit.update(); }
        }
      } else if (cameraMode === 'orthographic') {
        if (prevMode === 'free') {
          savedTargetRef.current.copy(computeForwardTarget(prevCam, objectMapRef.current, currentObjects));
        }
        const target = savedTargetRef.current.clone();
        camera.position.set(target.x, target.y + 80, target.z + 0.001);
        camera.up.set(0, 1, 0);
        camera.lookAt(target);
        if (camera instanceof THREE.OrthographicCamera) {
          camera.zoom = Math.max(12, Math.min(48, Math.min(size.width, size.height) / 22));
          savedOrthoZoomRef.current = camera.zoom;
          camera.updateProjectionMatrix();
        }
        if (orbit) { orbit.target.copy(target); orbit.update(); }
      } else if (cameraMode === 'free' && prevMode === 'orthographic') {
        const target = savedTargetRef.current.clone();
        camera.position.copy(target).addScaledVector(PRESET_DIRECTIONS.iso, 14);
        camera.up.set(0, 1, 0);
        camera.lookAt(target);
      }

      animGoalRef.current = null;
      onCameraBasisChange(camera.quaternion);
    };

    alignCamera();
    const raf = window.requestAnimationFrame(alignCamera);
    return () => window.cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, cameraMode]);

  useEffect(() => {
    if (!cameraRequest || cameraMode === 'walk') return;
    const orbit = orbitRef.current;
    const target = orbit && isOrbitMode ? orbit.target.clone() : savedTargetRef.current.clone();

    if (cameraRequest.kind === 'preset' && isOrbitMode) {
      const dir = PRESET_DIRECTIONS[cameraRequest.preset];
      const currentDist = Math.max(8, camera.position.distanceTo(target));
      const dist = cameraMode === 'orthographic' ? 80 : Math.min(180, Math.max(12, currentDist));
      animGoalRef.current = { position: target.clone().addScaledVector(dir, dist), target };
      return;
    }

    if (cameraRequest.kind === 'focus') {
      const focusTarget = new THREE.Vector3(cameraRequest.target.x, cameraRequest.target.y, cameraRequest.target.z);
      const radius = Math.max(0.75, cameraRequest.radius);
      if (cameraMode === 'orthographic') {
        const fitZoom = Math.min(size.width, size.height) / (radius * 4.2);
        animGoalRef.current = {
          position: new THREE.Vector3(focusTarget.x, focusTarget.y + 80, focusTarget.z + 0.001),
          target: focusTarget, orthoZoom: Math.max(2, Math.min(200, fitZoom)),
        };
      } else if (cameraMode === 'free') {
        const currentDir = camera.position.clone().sub(focusTarget);
        const dir = currentDir.lengthSq() > 0.01 ? currentDir.normalize() : PRESET_DIRECTIONS.iso;
        camera.position.copy(focusTarget).addScaledVector(dir, Math.max(3.5, radius * 3.4));
        camera.lookAt(focusTarget);
        savedTargetRef.current.copy(focusTarget);
        onCameraBasisChange(camera.quaternion);
      } else {
        const currentDir = camera.position.clone().sub(target);
        const dir = currentDir.lengthSq() > 0.01 ? currentDir.normalize() : PRESET_DIRECTIONS.iso;
        animGoalRef.current = { position: focusTarget.clone().addScaledVector(dir, Math.max(3.5, radius * 3.4)), target: focusTarget };
      }
    }
  }, [camera, cameraMode, cameraRequest, isOrbitMode, onCameraBasisChange, orbitRef, size.height, size.width]);

  useFrame((_, delta) => {
    const orbit = orbitRef.current;
    if (isOrbitMode && orbit) {
      savedTargetRef.current.copy(orbit.target);
      if (cameraMode === 'perspective') updatePerspectivePanSpeedFloor(camera, orbit);
    }
    if (cameraMode === 'orthographic' && camera instanceof THREE.OrthographicCamera) {
      savedOrthoZoomRef.current = camera.zoom;
    }

    const goal = animGoalRef.current;
    if (goal && orbit && isOrbitMode) {
      const alpha = Math.min(1, delta * 9);
      camera.position.lerp(goal.position, alpha);
      orbit.target.lerp(goal.target, alpha);
      if (goal.orthoZoom !== undefined && camera instanceof THREE.OrthographicCamera) {
        camera.zoom = THREE.MathUtils.lerp(camera.zoom, goal.orthoZoom, alpha);
        camera.updateProjectionMatrix();
      }
      orbit.update();
      if (camera.position.distanceTo(goal.position) < 0.03 && orbit.target.distanceTo(goal.target) < 0.03) {
        camera.position.copy(goal.position); orbit.target.copy(goal.target); savedTargetRef.current.copy(goal.target);
        if (goal.orthoZoom !== undefined && camera instanceof THREE.OrthographicCamera) {
          camera.zoom = goal.orthoZoom; camera.updateProjectionMatrix();
        }
        orbit.update(); animGoalRef.current = null;
      }
    }

    const posChanged = lastPosRef.current.distanceTo(camera.position) > 1e-4;
    const quatChanged = lastQuatRef.current.angleTo(camera.quaternion) > 1e-4;
    if (posChanged || quatChanged) {
      lastPosRef.current.copy(camera.position);
      const q = camera.quaternion;
      const p = camera.position;
      gl.domElement.dataset.camPose = `${p.x.toFixed(3)},${p.y.toFixed(3)},${p.z.toFixed(3)}|${q.x.toFixed(4)},${q.y.toFixed(4)},${q.z.toFixed(4)},${q.w.toFixed(4)}`;
    }
    if (isOrbitMode && lastQuatRef.current.angleTo(camera.quaternion) > 0.004) {
      lastQuatRef.current.copy(camera.quaternion);
      onCameraBasisChange(camera.quaternion);
    }
  });

  return (
    <>
      <ShadowMapSync />
      <color attach="background" args={[envComputed.skyColor]} />
      <PerspectiveCamera makeDefault={cameraMode === 'perspective' || cameraMode === 'free'} fov={48} near={0.25} far={1500} position={[12, 10, 12]} />
      <OrthographicCamera makeDefault={cameraMode === 'orthographic'} near={-2000} far={4000} zoom={34} position={[0, 80, 0.001]} />

      {isOrbitMode && (
        <OrbitControls key={cameraMode} ref={orbitRef} makeDefault enabled={orbitEnabled} enableDamping dampingFactor={0.08} screenSpacePanning maxDistance={400} minDistance={1.0} minZoom={1.5} maxZoom={250} onStart={() => { animGoalRef.current = null; }} />
      )}

      <hemisphereLight args={[envComputed.hemiSkyColor, envComputed.hemiGroundColor, envComputed.hemiIntensity]} />
      <directionalLight
        position={envComputed.sunPosition} color={envComputed.sunColor} intensity={envComputed.sunIntensity}
        castShadow={environment.shadowsEnabled && !envComputed.isNight} shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-48} shadow-camera-right={48} shadow-camera-top={48} shadow-camera-bottom={-48}
        shadow-camera-near={1} shadow-camera-far={140} shadow-bias={-0.0004} shadow-normalBias={0.04}
      />
      {!envComputed.isNight && <directionalLight position={[-14, 10, -16]} intensity={0.28} color="#cbd5e1" />}

      {gridVisible && (
        <AntiAliasedGrid
          cellColor={envComputed.isNight ? '#334155' : palette.gridCell}
          sectionColor={envComputed.isNight ? '#475569' : palette.gridSection}
          isOrtho={cameraMode === 'orthographic'}
          fadeDistance={cameraMode === 'orthographic' ? 400 : 140}
        />
      )}

      {pegmanHoverPoint && (
        <group position={[pegmanHoverPoint.x, pegmanHoverPoint.y + 0.04, pegmanHoverPoint.z]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
            <ringGeometry args={[0.35, 0.55, 28]} />
            <meshBasicMaterial color={palette.accent} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, 0.85, 0]} raycast={() => null}>
            <cylinderGeometry args={[0.04, 0.04, 1.7, 10]} />
            <meshBasicMaterial color={palette.accent} transparent opacity={0.75} />
          </mesh>
        </group>
      )}
    </>
  );
}

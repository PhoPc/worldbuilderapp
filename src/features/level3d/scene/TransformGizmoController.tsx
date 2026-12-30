import { useEffect, useRef } from 'react';
import { TransformControls } from '@react-three/drei';
import * as THREE from 'three';
import type {
  OrbitControls as OrbitControlsImpl,
  TransformControls as TransformControlsImpl,
} from 'three-stdlib';
import { clampScale3d } from '../primitives/primitiveGeometry';
import { useLevel3dStore } from '../store/useLevel3dStore';

interface TransformGizmoControllerProps {
  objectMapRef: React.MutableRefObject<Map<string, THREE.Object3D>>;
  sceneRefRevision: number;
  orbitRef: React.MutableRefObject<OrbitControlsImpl | null>;
  isTransformingRef: React.MutableRefObject<boolean>;
  lastTransformEndRef: React.MutableRefObject<number>;
}

interface TransformSnapshot {
  position: { x: number; y: number; z: number };
  scale?: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number };
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function readTransform(target: THREE.Object3D, includeScale: boolean): TransformSnapshot {
  const snap: TransformSnapshot = {
    position: { x: round3(target.position.x), y: round3(target.position.y), z: round3(target.position.z) },
    rotation: {
      x: round3(THREE.MathUtils.radToDeg(target.rotation.x)),
      y: round3(THREE.MathUtils.radToDeg(target.rotation.y)),
      z: round3(THREE.MathUtils.radToDeg(target.rotation.z)),
    },
  };
  if (includeScale) {
    const sx = clampScale3d(target.scale.x);
    const sy = clampScale3d(target.scale.y);
    const sz = clampScale3d(target.scale.z);
    if (target.scale.x !== sx || target.scale.y !== sy || target.scale.z !== sz) {
      target.scale.set(sx, sy, sz);
    }
    snap.scale = { x: sx, y: sy, z: sz };
  }
  return snap;
}

export function TransformGizmoController({
  objectMapRef,
  sceneRefRevision,
  orbitRef,
  isTransformingRef,
  lastTransformEndRef,
}: TransformGizmoControllerProps) {
  const controlsRef = useRef<TransformControlsImpl | null>(null);
  const beforeRef = useRef<TransformSnapshot | null>(null);

  const cameraMode = useLevel3dStore((state) => state.cameraMode);
  const selectedObjectId = useLevel3dStore((state) => state.selectedObjectId);
  const selectedLightId = useLevel3dStore((state) => state.selectedLightId);
  const selectedTextId = useLevel3dStore((state) => state.selectedTextId);
  const hasSelectedObject = useLevel3dStore((state) =>
    state.objects.some((item) => item.id === state.selectedObjectId),
  );
  const hasSelectedLight = useLevel3dStore((state) =>
    state.lights.some((item) => item.id === state.selectedLightId),
  );
  const hasSelectedText = useLevel3dStore((state) =>
    state.texts.some((item) => item.id === state.selectedTextId),
  );
  const activeTool = useLevel3dStore((state) => state.activeTool);
  const snapEnabled = useLevel3dStore((state) => state.snapEnabled);
  const stepScale = useLevel3dStore((state) => state.stepScale);
  const updateObjectLive = useLevel3dStore((state) => state.updateObjectLive);
  const commitObjectChange = useLevel3dStore((state) => state.commitObjectChange);
  const updateLightLive = useLevel3dStore((state) => state.updateLightLive);
  const commitLightChange = useLevel3dStore((state) => state.commitLightChange);
  const updateTextLive = useLevel3dStore((state) => state.updateTextLive);
  const commitTextChange = useLevel3dStore((state) => state.commitTextChange);

  const isLight = selectedLightId !== null && hasSelectedLight;
  const isText = selectedTextId !== null && hasSelectedText;
  const activeId = isLight ? selectedLightId : isText ? selectedTextId : selectedObjectId;
  // Consume reactive revision so newly added/duplicated nodes bind immediately on first frame
  void sceneRefRevision;
  const targetObject = activeId ? (objectMapRef.current.get(activeId) ?? null) : null;

  const effectiveMode =
    isLight && activeTool === 'scale'
      ? 'translate'
      : activeTool === 'rotate'
        ? 'rotate'
        : activeTool === 'scale'
          ? 'scale'
          : 'translate';

  const showGizmo =
    cameraMode !== 'walk' &&
    activeTool !== 'select' &&
    activeTool !== 'morph' &&
    activeId !== null &&
    (isLight || isText || hasSelectedObject) &&
    targetObject !== null;

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;

    const onDraggingChanged = (event: { value: unknown }) => {
      const dragging = Boolean(event.value);
      if (orbitRef.current) orbitRef.current.enabled = !dragging;

      if (dragging) {
        isTransformingRef.current = true;
        const st = useLevel3dStore.getState();
        if (isLight) {
          const light = st.lights.find((i) => i.id === activeId);
          beforeRef.current = light ? { position: { ...light.position }, rotation: { ...light.rotation } } : null;
        } else if (isText) {
          const txt = st.texts.find((i) => i.id === activeId);
          beforeRef.current = txt ? { position: { ...txt.position }, scale: { ...txt.scale }, rotation: { ...txt.rotation } } : null;
        } else {
          const obj = st.objects.find((i) => i.id === activeId);
          beforeRef.current = obj ? { position: { ...obj.position }, scale: { ...obj.scale }, rotation: { ...obj.rotation } } : null;
        }
      } else {
        isTransformingRef.current = false;
        lastTransformEndRef.current = performance.now();
        const before = beforeRef.current;
        beforeRef.current = null;
        if (before && activeId && targetObject) {
          const after = readTransform(targetObject, !isLight);
          if (isLight) {
            commitLightChange(activeId, before, after);
          } else if (isText) {
            commitTextChange(activeId, before, after);
          } else {
            commitObjectChange(activeId, before, after);
          }
        }
      }
    };

    const eventTarget = controls as unknown as {
      addEventListener: (type: string, listener: (event: { value: unknown }) => void) => void;
      removeEventListener: (type: string, listener: (event: { value: unknown }) => void) => void;
    };
    eventTarget.addEventListener('dragging-changed', onDraggingChanged);
    return () => {
      eventTarget.removeEventListener('dragging-changed', onDraggingChanged);
      if (orbitRef.current) orbitRef.current.enabled = true;
      isTransformingRef.current = false;
    };
  }, [
    activeId, commitLightChange, commitObjectChange, commitTextChange, isLight, isText,
    isTransformingRef, lastTransformEndRef, orbitRef, showGizmo, targetObject,
  ]);

  if (!showGizmo || !targetObject || !activeId) return null;

  return (
    <TransformControls
      ref={controlsRef}
      object={targetObject}
      mode={effectiveMode}
      size={0.85}
      translationSnap={snapEnabled ? stepScale : null}
      scaleSnap={snapEnabled ? stepScale : null}
      rotationSnap={snapEnabled ? THREE.MathUtils.degToRad(15) : null}
      onObjectChange={() => {
        if (!isTransformingRef.current || !targetObject) return;
        const next = readTransform(targetObject, !isLight);
        if (isLight) updateLightLive(activeId, next);
        else if (isText) updateTextLive(activeId, next);
        else updateObjectLive(activeId, next);
      }}
    />
  );
}

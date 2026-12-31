import { useEffect, useRef, useState } from 'react';
import { TransformControls } from '@react-three/drei';
import * as THREE from 'three';
import type {
  OrbitControls as OrbitControlsImpl,
  TransformControls as TransformControlsImpl,
} from 'three-stdlib';
import { isItemEffectivelyHidden, isItemEffectivelyLocked } from '../store/level3dGroupHelpers';
import { useLevel3dStore } from '../store/useLevel3dStore';
import type { Vec3 } from '../types';

interface SplinePointGizmoProps {
  objectMapRef: React.MutableRefObject<Map<string, THREE.Object3D>>;
  sceneRefRevision: number;
  orbitRef: React.MutableRefObject<OrbitControlsImpl | null>;
  isTransformingRef: React.MutableRefObject<boolean>;
  lastTransformEndRef: React.MutableRefObject<number>;
}

type GizmoEventTarget = {
  addEventListener: (type: string, listener: (event: { value?: unknown }) => void) => void;
  removeEventListener: (type: string, listener: (event: { value?: unknown }) => void) => void;
};

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

export function SplinePointGizmo({
  objectMapRef,
  sceneRefRevision,
  orbitRef,
  isTransformingRef,
  lastTransformEndRef,
}: SplinePointGizmoProps) {
  const [controlsNode, setControlsNode] = useState<TransformControlsImpl | null>(null);
  const beforePointsRef = useRef<Vec3[] | null>(null);
  const yOffsetRef = useRef(0);

  const cameraMode = useLevel3dStore((s) => s.cameraMode);
  const activeTool = useLevel3dStore((s) => s.activeTool);
  const selectedSplineId = useLevel3dStore((s) => s.selectedSplineId);
  const selectedPointIndex = useLevel3dStore((s) => s.selectedSplinePointIndex);
  const splines = useLevel3dStore((s) => s.splines);
  const groups = useLevel3dStore((s) => s.groups);
  const snapEnabled = useLevel3dStore((s) => s.snapEnabled);
  const stepScale = useLevel3dStore((s) => s.stepScale);
  const updateSplineLive = useLevel3dStore((s) => s.updateSplineLive);
  const commitSplineChange = useLevel3dStore((s) => s.commitSplineChange);
  const setDraggingTransform = useLevel3dStore((s) => s.setDraggingTransform);

  void sceneRefRevision;

  const spline = selectedSplineId ? splines.find((sp) => sp.id === selectedSplineId) ?? null : null;
  const locked = spline ? isItemEffectivelyLocked(spline, groups) : true;
  const hidden = spline ? isItemEffectivelyHidden(spline, groups) : true;
  const validIdx =
    spline !== null &&
    selectedPointIndex !== null &&
    selectedPointIndex >= 0 &&
    selectedPointIndex < spline.points.length;

  const handleKey = validIdx && spline ? `spline-pt:${spline.id}:${selectedPointIndex}` : null;
  const targetHandle = handleKey ? (objectMapRef.current.get(handleKey) ?? null) : null;

  // Keep latest values in a ref so the drag-listener effect never tears down mid-drag
  const latestRef = useRef({ selectedSplineId, selectedPointIndex, targetHandle });
  latestRef.current = { selectedSplineId, selectedPointIndex, targetHandle };

  const showGizmo =
    cameraMode !== 'walk' && activeTool !== 'spline' && !locked && !hidden && validIdx && targetHandle !== null;

  useEffect(() => {
    if (!controlsNode) return;
    const eventTarget = controlsNode as unknown as GizmoEventTarget;

    const unlockOrbit = () => {
      if (orbitRef.current) orbitRef.current.enabled = true;
      isTransformingRef.current = false;
      setDraggingTransform(false);
    };

    const lockOrbit = () => {
      if (orbitRef.current) orbitRef.current.enabled = false;
      isTransformingRef.current = true;
      setDraggingTransform(true);
    };

    const captureStart = () => {
      if (beforePointsRef.current) return;
      const cur = latestRef.current;
      if (!cur.selectedSplineId || cur.selectedPointIndex === null || !cur.targetHandle) return;
      const liveSpline = useLevel3dStore.getState().splines.find((sp) => sp.id === cur.selectedSplineId);
      if (!liveSpline) return;
      beforePointsRef.current = liveSpline.points.map((p) => ({ ...p }));
      const origPt = liveSpline.points[cur.selectedPointIndex];
      yOffsetRef.current = origPt ? cur.targetHandle.position.y - origPt.y : 0;
    };

    const finishDrag = () => {
      const cur = latestRef.current;
      lastTransformEndRef.current = performance.now();
      unlockOrbit();
      const before = beforePointsRef.current;
      beforePointsRef.current = null;
      if (before && cur.selectedSplineId && cur.selectedPointIndex !== null && cur.targetHandle) {
        const after = before.map((p, i) =>
          i === cur.selectedPointIndex
            ? {
                x: round3(cur.targetHandle!.position.x),
                y: round3(cur.targetHandle!.position.y - yOffsetRef.current),
                z: round3(cur.targetHandle!.position.z),
              }
            : p,
        );
        commitSplineChange(cur.selectedSplineId, { points: before }, { points: after });
      }
    };

    const onMouseDown = () => { lockOrbit(); captureStart(); };
    const onMouseUp = () => { if (isTransformingRef.current) finishDrag(); };
    const onDraggingChanged = (event: { value?: unknown }) => {
      if (Boolean(event.value)) { lockOrbit(); captureStart(); }
      else finishDrag();
    };
    const onWindowBlur = () => {
      if (isTransformingRef.current) finishDrag();
      else unlockOrbit();
    };
    const onWindowPointerUp = () => {
      if (isTransformingRef.current && !(controlsNode as unknown as { dragging?: boolean }).dragging) {
        finishDrag();
      }
    };

    eventTarget.addEventListener('mouseDown', onMouseDown);
    eventTarget.addEventListener('mouseUp', onMouseUp);
    eventTarget.addEventListener('dragging-changed', onDraggingChanged);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('pointerup', onWindowPointerUp);
    return () => {
      eventTarget.removeEventListener('mouseDown', onMouseDown);
      eventTarget.removeEventListener('mouseUp', onMouseUp);
      eventTarget.removeEventListener('dragging-changed', onDraggingChanged);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('pointerup', onWindowPointerUp);
      beforePointsRef.current = null;
      unlockOrbit();
    };
  }, [commitSplineChange, controlsNode, isTransformingRef, lastTransformEndRef, orbitRef, setDraggingTransform]);

  if (!showGizmo || !targetHandle || !spline || selectedPointIndex === null) return null;

  return (
    <TransformControls
      ref={setControlsNode}
      object={targetHandle}
      mode="translate"
      size={0.7}
      translationSnap={snapEnabled ? stepScale : null}
      onObjectChange={() => {
        if (!isTransformingRef.current || !beforePointsRef.current) return;
        const cur = latestRef.current;
        if (!cur.selectedSplineId || cur.selectedPointIndex === null || !cur.targetHandle) return;
        const nextPoints = beforePointsRef.current.map((p, i) =>
          i === cur.selectedPointIndex
            ? {
                x: round3(cur.targetHandle!.position.x),
                y: round3(cur.targetHandle!.position.y - yOffsetRef.current),
                z: round3(cur.targetHandle!.position.z),
              }
            : p,
        );
        updateSplineLive(cur.selectedSplineId, { points: nextPoints });
      }}
    />
  );
}

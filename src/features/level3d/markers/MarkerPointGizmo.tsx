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

interface MarkerPointGizmoProps {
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

export function MarkerPointGizmo({
  objectMapRef,
  sceneRefRevision,
  orbitRef,
  isTransformingRef,
  lastTransformEndRef,
}: MarkerPointGizmoProps) {
  const [controlsNode, setControlsNode] = useState<TransformControlsImpl | null>(null);
  const beforePointsRef = useRef<Vec3[] | null>(null);
  const yOffsetRef = useRef(0);

  const cameraMode = useLevel3dStore((s) => s.cameraMode);
  const activeTool = useLevel3dStore((s) => s.activeTool);
  const selectedMarkerId = useLevel3dStore((s) => s.selectedMarkerId);
  const selectedPointIndex = useLevel3dStore((s) => s.selectedMarkerPointIndex);
  const markers = useLevel3dStore((s) => s.markers);
  const groups = useLevel3dStore((s) => s.groups);
  const snapEnabled = useLevel3dStore((s) => s.snapEnabled);
  const stepScale = useLevel3dStore((s) => s.stepScale);
  const updateMarkerLive = useLevel3dStore((s) => s.updateMarkerLive);
  const commitMarkerChange = useLevel3dStore((s) => s.commitMarkerChange);
  const setDraggingTransform = useLevel3dStore((s) => s.setDraggingTransform);

  void sceneRefRevision;

  const marker = selectedMarkerId ? markers.find((m) => m.id === selectedMarkerId) ?? null : null;
  const isPointBased = marker !== null && (marker.kind === 'cover' || marker.kind === 'patrol');
  const locked = marker ? isItemEffectivelyLocked(marker, groups) : true;
  const hidden = marker ? isItemEffectivelyHidden(marker, groups) : true;
  const validIdx =
    isPointBased &&
    selectedPointIndex !== null &&
    selectedPointIndex >= 0 &&
    selectedPointIndex < marker.points.length;

  const handleKey = validIdx && marker ? `marker-pt:${marker.id}:${selectedPointIndex}` : null;
  const targetHandle = handleKey ? (objectMapRef.current.get(handleKey) ?? null) : null;

  const latestRef = useRef({ selectedMarkerId, selectedPointIndex, targetHandle });
  latestRef.current = { selectedMarkerId, selectedPointIndex, targetHandle };

  const showGizmo =
    cameraMode !== 'walk' &&
    activeTool !== 'marker' &&
    activeTool !== 'ruler' &&
    activeTool !== 'spline' &&
    activeTool !== 'scatter' &&
    !locked &&
    !hidden &&
    validIdx &&
    targetHandle !== null;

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
      if (!cur.selectedMarkerId || cur.selectedPointIndex === null || !cur.targetHandle) return;
      const liveMarker = useLevel3dStore.getState().markers.find((m) => m.id === cur.selectedMarkerId);
      if (!liveMarker || (liveMarker.kind !== 'cover' && liveMarker.kind !== 'patrol')) return;
      beforePointsRef.current = liveMarker.points.map((p) => ({ ...p }));
      const origPt = liveMarker.points[cur.selectedPointIndex];
      yOffsetRef.current = origPt ? cur.targetHandle.position.y - origPt.y : 0;
    };

    const finishDrag = () => {
      const cur = latestRef.current;
      lastTransformEndRef.current = performance.now();
      unlockOrbit();
      const before = beforePointsRef.current;
      beforePointsRef.current = null;
      if (before && cur.selectedMarkerId && cur.selectedPointIndex !== null && cur.targetHandle) {
        const after = before.map((p, i) =>
          i === cur.selectedPointIndex
            ? {
                x: round3(cur.targetHandle!.position.x),
                y: round3(cur.targetHandle!.position.y - yOffsetRef.current),
                z: round3(cur.targetHandle!.position.z),
              }
            : p,
        );
        commitMarkerChange(cur.selectedMarkerId, { points: before }, { points: after });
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
  }, [commitMarkerChange, controlsNode, isTransformingRef, lastTransformEndRef, orbitRef, setDraggingTransform]);

  if (!showGizmo || !targetHandle || !marker || selectedPointIndex === null) return null;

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
        if (!cur.selectedMarkerId || cur.selectedPointIndex === null || !cur.targetHandle) return;
        const nextPoints = beforePointsRef.current.map((p, i) =>
          i === cur.selectedPointIndex
            ? {
                x: round3(cur.targetHandle!.position.x),
                y: round3(cur.targetHandle!.position.y - yOffsetRef.current),
                z: round3(cur.targetHandle!.position.z),
              }
            : p,
        );
        updateMarkerLive(cur.selectedMarkerId, { points: nextPoints });
      }}
    />
  );
}

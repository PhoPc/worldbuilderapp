import { useEffect, useMemo, useRef, useState } from 'react';
import { TransformControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl, TransformControls as TransformControlsImpl } from 'three-stdlib';
import { clampScale3d } from '../primitives/primitiveGeometry';
import { findSceneItemById, isItemEffectivelyHidden, isItemEffectivelyLocked } from '../store/level3dGroupHelpers';
import { useLevel3dStore } from '../store/useLevel3dStore';
import { applyMultiPivotDelta, captureMultiDragSnapshots, computeCommonPivotCenter, type MultiDragItemSnapshot } from './multiTransformMath';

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

type GizmoEventTarget = {
  addEventListener: (type: string, listener: (event: { value?: unknown }) => void) => void;
  removeEventListener: (type: string, listener: (event: { value?: unknown }) => void) => void;
};

function round3(value: number): number { return Math.round(value * 1000) / 1000; }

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
    if (target.scale.x !== sx || target.scale.y !== sy || target.scale.z !== sz) target.scale.set(sx, sy, sz);
    snap.scale = { x: sx, y: sy, z: sz };
  }
  return snap;
}

export function TransformGizmoController({
  objectMapRef, sceneRefRevision, orbitRef, isTransformingRef, lastTransformEndRef,
}: TransformGizmoControllerProps) {
  const [controlsNode, setControlsNode] = useState<TransformControlsImpl | null>(null);
  const [pivotNode, setPivotNode] = useState<THREE.Group | null>(null);
  const beforeRef = useRef<TransformSnapshot | null>(null);
  const multiSnapRef = useRef<MultiDragItemSnapshot[] | null>(null);
  const pivotStartPosRef = useRef<THREE.Vector3>(new THREE.Vector3());

  const cameraMode = useLevel3dStore((s) => s.cameraMode);
  const objects = useLevel3dStore((s) => s.objects);
  const lights = useLevel3dStore((s) => s.lights);
  const texts = useLevel3dStore((s) => s.texts);
  const splines = useLevel3dStore((s) => s.splines);
  const markers = useLevel3dStore((s) => s.markers);
  const groups = useLevel3dStore((s) => s.groups);
  const selectedIds = useLevel3dStore((s) => s.selectedIds);
  const selectedSplinePointIndex = useLevel3dStore((s) => s.selectedSplinePointIndex);
  const selectedMarkerPointIndex = useLevel3dStore((s) => s.selectedMarkerPointIndex);
  const activeTool = useLevel3dStore((s) => s.activeTool);
  const snapEnabled = useLevel3dStore((s) => s.snapEnabled);
  const stepScale = useLevel3dStore((s) => s.stepScale);
  const setDraggingTransform = useLevel3dStore((s) => s.setDraggingTransform);
  const updateObjectLive = useLevel3dStore((s) => s.updateObjectLive);
  const commitObjectChange = useLevel3dStore((s) => s.commitObjectChange);
  const updateLightLive = useLevel3dStore((s) => s.updateLightLive);
  const commitLightChange = useLevel3dStore((s) => s.commitLightChange);
  const updateTextLive = useLevel3dStore((s) => s.updateTextLive);
  const commitTextChange = useLevel3dStore((s) => s.commitTextChange);
  const updateMarkerLive = useLevel3dStore((s) => s.updateMarkerLive);
  const commitMarkerChange = useLevel3dStore((s) => s.commitMarkerChange);
  const updateMultiTransformLive = useLevel3dStore((s) => s.updateMultiTransformLive);
  const commitMultiTransform = useLevel3dStore((s) => s.commitMultiTransform);

  void sceneRefRevision;

  const transformableIds = useMemo(() => {
    const valid: string[] = [];
    for (const id of selectedIds) {
      const found = findSceneItemById(id, objects, lights, texts, splines, [], markers);
      if (!found || isItemEffectivelyHidden(found.item, groups) || isItemEffectivelyLocked(found.item, groups)) continue;
      valid.push(id);
    }
    return valid;
  }, [groups, lights, markers, objects, selectedIds, splines, texts]);

  const singleId = transformableIds.length === 1 ? transformableIds[0]! : null;
  const singleRef = singleId ? findSceneItemById(singleId, objects, lights, texts, splines, [], markers) : null;
  const isSingleLight = singleRef?.kind === 'light';
  const isSingleText = singleRef?.kind === 'text';
  const isSingleSpline = singleRef?.kind === 'spline';
  const singleMarkerKind = singleRef?.kind === 'marker' ? singleRef.item.kind : null;
  const isSingleSpawn = singleMarkerKind === 'spawn';
  const isSingleTrigger = singleMarkerKind === 'trigger';
  const isSinglePointMarker = singleMarkerKind === 'cover' || singleMarkerKind === 'patrol';
  const usePivot = transformableIds.length > 1 || isSingleSpline || isSinglePointMarker;
  const pointGizmoActive = (isSingleSpline && selectedSplinePointIndex !== null) || (isSinglePointMarker && selectedMarkerPointIndex !== null);
  const targetObject = usePivot ? pivotNode : singleId ? (objectMapRef.current.get(singleId) ?? null) : null;
  const effectiveMode: 'translate' | 'rotate' | 'scale' =
    (isSingleLight || isSingleSpawn) && activeTool === 'scale' ? 'translate' : activeTool === 'rotate' ? 'rotate' : activeTool === 'scale' ? 'scale' : 'translate';

  // Keep latest reactive data in a ref so the drag-listener effect never tears down mid-drag
  const latestRef = useRef({
    transformableIds, singleId, usePivot, pivotNode, effectiveMode, isSingleLight, isSingleText, isSingleSpawn, isSingleTrigger, targetObject,
  });
  latestRef.current = {
    transformableIds, singleId, usePivot, pivotNode, effectiveMode, isSingleLight, isSingleText, isSingleSpawn, isSingleTrigger, targetObject,
  };

  useEffect(() => {
    if (!usePivot || !pivotNode || isTransformingRef.current) return;
    const center = computeCommonPivotCenter(transformableIds, objectMapRef.current, objects, lights, texts, splines, markers);
    pivotNode.position.copy(center);
    pivotNode.rotation.set(0, 0, 0);
    pivotNode.scale.set(1, 1, 1);
    pivotNode.updateMatrixWorld(true);
  }, [isTransformingRef, lights, markers, objectMapRef, objects, pivotNode, sceneRefRevision, splines, texts, transformableIds, usePivot]);

  const showGizmo =
    cameraMode !== 'walk' && activeTool !== 'select' && activeTool !== 'morph' && activeTool !== 'spline' &&
    activeTool !== 'scatter' && activeTool !== 'marker' && activeTool !== 'ruler' &&
    !pointGizmoActive && transformableIds.length > 0 && targetObject !== null;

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

    const captureStartSnapshot = () => {
      const cur = latestRef.current;
      const st = useLevel3dStore.getState();
      if (cur.usePivot && cur.pivotNode) {
        if (!multiSnapRef.current) {
          pivotStartPosRef.current.copy(cur.pivotNode.position);
          multiSnapRef.current = captureMultiDragSnapshots(cur.transformableIds, st.objects, st.lights, st.texts, st.splines, st.markers);
        }
        return;
      }
      if (cur.singleId && !beforeRef.current) {
        const found = findSceneItemById(cur.singleId, st.objects, st.lights, st.texts, st.splines, st.scatters, st.markers);
        if (found?.kind === 'light') beforeRef.current = { position: { ...found.item.position }, rotation: { ...found.item.rotation } };
        else if (found?.kind === 'text') beforeRef.current = { position: { ...found.item.position }, scale: { ...found.item.scale }, rotation: { ...found.item.rotation } };
        else if (found?.kind === 'object') beforeRef.current = { position: { ...found.item.position }, scale: { ...found.item.scale }, rotation: { ...found.item.rotation } };
        else if (found?.kind === 'marker' && found.item.kind === 'spawn') beforeRef.current = { position: { ...found.item.position }, rotation: { x: 0, y: found.item.rotationY, z: 0 } };
        else if (found?.kind === 'marker' && found.item.kind === 'trigger') beforeRef.current = { position: { ...found.item.position }, scale: { ...found.item.scale }, rotation: { ...found.item.rotation } };
      }
    };

    const finishDragAndCommit = () => {
      const cur = latestRef.current;
      lastTransformEndRef.current = performance.now();
      unlockOrbit();

      if (cur.usePivot && cur.pivotNode) {
        const snaps = multiSnapRef.current;
        multiSnapRef.current = null;
        if (snaps && snaps.length > 0) {
          commitMultiTransform(applyMultiPivotDelta(cur.effectiveMode, pivotStartPosRef.current, cur.pivotNode, snaps, objectMapRef.current));
        }
        const st = useLevel3dStore.getState();
        const center = computeCommonPivotCenter(cur.transformableIds, objectMapRef.current, st.objects, st.lights, st.texts, st.splines, st.markers);
        cur.pivotNode.position.copy(center);
        cur.pivotNode.rotation.set(0, 0, 0);
        cur.pivotNode.scale.set(1, 1, 1);
        cur.pivotNode.updateMatrixWorld(true);
        return;
      }
      const before = beforeRef.current;
      beforeRef.current = null;
      if (before && cur.singleId && cur.targetObject) {
        const after = readTransform(cur.targetObject, !cur.isSingleLight && !cur.isSingleSpawn);
        if (cur.isSingleLight) commitLightChange(cur.singleId, before, after);
        else if (cur.isSingleText) commitTextChange(cur.singleId, before, after);
        else if (cur.isSingleSpawn) commitMarkerChange(cur.singleId, { position: before.position, rotationY: before.rotation.y }, { position: after.position, rotationY: after.rotation.y });
        else if (cur.isSingleTrigger) commitMarkerChange(cur.singleId, before, after);
        else commitObjectChange(cur.singleId, before, after);
      }
    };

    const onMouseDown = () => { lockOrbit(); captureStartSnapshot(); };
    const onMouseUp = () => { if (isTransformingRef.current) finishDragAndCommit(); };
    const onDraggingChanged = (event: { value?: unknown }) => {
      if (Boolean(event.value)) { lockOrbit(); captureStartSnapshot(); }
      else finishDragAndCommit();
    };
    const onWindowBlur = () => {
      if (isTransformingRef.current) finishDragAndCommit();
      else unlockOrbit();
    };
    const onWindowPointerUp = () => {
      if (isTransformingRef.current && !(controlsNode as unknown as { dragging?: boolean }).dragging) {
        finishDragAndCommit();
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
      beforeRef.current = null;
      multiSnapRef.current = null;
      unlockOrbit();
    };
  }, [commitLightChange, commitMarkerChange, commitMultiTransform, commitObjectChange, commitTextChange, controlsNode, isTransformingRef, lastTransformEndRef, objectMapRef, orbitRef, setDraggingTransform]);

  const hideXZ = isSingleSpawn && effectiveMode === 'rotate';
  return (
    <>
      {usePivot && <group ref={setPivotNode} name="__wb3d_multi_pivot__" />}
      {showGizmo && targetObject && (
        <TransformControls
          ref={setControlsNode}
          object={targetObject}
          mode={effectiveMode}
          size={0.85}
          showX={!hideXZ}
          showZ={!hideXZ}
          translationSnap={snapEnabled ? stepScale : null}
          scaleSnap={snapEnabled ? stepScale : null}
          rotationSnap={snapEnabled ? THREE.MathUtils.degToRad(15) : null}
          onObjectChange={() => {
            if (!isTransformingRef.current) return;
            const cur = latestRef.current;
            if (!cur.targetObject) return;
            if (cur.usePivot && cur.pivotNode && multiSnapRef.current) {
              updateMultiTransformLive(applyMultiPivotDelta(cur.effectiveMode, pivotStartPosRef.current, cur.pivotNode, multiSnapRef.current, objectMapRef.current));
              return;
            }
            if (!cur.singleId) return;
            const next = readTransform(cur.targetObject, !cur.isSingleLight && !cur.isSingleSpawn);
            if (cur.isSingleLight) updateLightLive(cur.singleId, next);
            else if (cur.isSingleText) updateTextLive(cur.singleId, next);
            else if (cur.isSingleSpawn) updateMarkerLive(cur.singleId, { position: next.position, rotationY: next.rotation.y });
            else if (cur.isSingleTrigger) updateMarkerLive(cur.singleId, next);
            else updateObjectLive(cur.singleId, next);
          }}
        />
      )}
    </>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { TransformControls } from '@react-three/drei';
import * as THREE from 'three';
import type {
  OrbitControls as OrbitControlsImpl,
  TransformControls as TransformControlsImpl,
} from 'three-stdlib';
import { clampScale3d } from '../primitives/primitiveGeometry';
import { findSceneItemById, isItemEffectivelyHidden, isItemEffectivelyLocked } from '../store/level3dGroupHelpers';
import { useLevel3dStore } from '../store/useLevel3dStore';
import {
  applyMultiPivotDelta,
  captureMultiDragSnapshots,
  computeCommonPivotCenter,
  type MultiDragItemSnapshot,
} from './multiTransformMath';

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
    if (target.scale.x !== sx || target.scale.y !== sy || target.scale.z !== sz) target.scale.set(sx, sy, sz);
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
  const multiSnapRef = useRef<MultiDragItemSnapshot[] | null>(null);
  const pivotStartPosRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const [pivotNode, setPivotNode] = useState<THREE.Group | null>(null);

  const cameraMode = useLevel3dStore((s) => s.cameraMode);
  const objects = useLevel3dStore((s) => s.objects);
  const lights = useLevel3dStore((s) => s.lights);
  const texts = useLevel3dStore((s) => s.texts);
  const groups = useLevel3dStore((s) => s.groups);
  const selectedIds = useLevel3dStore((s) => s.selectedIds);
  const activeTool = useLevel3dStore((s) => s.activeTool);
  const snapEnabled = useLevel3dStore((s) => s.snapEnabled);
  const stepScale = useLevel3dStore((s) => s.stepScale);
  const updateObjectLive = useLevel3dStore((s) => s.updateObjectLive);
  const commitObjectChange = useLevel3dStore((s) => s.commitObjectChange);
  const updateLightLive = useLevel3dStore((s) => s.updateLightLive);
  const commitLightChange = useLevel3dStore((s) => s.commitLightChange);
  const updateTextLive = useLevel3dStore((s) => s.updateTextLive);
  const commitTextChange = useLevel3dStore((s) => s.commitTextChange);
  const updateMultiTransformLive = useLevel3dStore((s) => s.updateMultiTransformLive);
  const commitMultiTransform = useLevel3dStore((s) => s.commitMultiTransform);

  void sceneRefRevision;

  const transformableIds = useMemo(() => {
    const valid: string[] = [];
    for (const id of selectedIds) {
      const found = findSceneItemById(id, objects, lights, texts);
      if (!found) continue;
      if (isItemEffectivelyHidden(found.item, groups) || isItemEffectivelyLocked(found.item, groups)) continue;
      valid.push(id);
    }
    return valid;
  }, [groups, lights, objects, selectedIds, texts]);

  const isMulti = transformableIds.length > 1;
  const singleId = transformableIds.length === 1 ? transformableIds[0]! : null;
  const singleRef = singleId ? findSceneItemById(singleId, objects, lights, texts) : null;
  const isSingleLight = singleRef?.kind === 'light';
  const isSingleText = singleRef?.kind === 'text';

  const targetObject = isMulti
    ? pivotNode
    : singleId
      ? (objectMapRef.current.get(singleId) ?? null)
      : null;

  const effectiveMode: 'translate' | 'rotate' | 'scale' =
    isSingleLight && activeTool === 'scale'
      ? 'translate'
      : activeTool === 'rotate'
        ? 'rotate'
        : activeTool === 'scale'
          ? 'scale'
          : 'translate';

  // Keep virtual pivot centered on bounding center whenever NOT actively dragging
  useEffect(() => {
    if (!isMulti || !pivotNode || isTransformingRef.current) return;
    const center = computeCommonPivotCenter(transformableIds, objectMapRef.current, objects, lights, texts);
    pivotNode.position.copy(center);
    pivotNode.rotation.set(0, 0, 0);
    pivotNode.scale.set(1, 1, 1);
    pivotNode.updateMatrixWorld(true);
  }, [isMulti, isTransformingRef, lights, objectMapRef, objects, pivotNode, sceneRefRevision, texts, transformableIds]);

  const showGizmo =
    cameraMode !== 'walk' &&
    activeTool !== 'select' &&
    activeTool !== 'morph' &&
    transformableIds.length > 0 &&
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
        if (isMulti && pivotNode) {
          pivotStartPosRef.current.copy(pivotNode.position);
          multiSnapRef.current = captureMultiDragSnapshots(transformableIds, st.objects, st.lights, st.texts);
          return;
        }
        if (singleId) {
          const found = findSceneItemById(singleId, st.objects, st.lights, st.texts);
          if (found?.kind === 'light') {
            beforeRef.current = { position: { ...found.item.position }, rotation: { ...found.item.rotation } };
          } else if (found?.kind === 'text') {
            beforeRef.current = { position: { ...found.item.position }, scale: { ...found.item.scale }, rotation: { ...found.item.rotation } };
          } else if (found?.kind === 'object') {
            beforeRef.current = { position: { ...found.item.position }, scale: { ...found.item.scale }, rotation: { ...found.item.rotation } };
          }
        }
      } else {
        isTransformingRef.current = false;
        lastTransformEndRef.current = performance.now();
        if (isMulti && pivotNode) {
          const snaps = multiSnapRef.current;
          multiSnapRef.current = null;
          if (snaps && snaps.length > 0) {
            const patches = applyMultiPivotDelta(effectiveMode, pivotStartPosRef.current, pivotNode, snaps, objectMapRef.current);
            commitMultiTransform(patches);
          }
          const st = useLevel3dStore.getState();
          const center = computeCommonPivotCenter(transformableIds, objectMapRef.current, st.objects, st.lights, st.texts);
          pivotNode.position.copy(center);
          pivotNode.rotation.set(0, 0, 0);
          pivotNode.scale.set(1, 1, 1);
          pivotNode.updateMatrixWorld(true);
          return;
        }
        const before = beforeRef.current;
        beforeRef.current = null;
        if (before && singleId && targetObject) {
          const after = readTransform(targetObject, !isSingleLight);
          if (isSingleLight) commitLightChange(singleId, before, after);
          else if (isSingleText) commitTextChange(singleId, before, after);
          else commitObjectChange(singleId, before, after);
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
    commitLightChange, commitMultiTransform, commitObjectChange, commitTextChange,
    effectiveMode, isMulti, isSingleLight, isSingleText, isTransformingRef,
    lastTransformEndRef, objectMapRef, orbitRef, pivotNode, showGizmo, singleId,
    targetObject, transformableIds,
  ]);

  return (
    <>
      {isMulti && <group ref={setPivotNode} name="__wb3d_multi_pivot__" />}
      {showGizmo && targetObject && (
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
            if (isMulti && pivotNode && multiSnapRef.current) {
              const patches = applyMultiPivotDelta(effectiveMode, pivotStartPosRef.current, pivotNode, multiSnapRef.current, objectMapRef.current);
              updateMultiTransformLive(patches);
              return;
            }
            if (!singleId) return;
            const next = readTransform(targetObject, !isSingleLight);
            if (isSingleLight) updateLightLive(singleId, next);
            else if (isSingleText) updateTextLive(singleId, next);
            else updateObjectLive(singleId, next);
          }}
        />
      )}
    </>
  );
}

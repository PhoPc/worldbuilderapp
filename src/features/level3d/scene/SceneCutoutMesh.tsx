import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  buildCarvedPrimitiveGeometry,
  buildCsgSignature,
  findIntersectingCutouts,
} from '../primitives/csgEngine';
import { clampScale3d, createPrimitiveGeometry } from '../primitives/primitiveGeometry';
import {
  buildCarvedSplineWallGeometry,
  buildSplineCsgSignature,
  findIntersectingCutoutsForSplineBox,
} from '../primitives/splineCsgEngine';
import type { PrimitiveKind, SceneObject3d, SceneSpline3d } from '../types';
import { disposeGeometryBvh } from './bvhSetup';

interface CutoutMeshVisualProps {
  object: SceneObject3d;
  kind: PrimitiveKind;
  isSelected: boolean;
  isWalkMode: boolean;
  accentColor: string;
  registerSceneNode: (id: string, node: THREE.Object3D | null) => void;
  onSelect: (id: string, shiftKey: boolean) => void;
}

export function CutoutMeshVisual({
  object,
  kind,
  isSelected,
  isWalkMode,
  accentColor,
  registerSceneNode,
  onSelect,
}: CutoutMeshVisualProps) {
  const geometry = useMemo(() => createPrimitiveGeometry(kind === 'terrain' ? 'cube' : kind, object.morph), [kind, object.morph]);
  const edgesGeometry = useMemo(() => new THREE.EdgesGeometry(geometry, 20), [geometry]);
  const fillMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: isSelected ? accentColor : '#ef4444',
        transparent: true,
        opacity: isSelected ? 0.22 : 0.12,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    [accentColor, isSelected],
  );
  const wireMat = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        color: isSelected ? accentColor : '#f59e0b',
        transparent: true,
        opacity: isSelected ? 1.0 : 0.82,
      }),
    [accentColor, isSelected],
  );

  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => edgesGeometry.dispose(), [edgesGeometry]);
  useEffect(() => () => fillMat.dispose(), [fillMat]);
  useEffect(() => () => wireMat.dispose(), [wireMat]);

  if (isWalkMode) return null;

  const sx = clampScale3d(object.scale.x);
  const sy = clampScale3d(object.scale.y);
  const sz = clampScale3d(object.scale.z);

  return (
    <mesh
      ref={(node) => registerSceneNode(object.id, node)}
      name={object.id}
      geometry={geometry}
      material={fillMat}
      userData={{ noCollision: true, isCutout: true }}
      position={[object.position.x, object.position.y, object.position.z]}
      rotation={[
        THREE.MathUtils.degToRad(object.rotation.x),
        THREE.MathUtils.degToRad(object.rotation.y),
        THREE.MathUtils.degToRad(object.rotation.z),
      ]}
      scale={[sx, sy, sz]}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(object.id, Boolean(event.shiftKey));
      }}
    >
      <lineSegments geometry={edgesGeometry} material={wireMat} scale={[1.003, 1.003, 1.003]} raycast={() => null} />
    </mesh>
  );
}

const CSG_DRAG_THROTTLE_MS = 85;

export function useCsgGeometry(
  object: SceneObject3d,
  baseGeometry: THREE.BufferGeometry,
  visibleCutouts: readonly SceneObject3d[],
  isDraggingTransform: boolean,
): { activeGeometry: THREE.BufferGeometry; isCarved: boolean } {
  const intersecting = useMemo(
    () => findIntersectingCutouts(object, visibleCutouts),
    [object, visibleCutouts],
  );
  const signature = useMemo(
    () => (intersecting.length > 0 ? buildCsgSignature(object, intersecting) : ''),
    [intersecting, object],
  );

  const [carvedGeo, setCarvedGeo] = useState<THREE.BufferGeometry | null>(null);
  const carvedRef = useRef<THREE.BufferGeometry | null>(null);
  const lastSigRef = useRef<string>('');
  const lastBuildTimeRef = useRef<number>(0);

  useEffect(() => {
    const clearCarved = () => {
      if (carvedRef.current) {
        disposeGeometryBvh(carvedRef.current);
        carvedRef.current.dispose();
        carvedRef.current = null;
      }
      lastSigRef.current = '';
      setCarvedGeo(null);
    };

    if (!signature || intersecting.length === 0) {
      if (carvedRef.current) clearCarved();
      return;
    }

    if (signature === lastSigRef.current && carvedRef.current) return;

    const runBuild = () => {
      const next = buildCarvedPrimitiveGeometry(object, intersecting);
      if (carvedRef.current) {
        disposeGeometryBvh(carvedRef.current);
        carvedRef.current.dispose();
      }
      carvedRef.current = next;
      lastSigRef.current = signature;
      lastBuildTimeRef.current = performance.now();
      setCarvedGeo(next);
    };

    const elapsed = performance.now() - lastBuildTimeRef.current;
    if (!isDraggingTransform || elapsed >= CSG_DRAG_THROTTLE_MS) {
      runBuild();
      return;
    }

    const timer = window.setTimeout(runBuild, CSG_DRAG_THROTTLE_MS - elapsed);
    return () => window.clearTimeout(timer);
  }, [intersecting, isDraggingTransform, object, signature]);

  useEffect(() => {
    return () => {
      if (carvedRef.current) {
        disposeGeometryBvh(carvedRef.current);
        carvedRef.current.dispose();
        carvedRef.current = null;
      }
    };
  }, []);

  return carvedGeo ? { activeGeometry: carvedGeo, isCarved: true } : { activeGeometry: baseGeometry, isCarved: false };
}

export function useSplineCsgGeometry(
  spline: SceneSpline3d,
  baseGeometry: THREE.BufferGeometry,
  visibleCutouts: readonly SceneObject3d[],
  isDraggingTransform: boolean,
): { activeGeometry: THREE.BufferGeometry; isCarved: boolean } {
  const baseRevRef = useRef(0);
  const prevBaseRef = useRef<THREE.BufferGeometry | null>(null);
  if (prevBaseRef.current !== baseGeometry) {
    prevBaseRef.current = baseGeometry;
    baseRevRef.current += 1;
  }
  const baseRev = baseRevRef.current;

  const intersecting = useMemo(
    () => (spline.mode === 'wall' ? findIntersectingCutoutsForSplineBox(baseGeometry.boundingBox, visibleCutouts) : []),
    [baseGeometry.boundingBox, spline.mode, visibleCutouts],
  );
  const signature = useMemo(
    () => (intersecting.length > 0 ? buildSplineCsgSignature(spline, baseRev, intersecting) : ''),
    [baseRev, intersecting, spline],
  );

  const [carvedGeo, setCarvedGeo] = useState<THREE.BufferGeometry | null>(null);
  const carvedRef = useRef<THREE.BufferGeometry | null>(null);
  const lastSigRef = useRef<string>('');
  const lastBuildTimeRef = useRef<number>(0);

  useEffect(() => {
    const clearCarved = () => {
      if (carvedRef.current) {
        disposeGeometryBvh(carvedRef.current);
        carvedRef.current.dispose();
        carvedRef.current = null;
      }
      lastSigRef.current = '';
      setCarvedGeo(null);
    };

    if (!signature || intersecting.length === 0 || spline.mode !== 'wall') {
      if (carvedRef.current) clearCarved();
      return;
    }

    if (signature === lastSigRef.current && carvedRef.current) return;

    const runBuild = () => {
      const next = buildCarvedSplineWallGeometry(baseGeometry, spline, intersecting);
      if (carvedRef.current) {
        disposeGeometryBvh(carvedRef.current);
        carvedRef.current.dispose();
      }
      carvedRef.current = next;
      lastSigRef.current = signature;
      lastBuildTimeRef.current = performance.now();
      setCarvedGeo(next);
    };

    const elapsed = performance.now() - lastBuildTimeRef.current;
    if (!isDraggingTransform || elapsed >= CSG_DRAG_THROTTLE_MS) {
      runBuild();
      return;
    }

    const timer = window.setTimeout(runBuild, CSG_DRAG_THROTTLE_MS - elapsed);
    return () => window.clearTimeout(timer);
  }, [baseGeometry, intersecting, isDraggingTransform, signature, spline]);

  useEffect(() => {
    return () => {
      if (carvedRef.current) {
        disposeGeometryBvh(carvedRef.current);
        carvedRef.current.dispose();
        carvedRef.current = null;
      }
    };
  }, []);

  return carvedGeo ? { activeGeometry: carvedGeo, isCarved: true } : { activeGeometry: baseGeometry, isCarved: false };
}

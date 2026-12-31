import { useEffect, useMemo, useRef, useState } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useTranslation } from '../../../shared/i18n';
import { useLevel3dStore } from '../store/useLevel3dStore';
import type { GroundRaycastHandle } from '../scene/SceneRig';

interface SplineToolControllerProps {
  raycastRef: React.MutableRefObject<GroundRaycastHandle | null>;
}

const CLICK_DRAG_THRESHOLD_PX = 5;

export function SplineToolController({ raycastRef }: SplineToolControllerProps) {
  const { gl } = useThree();
  const { t } = useTranslation();

  const activeTool = useLevel3dStore((s) => s.activeTool);
  const cameraMode = useLevel3dStore((s) => s.cameraMode);
  const splineDrawMode = useLevel3dStore((s) => s.splineDrawMode);
  const splineDraftPoints = useLevel3dStore((s) => s.splineDraftPoints);
  const snapEnabled = useLevel3dStore((s) => s.snapEnabled);
  const stepScale = useLevel3dStore((s) => s.stepScale);
  const addSplineDraftPoint = useLevel3dStore((s) => s.addSplineDraftPoint);
  const finishSplineDraft = useLevel3dStore((s) => s.finishSplineDraft);
  const cancelSplineDraft = useLevel3dStore((s) => s.cancelSplineDraft);

  const [hoverPoint, setHoverPoint] = useState<THREE.Vector3 | null>(null);
  const downRef = useRef<{ x: number; y: number; button: number } | null>(null);
  const enabled = activeTool === 'spline' && cameraMode !== 'walk';

  const modeLabel =
    splineDrawMode === 'road'
      ? t('spline.modeRoad')
      : splineDrawMode === 'wall'
        ? t('spline.modeWall')
        : t('spline.modeFence');

  useEffect(() => {
    if (!enabled) {
      setHoverPoint(null);
      return;
    }
    const dom = gl.domElement;
    const snap = (v: number) => (snapEnabled ? Math.round(v / stepScale) * stepScale : v);

    const resolveHit = (clientX: number, clientY: number) => {
      const hit =
        raycastRef.current?.raycastSurface(clientX, clientY) ??
        raycastRef.current?.projectToGround(clientX, clientY) ??
        null;
      if (!hit) return null;
      return new THREE.Vector3(snap(hit.x), hit.y, snap(hit.z));
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0 && event.button !== 2) return;
      downRef.current = { x: event.clientX, y: event.clientY, button: event.button };
    };

    const onPointerMove = (event: PointerEvent) => {
      const pt = resolveHit(event.clientX, event.clientY);
      setHoverPoint(pt);
    };

    const onPointerUp = (event: PointerEvent) => {
      const start = downRef.current;
      downRef.current = null;
      if (!start || start.button !== event.button) return;
      // Camera orbit / pan drags (> 5px) must never place a point or finish drawing
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) >= CLICK_DRAG_THRESHOLD_PX) {
        return;
      }
      if (event.button === 0) {
        const pt = resolveHit(event.clientX, event.clientY);
        if (pt) addSplineDraftPoint({ x: pt.x, y: pt.y, z: pt.z });
      } else if (event.button === 2) {
        if (useLevel3dStore.getState().splineDraftPoints.length >= 2) {
          finishSplineDraft(modeLabel);
        } else {
          cancelSplineDraft();
        }
      }
    };

    const onContextMenu = (event: MouseEvent) => {
      if (enabled) event.preventDefault();
    };

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('contextmenu', onContextMenu);
    return () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('contextmenu', onContextMenu);
    };
  }, [addSplineDraftPoint, cancelSplineDraft, enabled, finishSplineDraft, gl, modeLabel, raycastRef, snapEnabled, stepScale]);

  const previewLineGeo = useMemo(() => {
    const pts = splineDraftPoints.map((p) => new THREE.Vector3(p.x, p.y + 0.08, p.z));
    if (hoverPoint && pts.length > 0) {
      pts.push(new THREE.Vector3(hoverPoint.x, hoverPoint.y + 0.08, hoverPoint.z));
    }
    const geo = new THREE.BufferGeometry();
    if (pts.length >= 2) geo.setFromPoints(pts);
    return geo;
  }, [hoverPoint, splineDraftPoints]);

  const lineMat = useMemo(() => new THREE.LineBasicMaterial({ color: '#f59e0b' }), []);
  const previewLine = useMemo(() => new THREE.Line(previewLineGeo, lineMat), [lineMat, previewLineGeo]);
  const markerGeo = useMemo(() => new THREE.SphereGeometry(0.14, 12, 10), []);
  const markerMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#f59e0b' }), []);
  const hoverRingGeo = useMemo(() => {
    const g = new THREE.RingGeometry(0.18, 0.28, 24);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  const hoverRingMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#f59e0b', side: THREE.DoubleSide }), []);

  useEffect(() => () => previewLineGeo.dispose(), [previewLineGeo]);
  useEffect(() => () => lineMat.dispose(), [lineMat]);
  useEffect(() => () => markerGeo.dispose(), [markerGeo]);
  useEffect(() => () => markerMat.dispose(), [markerMat]);
  useEffect(() => () => hoverRingGeo.dispose(), [hoverRingGeo]);
  useEffect(() => () => hoverRingMat.dispose(), [hoverRingMat]);

  if (!enabled) return null;

  return (
    <group name="__wb3d_spline_preview__">
      {splineDraftPoints.length > 0 && (
        <primitive object={previewLine} raycast={() => null} />
      )}
      {splineDraftPoints.map((p, idx) => (
        <mesh key={idx} position={[p.x, p.y + 0.1, p.z]} geometry={markerGeo} material={markerMat} raycast={() => null} />
      ))}
      {hoverPoint && (
        <mesh position={[hoverPoint.x, hoverPoint.y + 0.06, hoverPoint.z]} geometry={hoverRingGeo} material={hoverRingMat} raycast={() => null} />
      )}
    </group>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useTranslation } from '../../../shared/i18n';
import type { GroundRaycastHandle } from '../scene/SceneRig';
import { useLevel3dStore } from '../store/useLevel3dStore';
import { MARKER_DEFAULT_COLORS } from './markerTypes';

interface MarkerToolControllerProps {
  raycastRef: React.MutableRefObject<GroundRaycastHandle | null>;
}

const CLICK_DRAG_THRESHOLD_PX = 5;
const NOOP_RAYCAST = () => null;

export function MarkerToolController({ raycastRef }: MarkerToolControllerProps) {
  const { gl } = useThree();
  const { t } = useTranslation();

  const activeTool = useLevel3dStore((s) => s.activeTool);
  const cameraMode = useLevel3dStore((s) => s.cameraMode);
  const markerDrawMode = useLevel3dStore((s) => s.markerDrawMode);
  const markerDraftPoints = useLevel3dStore((s) => s.markerDraftPoints);
  const snapEnabled = useLevel3dStore((s) => s.snapEnabled);
  const stepScale = useLevel3dStore((s) => s.stepScale);
  const addMarkerDraftPoint = useLevel3dStore((s) => s.addMarkerDraftPoint);
  const finishMarkerDraft = useLevel3dStore((s) => s.finishMarkerDraft);
  const cancelMarkerDraft = useLevel3dStore((s) => s.cancelMarkerDraft);

  const [hoverPoint, setHoverPoint] = useState<THREE.Vector3 | null>(null);
  const downRef = useRef<{ x: number; y: number; button: number } | null>(null);
  const enabled = activeTool === 'marker' && cameraMode !== 'walk';

  const modeColor = markerDrawMode === 'cover' ? MARKER_DEFAULT_COLORS.cover : MARKER_DEFAULT_COLORS.patrol;
  const modeLabel = markerDrawMode === 'cover' ? t('markers.coverLine') : t('markers.patrolPath');

  useEffect(() => {
    if (!enabled) {
      setHoverPoint(null);
      return;
    }
    const dom = gl.domElement;
    const snap = (v: number) => (snapEnabled ? Math.round(v / stepScale) * stepScale : v);

    const resolveHit = (clientX: number, clientY: number) => {
      // raycastSurface ONLY tests solid non-cutout SceneObject3d meshes and ground plane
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
      setHoverPoint(resolveHit(event.clientX, event.clientY));
    };

    const onPointerUp = (event: PointerEvent) => {
      const start = downRef.current;
      downRef.current = null;
      if (!start || start.button !== event.button) return;
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) >= CLICK_DRAG_THRESHOLD_PX) {
        return;
      }
      if (event.button === 0) {
        const pt = resolveHit(event.clientX, event.clientY);
        if (pt) addMarkerDraftPoint({ x: pt.x, y: pt.y, z: pt.z });
      } else if (event.button === 2) {
        if (useLevel3dStore.getState().markerDraftPoints.length >= 2) {
          finishMarkerDraft(modeLabel);
        } else {
          cancelMarkerDraft();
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
  }, [addMarkerDraftPoint, cancelMarkerDraft, enabled, finishMarkerDraft, gl, modeLabel, raycastRef, snapEnabled, stepScale]);

  const previewLineGeo = useMemo(() => {
    const pts = markerDraftPoints.map((p) => new THREE.Vector3(p.x, p.y + 0.14, p.z));
    if (hoverPoint && pts.length > 0) {
      pts.push(new THREE.Vector3(hoverPoint.x, hoverPoint.y + 0.14, hoverPoint.z));
    }
    const geo = new THREE.BufferGeometry();
    if (pts.length >= 2) geo.setFromPoints(pts);
    return geo;
  }, [hoverPoint, markerDraftPoints]);

  const lineMat = useMemo(() => new THREE.LineBasicMaterial({ color: modeColor }), [modeColor]);
  const previewLine = useMemo(() => new THREE.Line(previewLineGeo, lineMat), [lineMat, previewLineGeo]);
  const pointGeo = useMemo(() => new THREE.SphereGeometry(0.14, 12, 10), []);
  const pointMat = useMemo(() => new THREE.MeshBasicMaterial({ color: modeColor }), [modeColor]);
  const hoverRingGeo = useMemo(() => {
    const g = new THREE.RingGeometry(0.18, 0.28, 24);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  const hoverRingMat = useMemo(() => new THREE.MeshBasicMaterial({ color: modeColor, side: THREE.DoubleSide }), [modeColor]);

  useEffect(() => () => previewLineGeo.dispose(), [previewLineGeo]);
  useEffect(() => () => lineMat.dispose(), [lineMat]);
  useEffect(() => () => pointGeo.dispose(), [pointGeo]);
  useEffect(() => () => pointMat.dispose(), [pointMat]);
  useEffect(() => () => hoverRingGeo.dispose(), [hoverRingGeo]);
  useEffect(() => () => hoverRingMat.dispose(), [hoverRingMat]);

  if (!enabled) return null;

  return (
    <group name="__wb3d_marker_preview__" userData={{ isMarker: true, noCollision: true }}>
      {markerDraftPoints.length > 0 && (
        <primitive object={previewLine} raycast={NOOP_RAYCAST} />
      )}
      {markerDraftPoints.map((p, idx) => (
        <mesh key={idx} position={[p.x, p.y + 0.14, p.z]} geometry={pointGeo} material={pointMat} raycast={NOOP_RAYCAST} />
      ))}
      {hoverPoint && (
        <mesh position={[hoverPoint.x, hoverPoint.y + 0.06, hoverPoint.z]} geometry={hoverRingGeo} material={hoverRingMat} raycast={NOOP_RAYCAST} />
      )}
    </group>
  );
}

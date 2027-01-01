import { useEffect, useMemo, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { GroundRaycastHandle } from '../scene/SceneRig';
import { useLevel3dStore } from '../store/useLevel3dStore';

interface RulerToolControllerProps {
  raycastRef: React.MutableRefObject<GroundRaycastHandle | null>;
}

const CLICK_DRAG_THRESHOLD_PX = 5;
const NOOP_RAYCAST = () => null;
const RULER_COLOR = '#f59e0b';
const GUIDE_XZ_COLOR = '#38bdf8';
const GUIDE_Y_COLOR = '#22c55e';

export function RulerToolController({ raycastRef }: RulerToolControllerProps) {
  const { gl } = useThree();
  const activeTool = useLevel3dStore((s) => s.activeTool);
  const cameraMode = useLevel3dStore((s) => s.cameraMode);
  const rulerPoints = useLevel3dStore((s) => s.rulerPoints);
  const rulerHoverPoint = useLevel3dStore((s) => s.rulerHoverPoint);
  const snapEnabled = useLevel3dStore((s) => s.snapEnabled);
  const stepScale = useLevel3dStore((s) => s.stepScale);
  const addRulerPoint = useLevel3dStore((s) => s.addRulerPoint);
  const setRulerHoverPoint = useLevel3dStore((s) => s.setRulerHoverPoint);
  const clearRulerPoints = useLevel3dStore((s) => s.clearRulerPoints);
  const setActiveTool = useLevel3dStore((s) => s.setActiveTool);

  const downRef = useRef<{ x: number; y: number; button: number } | null>(null);
  const enabled = activeTool === 'ruler' && cameraMode !== 'walk';

  useEffect(() => {
    if (!enabled) return;
    const dom = gl.domElement;
    const snap = (v: number) => (snapEnabled ? Math.round(v / stepScale) * stepScale : v);

    const resolveHit = (clientX: number, clientY: number) => {
      // raycastSurface ONLY tests solid non-cutout objects and ground plane
      const hit =
        raycastRef.current?.raycastSurface(clientX, clientY) ??
        raycastRef.current?.projectToGround(clientX, clientY) ??
        null;
      if (!hit) return null;
      return { x: snap(hit.x), y: hit.y, z: snap(hit.z) };
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0 && event.button !== 2) return;
      downRef.current = { x: event.clientX, y: event.clientY, button: event.button };
    };

    const onPointerMove = (event: PointerEvent) => {
      setRulerHoverPoint(resolveHit(event.clientX, event.clientY));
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
        if (pt) addRulerPoint(pt);
      } else if (event.button === 2) {
        if (useLevel3dStore.getState().rulerPoints.length > 0) {
          clearRulerPoints();
        } else {
          setActiveTool('select');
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
  }, [addRulerPoint, clearRulerPoints, enabled, gl, raycastRef, setActiveTool, setRulerHoverPoint, snapEnabled, stepScale]);

  const chainLineGeo = useMemo(() => {
    const pts = rulerPoints.map((p) => new THREE.Vector3(p.x, p.y + 0.04, p.z));
    if (rulerHoverPoint && pts.length > 0) {
      pts.push(new THREE.Vector3(rulerHoverPoint.x, rulerHoverPoint.y + 0.04, rulerHoverPoint.z));
    }
    const g = new THREE.BufferGeometry();
    if (pts.length >= 2) g.setFromPoints(pts);
    return g;
  }, [rulerHoverPoint, rulerPoints]);

  const guideLines = useMemo(() => {
    const xzGeo = new THREE.BufferGeometry();
    const yGeo = new THREE.BufferGeometry();
    const activeEnd = rulerHoverPoint ?? (rulerPoints.length >= 2 ? rulerPoints[rulerPoints.length - 1] : null);
    const activeStart =
      rulerPoints.length >= 1
        ? (rulerHoverPoint ? rulerPoints[rulerPoints.length - 1]! : rulerPoints[rulerPoints.length - 2]!)
        : null;
    if (activeStart && activeEnd && Math.abs(activeEnd.y - activeStart.y) > 0.02) {
      const corner = new THREE.Vector3(activeEnd.x, activeStart.y + 0.04, activeEnd.z);
      xzGeo.setFromPoints([new THREE.Vector3(activeStart.x, activeStart.y + 0.04, activeStart.z), corner]);
      yGeo.setFromPoints([corner, new THREE.Vector3(activeEnd.x, activeEnd.y + 0.04, activeEnd.z)]);
    }
    return { xzGeo, yGeo };
  }, [rulerHoverPoint, rulerPoints]);

  const chainMat = useMemo(() => new THREE.LineBasicMaterial({ color: RULER_COLOR, depthTest: false }), []);
  const xzMat = useMemo(() => new THREE.LineBasicMaterial({ color: GUIDE_XZ_COLOR, depthTest: false, transparent: true, opacity: 0.78 }), []);
  const yMat = useMemo(() => new THREE.LineBasicMaterial({ color: GUIDE_Y_COLOR, depthTest: false, transparent: true, opacity: 0.85 }), []);
  const chainLine = useMemo(() => new THREE.Line(chainLineGeo, chainMat), [chainLineGeo, chainMat]);
  const xzLine = useMemo(() => new THREE.Line(guideLines.xzGeo, xzMat), [guideLines.xzGeo, xzMat]);
  const yLine = useMemo(() => new THREE.Line(guideLines.yGeo, yMat), [guideLines.yGeo, yMat]);
  const pinGeo = useMemo(() => new THREE.SphereGeometry(0.11, 10, 8), []);
  const pinMat = useMemo(() => new THREE.MeshBasicMaterial({ color: RULER_COLOR, depthTest: false }), []);
  const hoverRingGeo = useMemo(() => {
    const g = new THREE.RingGeometry(0.14, 0.22, 20);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  const hoverRingMat = useMemo(() => new THREE.MeshBasicMaterial({ color: RULER_COLOR, side: THREE.DoubleSide, depthTest: false }), []);

  useEffect(() => () => chainLineGeo.dispose(), [chainLineGeo]);
  useEffect(() => () => { guideLines.xzGeo.dispose(); guideLines.yGeo.dispose(); }, [guideLines]);
  useEffect(() => () => { chainMat.dispose(); xzMat.dispose(); yMat.dispose(); pinGeo.dispose(); pinMat.dispose(); hoverRingGeo.dispose(); hoverRingMat.dispose(); }, [chainMat, hoverRingGeo, hoverRingMat, pinGeo, pinMat, xzMat, yMat]);

  if (!enabled) return null;

  return (
    <group name="__wb3d_ruler_overlay__" userData={{ isMarker: true, noCollision: true }}>
      {chainLineGeo.getAttribute('position') && (
        <primitive object={chainLine} renderOrder={999} raycast={NOOP_RAYCAST} />
      )}
      {guideLines.xzGeo.getAttribute('position') && (
        <primitive object={xzLine} renderOrder={998} raycast={NOOP_RAYCAST} />
      )}
      {guideLines.yGeo.getAttribute('position') && (
        <primitive object={yLine} renderOrder={998} raycast={NOOP_RAYCAST} />
      )}
      {rulerPoints.map((p, idx) => (
        <mesh key={idx} position={[p.x, p.y + 0.06, p.z]} geometry={pinGeo} material={pinMat} renderOrder={1000} raycast={NOOP_RAYCAST} />
      ))}
      {rulerHoverPoint && (
        <mesh position={[rulerHoverPoint.x, rulerHoverPoint.y + 0.05, rulerHoverPoint.z]} geometry={hoverRingGeo} material={hoverRingMat} renderOrder={1000} raycast={NOOP_RAYCAST} />
      )}
    </group>
  );
}

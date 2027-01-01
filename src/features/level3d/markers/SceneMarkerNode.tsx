import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import {
  buildCoverCurtainGeometry,
  buildCoverTopEdgeGeometry,
  buildPatrolTimeline,
  computeCoverSideArrows,
  computePatrolSegmentArrows,
  samplePatrolTimeline,
} from './markerGeometry';
import { makeMarkerBadgeTexture, makeMarkerLabelTexture } from './markerLabelTextures';
import { COVER_HEIGHT_METERS, type CoverMarker3d, type PatrolMarker3d, type SceneMarker3d, type SpawnMarker3d, type TriggerMarker3d } from './markerTypes';

interface SceneMarkerNodeProps {
  marker: SceneMarker3d;
  isSelected: boolean;
  isLocked: boolean;
  isWalkMode: boolean;
  isPreviewing: boolean;
  disableRaycast: boolean;
  selectedPointIndex: number | null;
  accentColor: string;
  registerSceneNode: (id: string, node: THREE.Object3D | null) => void;
  onSelect: (id: string, shiftKey: boolean) => void;
  onSelectPoint: (markerId: string, pointIndex: number) => void;
}

const NOOP_RAYCAST = () => null;
const tmpPos = new THREE.Vector3();
const tmpDir = new THREE.Vector3();

function SpawnMarkerVisual({
  marker, isSelected, accentColor, raycastFn, userData, registerSceneNode, onClick,
}: {
  marker: SpawnMarker3d; isSelected: boolean; accentColor: string;
  raycastFn: (() => null) | undefined; userData: Record<string, unknown>;
  registerSceneNode: (id: string, node: THREE.Object3D | null) => void;
  onClick: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const tint = isSelected ? accentColor : marker.color;
  return (
    <group
      ref={(node) => registerSceneNode(marker.id, node)}
      name={marker.id}
      position={[marker.position.x, marker.position.y, marker.position.z]}
      rotation={[0, THREE.MathUtils.degToRad(marker.rotationY), 0]}
      userData={userData}
    >
      {/* 1.8m humanoid silhouette: torso capsule (1.3m) + head sphere */}
      <mesh position={[0, 0.85, 0]} userData={userData} raycast={raycastFn} onClick={onClick}>
        <capsuleGeometry args={[0.28, 0.82, 8, 14]} />
        <meshBasicMaterial color={marker.color} transparent opacity={0.42} depthWrite={false} />
      </mesh>
      <mesh position={[0, 1.58, 0]} userData={userData} raycast={raycastFn} onClick={onClick}>
        <sphereGeometry args={[0.21, 14, 12]} />
        <meshBasicMaterial color={marker.color} transparent opacity={0.58} depthWrite={false} />
      </mesh>
      {/* Ground ring */}
      <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} userData={userData} raycast={raycastFn} onClick={onClick}>
        <ringGeometry args={[0.45, 0.62, 28]} />
        <meshBasicMaterial color={tint} side={THREE.DoubleSide} transparent opacity={0.85} depthWrite={false} />
      </mesh>
      {/* Facing direction arrow (+Z) */}
      <mesh position={[0, 0.06, 0.72]} rotation={[Math.PI / 2, 0, 0]} userData={userData} raycast={NOOP_RAYCAST}>
        <cylinderGeometry args={[0.045, 0.045, 0.45, 8]} />
        <meshBasicMaterial color={tint} />
      </mesh>
      <mesh position={[0, 0.06, 1.06]} rotation={[Math.PI / 2, 0, 0]} userData={userData} raycast={NOOP_RAYCAST}>
        <coneGeometry args={[0.14, 0.34, 12]} />
        <meshBasicMaterial color={tint} />
      </mesh>
    </group>
  );
}

function TriggerMarkerVisual({
  marker, isSelected, accentColor, raycastFn, userData, registerSceneNode, onClick,
}: {
  marker: TriggerMarker3d; isSelected: boolean; accentColor: string;
  raycastFn: (() => null) | undefined; userData: Record<string, unknown>;
  registerSceneNode: (id: string, node: THREE.Object3D | null) => void;
  onClick: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const boxGeo = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const edgesGeo = useMemo(() => new THREE.EdgesGeometry(boxGeo), [boxGeo]);
  const labelTex = useMemo(() => makeMarkerLabelTexture(marker.eventTag || marker.tag || 'TRG', marker.color), [marker.color, marker.eventTag, marker.tag]);
  useEffect(() => () => { boxGeo.dispose(); edgesGeo.dispose(); }, [boxGeo, edgesGeo]);
  useEffect(() => () => labelTex.dispose(), [labelTex]);

  return (
    <group
      ref={(node) => registerSceneNode(marker.id, node)}
      name={marker.id}
      position={[marker.position.x, marker.position.y, marker.position.z]}
      rotation={[THREE.MathUtils.degToRad(marker.rotation.x), THREE.MathUtils.degToRad(marker.rotation.y), THREE.MathUtils.degToRad(marker.rotation.z)]}
      scale={[marker.scale.x, marker.scale.y, marker.scale.z]}
      userData={userData}
    >
      <mesh geometry={boxGeo} userData={userData} raycast={raycastFn} onClick={onClick}>
        <meshBasicMaterial color={marker.color} transparent opacity={isSelected ? 0.24 : 0.14} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <lineSegments geometry={edgesGeo} userData={userData} raycast={NOOP_RAYCAST}>
        <lineBasicMaterial color={isSelected ? accentColor : marker.color} />
      </lineSegments>
      <sprite scale={[1.65 / Math.max(0.2, marker.scale.x), 0.55 / Math.max(0.2, marker.scale.y), 1]} userData={userData} raycast={NOOP_RAYCAST}>
        <spriteMaterial map={labelTex} transparent depthWrite={false} />
      </sprite>
    </group>
  );
}

function CoverMarkerVisual({
  marker, isSelected, isLocked, selectedPointIndex, accentColor, raycastFn, userData, registerSceneNode, onClick, onSelectPoint,
}: {
  marker: CoverMarker3d; isSelected: boolean; isLocked: boolean; selectedPointIndex: number | null; accentColor: string;
  raycastFn: (() => null) | undefined; userData: Record<string, unknown>;
  registerSceneNode: (id: string, node: THREE.Object3D | null) => void;
  onClick: (e: ThreeEvent<MouseEvent>) => void;
  onSelectPoint: (markerId: string, pointIndex: number) => void;
}) {
  const h = COVER_HEIGHT_METERS[marker.coverHeight];
  const curtainGeo = useMemo(() => buildCoverCurtainGeometry(marker.points, h), [marker.points, h]);
  const topEdgeGeo = useMemo(() => buildCoverTopEdgeGeometry(marker.points, h), [marker.points, h]);
  const lineMat = useMemo(() => new THREE.LineBasicMaterial({ color: isSelected ? accentColor : marker.color }), [accentColor, isSelected, marker.color]);
  const topEdge = useMemo(() => new THREE.Line(topEdgeGeo, lineMat), [lineMat, topEdgeGeo]);
  const arrows = useMemo(() => computeCoverSideArrows(marker.points, marker.side, h), [marker.points, marker.side, h]);
  useEffect(() => () => curtainGeo.dispose(), [curtainGeo]);
  useEffect(() => () => { topEdgeGeo.dispose(); lineMat.dispose(); }, [lineMat, topEdgeGeo]);

  return (
    <group ref={(node) => registerSceneNode(marker.id, node)} name={marker.id} userData={userData}>
      <mesh geometry={curtainGeo} userData={userData} raycast={raycastFn} onClick={onClick}>
        <meshBasicMaterial color={marker.color} transparent opacity={isSelected ? 0.36 : 0.24} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <primitive object={topEdge} userData={userData} raycast={NOOP_RAYCAST} />
      {arrows.map((ar, idx) => (
        <mesh key={idx} position={[ar.x, ar.y, ar.z]} rotation={[Math.PI / 2, 0, -ar.rotY]} userData={userData} raycast={NOOP_RAYCAST}>
          <coneGeometry args={[0.11, 0.24, 8]} />
          <meshBasicMaterial color={isSelected ? accentColor : marker.color} />
        </mesh>
      ))}
      {isSelected && !isLocked && marker.points.map((pt, idx) => (
        <group
          key={idx}
          ref={(node) => registerSceneNode(`marker-pt:${marker.id}:${idx}`, node)}
          position={[pt.x, pt.y + 0.16, pt.z]}
          userData={userData}
          onClick={(e) => { e.stopPropagation(); onSelectPoint(marker.id, idx); }}
        >
          <mesh userData={userData} raycast={raycastFn}>
            <sphereGeometry args={[0.19, 12, 10]} />
            <meshBasicMaterial color={selectedPointIndex === idx ? accentColor : '#f8fafc'} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function PatrolPreviewRunner({ marker, userData }: { marker: PatrolMarker3d; userData: Record<string, unknown> }) {
  const runnerRef = useRef<THREE.Group | null>(null);
  const elapsedRef = useRef(0);
  const timeline = useMemo(
    () => buildPatrolTimeline(marker.points, marker.closed, marker.moveSpeed, marker.waitSeconds),
    [marker.closed, marker.moveSpeed, marker.points, marker.waitSeconds],
  );
  useEffect(() => { elapsedRef.current = 0; }, [timeline]);
  useFrame((_, delta) => {
    const node = runnerRef.current;
    if (!node) return;
    elapsedRef.current += Math.min(0.05, delta);
    samplePatrolTimeline(timeline, elapsedRef.current, tmpPos, tmpDir);
    node.position.set(tmpPos.x, tmpPos.y + 0.36, tmpPos.z);
    node.rotation.y = Math.atan2(tmpDir.x, tmpDir.z);
  });
  return (
    <group ref={runnerRef} userData={userData}>
      <mesh userData={userData} raycast={NOOP_RAYCAST}>
        <sphereGeometry args={[0.24, 14, 12]} />
        <meshBasicMaterial color="#fef08a" />
      </mesh>
      <mesh position={[0, 0, 0.34]} rotation={[Math.PI / 2, 0, 0]} userData={userData} raycast={NOOP_RAYCAST}>
        <coneGeometry args={[0.12, 0.28, 10]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
    </group>
  );
}

function PatrolMarkerVisual({
  marker, isSelected, isLocked, isPreviewing, selectedPointIndex, accentColor, raycastFn, userData, registerSceneNode, onClick, onSelectPoint,
}: {
  marker: PatrolMarker3d; isSelected: boolean; isLocked: boolean; isPreviewing: boolean; selectedPointIndex: number | null; accentColor: string;
  raycastFn: (() => null) | undefined; userData: Record<string, unknown>;
  registerSceneNode: (id: string, node: THREE.Object3D | null) => void;
  onClick: (e: ThreeEvent<MouseEvent>) => void;
  onSelectPoint: (markerId: string, pointIndex: number) => void;
}) {
  const lineGeo = useMemo(() => {
    const pts = marker.points.map((p) => new THREE.Vector3(p.x, p.y + 0.32, p.z));
    if (marker.closed && pts.length > 2) pts.push(pts[0]!.clone());
    const g = new THREE.BufferGeometry();
    if (pts.length >= 2) g.setFromPoints(pts);
    return g;
  }, [marker.closed, marker.points]);
  const lineMat = useMemo(() => new THREE.LineBasicMaterial({ color: isSelected ? accentColor : marker.color }), [accentColor, isSelected, marker.color]);
  const lineObj = useMemo(() => new THREE.Line(lineGeo, lineMat), [lineGeo, lineMat]);
  const arrows = useMemo(() => computePatrolSegmentArrows(marker.points, marker.closed), [marker.closed, marker.points]);
  const badges = useMemo(() => marker.points.map((_, i) => makeMarkerBadgeTexture(i + 1, marker.color)), [marker.color, marker.points]);
  useEffect(() => () => { lineGeo.dispose(); lineMat.dispose(); }, [lineGeo, lineMat]);
  useEffect(() => () => { for (const b of badges) b.dispose(); }, [badges]);

  return (
    <group ref={(node) => registerSceneNode(marker.id, node)} name={marker.id} userData={userData}>
      <primitive object={lineObj} userData={userData} raycast={NOOP_RAYCAST} />
      {arrows.map((ar, idx) => (
        <mesh key={idx} position={[ar.x, ar.y, ar.z]} rotation={[Math.PI / 2, 0, -ar.rotY]} userData={userData} raycast={NOOP_RAYCAST}>
          <coneGeometry args={[0.12, 0.28, 10]} />
          <meshBasicMaterial color={isSelected ? accentColor : marker.color} />
        </mesh>
      ))}
      {marker.points.map((pt, idx) => {
        const active = isSelected && selectedPointIndex === idx;
        return (
          <group
            key={idx}
            ref={(node) => registerSceneNode(`marker-pt:${marker.id}:${idx}`, node)}
            position={[pt.x, pt.y + 0.32, pt.z]}
            userData={userData}
            onClick={(e) => {
              e.stopPropagation();
              if (isSelected && !isLocked) onSelectPoint(marker.id, idx);
              else onClick(e);
            }}
          >
            <mesh userData={userData} raycast={raycastFn}>
              <sphereGeometry args={[active ? 0.24 : 0.18, 12, 10]} />
              <meshBasicMaterial color={active ? accentColor : marker.color} />
            </mesh>
            <sprite position={[0, 0.42, 0]} scale={[0.42, 0.42, 1]} userData={userData} raycast={NOOP_RAYCAST}>
              <spriteMaterial map={badges[idx]!} transparent depthWrite={false} />
            </sprite>
          </group>
        );
      })}
      {isPreviewing && marker.points.length >= 2 && <PatrolPreviewRunner marker={marker} userData={userData} />}
    </group>
  );
}

export const SceneMarkerNode = memo(function SceneMarkerNode({
  marker, isSelected, isLocked, isWalkMode, isPreviewing, disableRaycast, selectedPointIndex, accentColor, registerSceneNode, onSelect, onSelectPoint,
}: SceneMarkerNodeProps) {
  useEffect(() => {
    if (isWalkMode) registerSceneNode(marker.id, null);
  }, [isWalkMode, marker.id, registerSceneNode]);

  if (isWalkMode) return null;

  const userData = { isMarker: true, noCollision: true, id: marker.id, kind: 'marker', markerKind: marker.kind };
  const raycastFn = disableRaycast ? NOOP_RAYCAST : undefined;
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelect(marker.id, Boolean(e.shiftKey));
  };

  if (marker.kind === 'spawn') return <SpawnMarkerVisual marker={marker} isSelected={isSelected} accentColor={accentColor} raycastFn={raycastFn} userData={userData} registerSceneNode={registerSceneNode} onClick={onClick} />;
  if (marker.kind === 'trigger') return <TriggerMarkerVisual marker={marker} isSelected={isSelected} accentColor={accentColor} raycastFn={raycastFn} userData={userData} registerSceneNode={registerSceneNode} onClick={onClick} />;
  if (marker.kind === 'cover') return <CoverMarkerVisual marker={marker} isSelected={isSelected} isLocked={isLocked} selectedPointIndex={selectedPointIndex} accentColor={accentColor} raycastFn={raycastFn} userData={userData} registerSceneNode={registerSceneNode} onClick={onClick} onSelectPoint={onSelectPoint} />;
  return <PatrolMarkerVisual marker={marker} isSelected={isSelected} isLocked={isLocked} isPreviewing={isPreviewing} selectedPointIndex={selectedPointIndex} accentColor={accentColor} raycastFn={raycastFn} userData={userData} registerSceneNode={registerSceneNode} onClick={onClick} onSelectPoint={onSelectPoint} />;
});

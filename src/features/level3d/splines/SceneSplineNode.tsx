import { memo, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { disposeGeometryBvh } from '../scene/bvhSetup';
import { get3dTexture } from '../textures/texture3dRegistry';
import type { SceneObject3d, SceneSpline3d } from '../types';
import { buildSplineGeometry, sampleTerrainHeight } from './splineMeshEngine';

interface SceneSplineNodeProps {
  spline: SceneSpline3d;
  terrains: readonly SceneObject3d[];
  isSelected: boolean;
  isLocked: boolean;
  isWalkMode: boolean;
  selectedPointIndex: number | null;
  accentColor: string;
  registerSceneNode: (id: string, node: THREE.Object3D | null) => void;
  onSelect: (id: string, shiftKey: boolean) => void;
  onSelectPoint: (splineId: string, pointIndex: number) => void;
}

export const SceneSplineNode = memo(function SceneSplineNode({
  spline,
  terrains,
  isSelected,
  isLocked,
  isWalkMode,
  selectedPointIndex,
  accentColor,
  registerSceneNode,
  onSelect,
  onSelectPoint,
}: SceneSplineNodeProps) {
  // Include terrain height references so TerrainSculptController edits automatically re-conform splines
  const geometry = useMemo(
    () => buildSplineGeometry(spline, terrains),
    [spline, terrains],
  );

  const edgesGeo = useMemo(() => {
    if (!isSelected || isWalkMode || spline.mode === 'road') return null;
    return new THREE.EdgesGeometry(geometry, 32);
  }, [geometry, isSelected, isWalkMode, spline.mode]);

  const material = useMemo(() => {
    const isRoad = spline.mode === 'road';
    return new THREE.MeshStandardMaterial({
      color: spline.color,
      roughness: isRoad ? 0.94 : 0.85,
      metalness: 0.04,
      side: isRoad ? THREE.DoubleSide : THREE.FrontSide,
      polygonOffset: isRoad,
      polygonOffsetFactor: isRoad ? -2 : 0,
      polygonOffsetUnits: isRoad ? -2 : 0,
    });
  }, [spline.mode, spline.color]);

  const outlineMat = useMemo(() => new THREE.LineBasicMaterial({ color: accentColor }), [accentColor]);
  const handleGeo = useMemo(() => new THREE.SphereGeometry(0.18, 12, 10), []);
  const handleMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#f8fafc' }), []);
  const activeHandleMat = useMemo(() => new THREE.MeshBasicMaterial({ color: accentColor }), [accentColor]);

  useEffect(() => () => {
    disposeGeometryBvh(geometry);
    geometry.dispose();
  }, [geometry]);
  useEffect(() => () => edgesGeo?.dispose(), [edgesGeo]);
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => () => outlineMat.dispose(), [outlineMat]);
  useEffect(() => () => handleGeo.dispose(), [handleGeo]);
  useEffect(() => () => handleMat.dispose(), [handleMat]);
  useEffect(() => () => activeHandleMat.dispose(), [activeHandleMat]);

  useEffect(() => {
    const tex = get3dTexture(spline.textureId);
    material.map = tex;
    material.color.set(tex ? '#e5e7eb' : spline.color);
    material.needsUpdate = true;
  }, [material, spline.color, spline.textureId]);

  const showHandles = isSelected && !isWalkMode && !isLocked;

  return (
    <group ref={(node) => registerSceneNode(spline.id, node)} name={spline.id}>
      <mesh
        geometry={geometry}
        material={material}
        castShadow={spline.mode !== 'road'}
        receiveShadow
        userData={{ id: spline.id, kind: 'spline', mode: spline.mode }}
        onClick={(event) => {
          event.stopPropagation();
          onSelect(spline.id, Boolean(event.shiftKey));
        }}
      >
        {isSelected && !isWalkMode && edgesGeo && (
          <lineSegments geometry={edgesGeo} material={outlineMat} raycast={() => null} />
        )}
      </mesh>

      {showHandles &&
        spline.points.map((pt, idx) => {
          const terrainY =
            spline.conformToTerrain && terrains.length > 0 ? sampleTerrainHeight(pt.x, pt.z, terrains) : null;
          const displayY = (terrainY ?? pt.y) + (spline.mode === 'road' ? 0.16 : 0.25);
          const isPtActive = selectedPointIndex === idx;
          return (
            <group
              key={`${spline.id}-pt-${idx}`}
              ref={(node) => registerSceneNode(`spline-pt:${spline.id}:${idx}`, node)}
              position={[pt.x, displayY, pt.z]}
              onClick={(event) => {
                event.stopPropagation();
                onSelectPoint(spline.id, idx);
              }}
            >
              <mesh
                geometry={handleGeo}
                material={isPtActive ? activeHandleMat : handleMat}
                userData={{ noCollision: true, isHandle: true }}
              />
            </group>
          );
        })}
    </group>
  );
});

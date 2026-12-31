import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { clampScale3d } from '../primitives/primitiveGeometry';
import { useLevel3dStore } from '../store/useLevel3dStore';
import type { SceneText3d } from '../types';
import { buildText3dTexture } from './text3dCanvas';

interface SceneTextNodeProps {
  item: SceneText3d;
  isSelected: boolean;
  isWalkMode: boolean;
  accentColor: string;
  registerSceneNode: (id: string, node: THREE.Object3D | null) => void;
  onSelect: (id: string, shiftKey: boolean) => void;
}

export const SceneTextNode = memo(function SceneTextNode({
  item,
  isSelected,
  isWalkMode,
  accentColor,
  registerSceneNode,
  onSelect,
}: SceneTextNodeProps) {
  const groupRef = useRef<THREE.Group | null>(null);
  const fontRevision = useLevel3dStore((s) => s.fontRevision);

  const built = useMemo(
    () => buildText3dTexture(item),
    [
      item.text,
      item.fontSize,
      item.fontFamily,
      item.fontWeight,
      item.color,
      item.bgColor,
      item.showBackground,
      item.outlineColor,
      item.showOutline,
      fontRevision,
    ],
  );

  const geometry = useMemo(
    () => new THREE.PlaneGeometry(built.widthMeters, built.heightMeters),
    [built.widthMeters, built.heightMeters],
  );

  const material = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: built.texture,
        transparent: true,
        side: THREE.DoubleSide,
        alphaTest: 0.04,
      }),
    [built.texture],
  );

  const edgesGeo = useMemo(() => {
    if (!isSelected) return null;
    return new THREE.EdgesGeometry(geometry);
  }, [geometry, isSelected]);

  const outlineMat = useMemo(
    () => new THREE.LineBasicMaterial({ color: accentColor }),
    [accentColor],
  );

  useEffect(() => () => built.texture.dispose(), [built.texture]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => () => edgesGeo?.dispose(), [edgesGeo]);
  useEffect(() => () => outlineMat.dispose(), [outlineMat]);

  useEffect(() => {
    if (item.orientation !== 'world' || !groupRef.current) return;
    groupRef.current.rotation.set(
      THREE.MathUtils.degToRad(item.rotation.x),
      THREE.MathUtils.degToRad(item.rotation.y),
      THREE.MathUtils.degToRad(item.rotation.z),
    );
    groupRef.current.updateMatrixWorld();
  }, [item.orientation, item.rotation.x, item.rotation.y, item.rotation.z]);

  useFrame(({ camera }) => {
    if (item.orientation !== 'billboard' || !groupRef.current) return;
    if (!groupRef.current.quaternion.equals(camera.quaternion)) {
      groupRef.current.quaternion.copy(camera.quaternion);
      groupRef.current.updateMatrixWorld();
    }
  });

  if (isWalkMode && !item.showInWalk) return null;

  const sx = clampScale3d(item.scale.x);
  const sy = clampScale3d(item.scale.y);
  const sz = clampScale3d(item.scale.z);

  return (
    <group
      ref={(node) => {
        groupRef.current = node;
        registerSceneNode(item.id, node);
      }}
      name={item.id}
      position={[item.position.x, item.position.y, item.position.z]}
      rotation={[
        THREE.MathUtils.degToRad(item.rotation.x),
        THREE.MathUtils.degToRad(item.rotation.y),
        THREE.MathUtils.degToRad(item.rotation.z),
      ]}
      scale={[sx, sy, sz]}
    >
      <mesh
        geometry={geometry}
        material={material}
        userData={{ id: item.id, kind: 'text3d' }}
        onClick={(event) => {
          event.stopPropagation();
          onSelect(item.id, Boolean(event.shiftKey));
        }}
      />
      {isSelected && edgesGeo && (
        <lineSegments geometry={edgesGeo} material={outlineMat} scale={[1.02, 1.02, 1]} raycast={() => null} />
      )}
    </group>
  );
});

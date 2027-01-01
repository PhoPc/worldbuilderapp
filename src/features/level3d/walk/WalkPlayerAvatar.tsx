import { memo, useEffect, useMemo } from 'react';
import * as THREE from 'three';

interface WalkPlayerAvatarProps {
  visible: boolean;
  groupRef: React.MutableRefObject<THREE.Group | null>;
  bodyRef: React.MutableRefObject<THREE.Group | null>;
}

const NOOP_RAYCAST = () => null;
const USER_DATA = { noCollision: true, isPlayerAvatar: true };

/**
 * Stylized 1.8m (crouches to 1.1m) player silhouette shown in TPS and Iso Walk preview modes.
 * Casts shadow onto the level while staying strictly excluded from collision and raycasts.
 */
export const WalkPlayerAvatar = memo(function WalkPlayerAvatar({
  visible,
  groupRef,
  bodyRef,
}: WalkPlayerAvatarProps) {
  const torsoGeo = useMemo(() => new THREE.CapsuleGeometry(0.26, 0.78, 8, 14), []);
  const headGeo = useMemo(() => new THREE.SphereGeometry(0.21, 14, 12), []);
  const visorGeo = useMemo(() => new THREE.BoxGeometry(0.28, 0.08, 0.1), []);
  const arrowGeo = useMemo(() => new THREE.ConeGeometry(0.11, 0.24, 10), []);
  const ringGeo = useMemo(() => {
    const g = new THREE.RingGeometry(0.32, 0.39, 24);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);

  const bodyMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#dfa224', roughness: 0.55, metalness: 0.1 }), []);
  const headMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.45, metalness: 0.05 }), []);
  const visorMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#0f172a' }), []);
  const ringMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#dfa224', transparent: true, opacity: 0.65, side: THREE.DoubleSide }), []);

  useEffect(() => () => {
    torsoGeo.dispose(); headGeo.dispose(); visorGeo.dispose(); arrowGeo.dispose(); ringGeo.dispose();
    bodyMat.dispose(); headMat.dispose(); visorMat.dispose(); ringMat.dispose();
  }, [arrowGeo, bodyMat, headGeo, headMat, ringGeo, ringMat, torsoGeo, visorGeo, visorMat]);

  if (!visible) return null;

  return (
    <group ref={groupRef} name="__wb3d_walk_avatar__" userData={USER_DATA}>
      {/* Ground footprint ring (0.35m nominal radius) */}
      <mesh position={[0, 0.03, 0]} geometry={ringGeo} material={ringMat} raycast={NOOP_RAYCAST} userData={USER_DATA} />
      <mesh
        position={[0, 0.04, -0.52]}
        rotation={[-Math.PI / 2, 0, 0]}
        geometry={arrowGeo}
        material={ringMat}
        raycast={NOOP_RAYCAST}
        userData={USER_DATA}
      />
      {/* Vertically scaled body group: scale.y = 1.0 -> 1.8m top, scale.y = 0.611 -> 1.1m crouch top */}
      <group ref={bodyRef} userData={USER_DATA}>
        <mesh
          position={[0, 0.66, 0]}
          geometry={torsoGeo}
          material={bodyMat}
          castShadow
          raycast={NOOP_RAYCAST}
          userData={USER_DATA}
        />
        <mesh
          position={[0, 1.56, 0]}
          geometry={headGeo}
          material={headMat}
          castShadow
          raycast={NOOP_RAYCAST}
          userData={USER_DATA}
        />
        <mesh
          position={[0, 1.58, -0.18]}
          geometry={visorGeo}
          material={visorMat}
          raycast={NOOP_RAYCAST}
          userData={USER_DATA}
        />
      </group>
    </group>
  );
});

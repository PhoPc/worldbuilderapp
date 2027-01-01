import { OrthographicCamera, PerspectiveCamera } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import type * as THREE from 'three';
import type { WalkCameraMode } from './walkTypes';

interface WalkCameraRigProps {
  enabled: boolean;
  walkCameraMode: WalkCameraMode;
  isoViewWidth: number;
  cameraRef: React.MutableRefObject<THREE.Camera | null>;
}

/**
 * Isolated cameras mounted ONLY during Walk preview mode so editor Perspective / Orthographic / Free
 * cameras and OrbitControls remain completely untouched on Exit Walk.
 */
export function WalkCameraRig({ enabled, walkCameraMode, isoViewWidth, cameraRef }: WalkCameraRigProps) {
  const { size } = useThree();
  if (!enabled) return null;

  if (walkCameraMode === 'iso') {
    const zoom = Math.max(4, Math.min(200, Math.min(size.width, size.height) / Math.max(1, isoViewWidth)));
    return (
      <OrthographicCamera
        ref={(node) => { cameraRef.current = node; }}
        makeDefault
        near={-80}
        far={300}
        zoom={zoom}
        position={[20, 18, 20]}
      />
    );
  }

  return (
    <PerspectiveCamera
      ref={(node) => { cameraRef.current = node; }}
      makeDefault
      fov={68}
      near={0.15}
      far={1500}
      position={[0, 1.7, 4]}
    />
  );
}

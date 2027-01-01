import { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { buildScatterInstancedParts, disposeScatterParts } from './scatterGeometry';
import { MAX_SCATTER_INSTANCES, type SceneScatter3d } from './scatterTypes';

interface SceneScatterNodeProps {
  scatter: SceneScatter3d;
}

// Reusable module-level scratch objects (zero per-frame GC allocations)
const dummyObj = new THREE.Object3D();
const scratchEuler = new THREE.Euler(0, 0, 0, 'YXZ');

export const SceneScatterNode = memo(function SceneScatterNode({
  scatter,
}: SceneScatterNodeProps) {
  const meshRefs = useRef<Array<THREE.InstancedMesh | null>>([]);

  const { parts } = useMemo(
    () =>
      buildScatterInstancedParts(
        scatter.sourceType,
        scatter.presetKind,
        scatter.customAssetId,
        scatter.colorTint || '#ffffff',
      ),
    [scatter.sourceType, scatter.presetKind, scatter.customAssetId, scatter.colorTint],
  );

  useEffect(() => {
    return () => {
      disposeScatterParts(parts);
    };
  }, [parts]);

  // Pooled capacity InstancedMesh: never recreated as instances grow/shrink
  useEffect(() => {
    const count = Math.min(MAX_SCATTER_INSTANCES, scatter.instances.length);
    for (let p = 0; p < parts.length; p += 1) {
      const mesh = meshRefs.current[p];
      if (!mesh) continue;
      if (count === 0) {
        mesh.count = 0;
        mesh.visible = false;
        continue;
      }
      for (let i = 0; i < count; i += 1) {
        const inst = scatter.instances[i]!;
        dummyObj.position.set(inst.position.x, inst.position.y, inst.position.z);
        scratchEuler.set(
          THREE.MathUtils.degToRad(inst.tiltX),
          THREE.MathUtils.degToRad(inst.rotationY),
          THREE.MathUtils.degToRad(inst.tiltZ),
          'YXZ',
        );
        dummyObj.quaternion.setFromEuler(scratchEuler);
        const s = Math.max(0.05, inst.scale);
        dummyObj.scale.set(s, s, s);
        dummyObj.updateMatrix();
        mesh.setMatrixAt(i, dummyObj.matrix);
      }
      mesh.count = count;
      mesh.visible = true;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }, [parts, scatter.instances]);

  return (
    <group name={scatter.id} userData={{ isScatter: true, noCollision: true, scatterId: scatter.id }}>
      {parts.map((part, idx) => (
        <instancedMesh
          key={`${scatter.id}-part-${idx}`}
          ref={(node) => {
            meshRefs.current[idx] = node;
          }}
          args={[part.geometry, part.material, MAX_SCATTER_INSTANCES]}
          castShadow={part.castShadow}
          receiveShadow={part.receiveShadow}
          frustumCulled={false}
          visible={scatter.instances.length > 0}
          raycast={() => null}
          userData={{ isScatter: true, noCollision: true, scatterId: scatter.id }}
        />
      ))}
    </group>
  );
});

import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { useLevel3dStore } from '../store/useLevel3dStore';

/**
 * Keeps shadow maps updated when scene objects, lights, splines, groups, or
 * environment change without causing SceneRig / OrbitControls to re-render.
 */
export function ShadowMapSync() {
  const gl = useThree((state) => state.gl);

  useEffect(() => {
    let rafId = 0;

    const scheduleShadowUpdate = (lights: ReturnType<typeof useLevel3dStore.getState>['lights']) => {
      const hasActiveFlicker = lights.some((l) => Boolean(l.flicker?.enabled));
      if (hasActiveFlicker) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        gl.shadowMap.autoUpdate = true;
        gl.shadowMap.needsUpdate = true;
        return;
      }
      gl.shadowMap.autoUpdate = false;
      gl.shadowMap.needsUpdate = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        gl.shadowMap.needsUpdate = true;
      });
    };

    scheduleShadowUpdate(useLevel3dStore.getState().lights);

    const unsubscribe = useLevel3dStore.subscribe((state, prev) => {
      if (
        state.objects !== prev.objects ||
        state.lights !== prev.lights ||
        state.splines !== prev.splines ||
        state.scatters !== prev.scatters ||
        state.groups !== prev.groups ||
        state.environment !== prev.environment ||
        state.isDraggingTransform !== prev.isDraggingTransform
      ) {
        scheduleShadowUpdate(state.lights);
      }
    });

    return () => {
      unsubscribe();
      if (rafId) window.cancelAnimationFrame(rafId);
      gl.shadowMap.autoUpdate = true;
    };
  }, [gl]);

  return null;
}

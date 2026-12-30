import { useCallback, useEffect, useRef } from 'react';
import type Konva from 'konva';
import type { CanvasPoint } from '../types';
import { continueMorphStroke, flushMorphFrame, isMorphStrokeActive } from './morphEngine';

export function useMorphRafQueue(
  rasterLayerRefs: React.MutableRefObject<Map<string, Konva.Layer>>,
  activeStrokeLayerIdRef: React.MutableRefObject<string | null>,
) {
  const rafRef = useRef<number | null>(null);
  const pendingPointRef = useRef<CanvasPoint | null>(null);

  const flushNow = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const pt = pendingPointRef.current;
    pendingPointRef.current = null;
    if (pt && isMorphStrokeActive()) {
      continueMorphStroke(pt);
    }
    if (flushMorphFrame()) {
      const layerId = activeStrokeLayerIdRef.current;
      if (layerId) rasterLayerRefs.current.get(layerId)?.batchDraw();
    }
  }, [activeStrokeLayerIdRef, rasterLayerRefs]);

  const queueMorphPoint = useCallback(
    (point: CanvasPoint) => {
      pendingPointRef.current = point;
      if (rafRef.current !== null) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        const pt = pendingPointRef.current;
        pendingPointRef.current = null;
        if (!pt || !isMorphStrokeActive()) return;
        continueMorphStroke(pt);
        if (flushMorphFrame()) {
          const layerId = activeStrokeLayerIdRef.current;
          if (layerId) rasterLayerRefs.current.get(layerId)?.batchDraw();
        }
      });
    },
    [activeStrokeLayerIdRef, rasterLayerRefs],
  );

  const cancelQueue = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    pendingPointRef.current = null;
  }, []);

  useEffect(() => cancelQueue, [cancelQueue]);

  return { queueMorphPoint, flushMorphNow: flushNow, cancelMorphQueue: cancelQueue };
}

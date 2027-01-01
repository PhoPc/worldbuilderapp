import type { TranslationKey } from '../../../shared/i18n';
import { useMap2dStore } from '../store/useMap2dStore';
import type { CanvasPoint, LayerKind } from '../types';
import { stampCartographyToLayer } from './cartographyStamps';
import { commitPathToRasterLayer } from './pathEngine';
import { useCartographyStore } from './useCartographyStore';

type TranslateFn = (key: TranslationKey, params?: Record<string, string | number>) => string;

export function handleCartographyPointerDown(
  activeTool: string,
  mapPt: CanvasPoint,
  resolveForTool: (kind: LayerKind) => string | null,
): boolean {
  if (activeTool === 'path') {
    useCartographyStore.getState().addPathPoint(mapPt);
    return true;
  }
  if (activeTool === 'cartoStamp') {
    const layerId = resolveForTool('raster');
    if (!layerId) return true;
    const settings = useCartographyStore.getState().stampSettings;
    const patch = stampCartographyToLayer(layerId, mapPt, settings);
    if (patch) {
      useMap2dStore.getState().commitRasterStroke(patch.layerId, patch.rect, patch.before, patch.after);
    }
    return true;
  }
  return false;
}

export function handleCartographyPointerMove(activeTool: string, mapPt: CanvasPoint): boolean {
  if (activeTool === 'cartoStamp') {
    useCartographyStore.getState().setHoverPoint(mapPt);
    return true;
  }
  return false;
}

export function applyActiveCartoPath(
  showToast: (msg: string) => void,
  t: TranslateFn,
): boolean {
  const carto = useCartographyStore.getState();
  if (carto.pathPoints.length < 2) return false;
  const mapStore = useMap2dStore.getState();
  const result = mapStore.resolveTargetLayer('raster', (index) =>
    t('map2d.rasterLayerPrefix', { index }),
  );
  if (!result.ok || !result.layerId) {
    showToast(result.reason === 'locked' ? t('map2d.layerLockedNotice') : t('map2d.layerHiddenNotice'));
    return false;
  }
  const patch = commitPathToRasterLayer(result.layerId, carto.pathPoints, carto.pathSettings);
  if (!patch) return false;
  mapStore.commitRasterStroke(patch.layerId, patch.rect, patch.before, patch.after);
  carto.clearPathPoints();
  showToast(t('carto.pathAppliedNotice'));
  return true;
}

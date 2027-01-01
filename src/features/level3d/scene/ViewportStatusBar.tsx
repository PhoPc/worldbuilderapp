import { useTranslation } from '../../../shared/i18n';
import type { CameraMode, MarkerDrawMode, ScatterBrushMode, SplineMode, TransformTool } from '../types';

interface ViewportStatusBarProps {
  webglLost: boolean;
  objectCount: number;
  cameraMode: CameraMode;
  activeTool: TransformTool;
  splineDrawMode: SplineMode;
  splineDraftCount: number;
  markerDrawMode: MarkerDrawMode;
  markerDraftCount: number;
  scatterBrushMode: ScatterBrushMode;
  scatterBrushRadius: number;
  snapEnabled: boolean;
  stepScale: number;
  selectedCount: number;
  activeName: string | null;
  onFinishSpline: () => void;
  onCancelSpline: () => void;
  onFinishMarker: () => void;
  onCancelMarker: () => void;
  onExitScatter: () => void;
}

export function ViewportStatusBar({
  webglLost, objectCount, cameraMode, activeTool, splineDrawMode, splineDraftCount,
  markerDrawMode, markerDraftCount,
  scatterBrushMode, scatterBrushRadius, snapEnabled, stepScale, selectedCount, activeName,
  onFinishSpline, onCancelSpline, onFinishMarker, onCancelMarker, onExitScatter,
}: ViewportStatusBarProps) {
  const { t } = useTranslation();
  const isWalk = cameraMode === 'walk';
  const camLabel =
    cameraMode === 'perspective' ? t('level3d.camPerspective')
      : cameraMode === 'orthographic' ? t('level3d.camOrthographic')
        : cameraMode === 'free' ? t('level3d.camFree') : t('level3d.walkModeActive');

  return (
    <>
      {webglLost && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-canvas/90 p-6 backdrop-blur-sm">
          <div className="max-w-sm space-y-2 rounded-[6px] border border-danger/40 bg-panel p-5 text-center">
            <h3 className="text-sm font-semibold text-foreground">{t('level3d.webglLostTitle')}</h3>
            <p className="text-xs text-muted">{t('level3d.webglLostBody')}</p>
            <button type="button" onClick={() => window.location.reload()} className="mt-2 h-8 rounded-[4px] bg-accent px-4 text-xs font-semibold text-accent-foreground hover:bg-accent-hover">
              {t('common.reload')}
            </button>
          </div>
        </div>
      )}

      {activeTool === 'spline' && !isWalk && (
        <div className="absolute bottom-12 left-3 z-20 flex max-w-[calc(100%-24px)] flex-wrap items-center gap-2 rounded-[5px] border border-accent bg-panel/95 px-3 py-1.5 text-[11px] text-foreground shadow-md backdrop-blur-md">
          <span className="font-semibold text-accent">
            {splineDrawMode === 'road' ? t('spline.modeRoad') : splineDrawMode === 'wall' ? t('spline.modeWall') : t('spline.modeFence')}
          </span>
          <span className="font-mono text-[10px] text-muted">({splineDraftCount})</span>
          <span className="text-subtle">•</span>
          <span className="text-muted">{t('spline.drawHint')}</span>
          <button type="button" disabled={splineDraftCount < 2} onClick={onFinishSpline} className="h-6 rounded-[4px] bg-accent px-2 text-[10px] font-semibold text-accent-foreground hover:bg-accent-hover disabled:opacity-40">
            {t('spline.finishBtn')}
          </button>
          <button type="button" onClick={onCancelSpline} className="h-6 rounded-[4px] border border-border-strong bg-surface px-2 text-[10px] font-medium text-foreground hover:bg-hover">
            {t('common.cancel')}
          </button>
        </div>
      )}

      {activeTool === 'marker' && !isWalk && (
        <div className="absolute bottom-12 left-3 z-20 flex max-w-[calc(100%-24px)] flex-wrap items-center gap-2 rounded-[5px] border border-accent bg-panel/95 px-3 py-1.5 text-[11px] text-foreground shadow-md backdrop-blur-md">
          <span className="font-semibold text-accent">
            {markerDrawMode === 'cover' ? t('markers.coverLine') : t('markers.patrolPath')}
          </span>
          <span className="font-mono text-[10px] text-muted">({markerDraftCount})</span>
          <span className="text-subtle">•</span>
          <span className="text-muted">{t('markers.drawHint')}</span>
          <button type="button" disabled={markerDraftCount < 2} onClick={onFinishMarker} className="h-6 rounded-[4px] bg-accent px-2 text-[10px] font-semibold text-accent-foreground hover:bg-accent-hover disabled:opacity-40">
            {t('spline.finishBtn')}
          </button>
          <button type="button" onClick={onCancelMarker} className="h-6 rounded-[4px] border border-border-strong bg-surface px-2 text-[10px] font-medium text-foreground hover:bg-hover">
            {t('common.cancel')}
          </button>
        </div>
      )}

      {activeTool === 'scatter' && !isWalk && (
        <div className="absolute bottom-12 left-3 z-20 flex max-w-[calc(100%-24px)] flex-wrap items-center gap-2 rounded-[5px] border border-accent bg-panel/95 px-3 py-1.5 text-[11px] text-foreground shadow-md backdrop-blur-md">
          <span className="font-semibold text-accent">
            {scatterBrushMode === 'erase' ? t('scatter.modeErase') : t('scatter.modePaint')}
          </span>
          <span className="font-mono text-[10px] text-muted">{scatterBrushRadius}{t('common.meters')}</span>
          <span className="text-subtle">•</span>
          <span className="text-muted">{t('scatter.hudHint')}</span>
          <button type="button" onClick={onExitScatter} className="h-6 rounded-[4px] border border-border-strong bg-surface px-2 text-[10px] font-medium text-foreground hover:bg-hover">
            {t('scatter.exitBtn')}
          </button>
        </div>
      )}

      <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2 rounded-[4px] border border-border-strong bg-panel/92 px-2.5 py-1 font-mono text-[11px] text-muted backdrop-blur-md">
        <span>{t('level3d.worldScale')}</span>
        <span className="text-subtle">•</span>
        <span>{t('level3d.objectCount', { count: objectCount })}</span>
        <span className="text-subtle">•</span>
        <span>{camLabel}</span>
        {cameraMode === 'free' && (<><span className="text-subtle">•</span><span>{t('level3d.freeFlyHint')}</span></>)}
        {snapEnabled && !isWalk && (<><span className="text-subtle">•</span><span>{t('level3d.snap')}: {stepScale}{t('common.meters')}</span></>)}
        {!isWalk && selectedCount > 1 && (<><span className="text-subtle">•</span><span className="font-sans text-accent">{t('level3d.selectedCount', { count: selectedCount })}</span></>)}
        {!isWalk && selectedCount === 1 && activeName && (<><span className="text-subtle">•</span><span className="font-sans text-foreground">{activeName}</span></>)}
      </div>
    </>
  );
}

import { useTranslation } from '../../../shared/i18n';
import type { CameraMode } from '../types';

interface ViewportStatusBarProps {
  webglLost: boolean;
  objectCount: number;
  cameraMode: CameraMode;
  snapEnabled: boolean;
  stepScale: number;
  selectedCount: number;
  activeName: string | null;
}

export function ViewportStatusBar({
  webglLost,
  objectCount,
  cameraMode,
  snapEnabled,
  stepScale,
  selectedCount,
  activeName,
}: ViewportStatusBarProps) {
  const { t } = useTranslation();
  const isWalk = cameraMode === 'walk';
  const camLabel =
    cameraMode === 'perspective'
      ? t('level3d.camPerspective')
      : cameraMode === 'orthographic'
        ? t('level3d.camOrthographic')
        : cameraMode === 'free'
          ? t('level3d.camFree')
          : t('level3d.walkModeActive');

  return (
    <>
      {webglLost && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-canvas/90 p-6 backdrop-blur-sm">
          <div className="max-w-sm space-y-2 rounded-[6px] border border-danger/40 bg-panel p-5 text-center">
            <h3 className="text-sm font-semibold text-foreground">{t('level3d.webglLostTitle')}</h3>
            <p className="text-xs text-muted">{t('level3d.webglLostBody')}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-2 h-8 rounded-[4px] bg-accent px-4 text-xs font-semibold text-accent-foreground hover:bg-accent-hover"
            >
              {t('common.reload')}
            </button>
          </div>
        </div>
      )}

      <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2 rounded-[4px] border border-border-strong bg-panel/92 px-2.5 py-1 font-mono text-[11px] text-muted backdrop-blur-md">
        <span>{t('level3d.worldScale')}</span>
        <span className="text-subtle">•</span>
        <span>{t('level3d.objectCount', { count: objectCount })}</span>
        <span className="text-subtle">•</span>
        <span>{camLabel}</span>
        {cameraMode === 'free' && (
          <>
            <span className="text-subtle">•</span>
            <span>{t('level3d.freeFlyHint')}</span>
          </>
        )}
        {snapEnabled && !isWalk && (
          <>
            <span className="text-subtle">•</span>
            <span>
              {t('level3d.snap')}: {stepScale}
              {t('common.meters')}
            </span>
          </>
        )}
        {!isWalk && selectedCount > 1 && (
          <>
            <span className="text-subtle">•</span>
            <span className="font-sans text-accent">
              {t('level3d.selectedCount', { count: selectedCount })}
            </span>
          </>
        )}
        {!isWalk && selectedCount === 1 && activeName && (
          <>
            <span className="text-subtle">•</span>
            <span className="font-sans text-foreground">{activeName}</span>
          </>
        )}
      </div>
    </>
  );
}

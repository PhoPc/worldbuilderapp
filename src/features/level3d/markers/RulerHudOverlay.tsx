import { Ruler, Trash2, X } from 'lucide-react';
import { useMemo } from 'react';
import { useTranslation } from '../../../shared/i18n';
import { useLevel3dStore } from '../store/useLevel3dStore';
import { computeRulerMetrics } from './markerGeometry';

export function RulerHudOverlay() {
  const { t } = useTranslation();
  const activeTool = useLevel3dStore((s) => s.activeTool);
  const cameraMode = useLevel3dStore((s) => s.cameraMode);
  const rulerPoints = useLevel3dStore((s) => s.rulerPoints);
  const rulerHoverPoint = useLevel3dStore((s) => s.rulerHoverPoint);
  const clearRulerPoints = useLevel3dStore((s) => s.clearRulerPoints);
  const setActiveTool = useLevel3dStore((s) => s.setActiveTool);

  const metrics = useMemo(
    () => computeRulerMetrics(rulerPoints, rulerHoverPoint),
    [rulerHoverPoint, rulerPoints],
  );

  if (activeTool !== 'ruler' || cameraMode === 'walk') return null;

  const dySign = metrics && metrics.deltaY > 0.001 ? '+' : '';

  return (
    <div className="absolute bottom-12 left-3 z-20 flex max-w-[calc(100%-24px)] flex-wrap items-center gap-2 rounded-[5px] border border-accent bg-panel/95 px-3 py-1.5 text-[11px] text-foreground shadow-md backdrop-blur-md">
      <Ruler className="h-3.5 w-3.5 shrink-0 text-accent" />
      <span className="font-semibold text-accent">{t('ruler.title')}</span>

      {metrics ? (
        <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px]">
          <span className="rounded-[3px] border border-border bg-input px-1.5 py-0.5 text-foreground">
            {t('ruler.total')}: <strong>{metrics.totalDist.toFixed(2)}{t('common.meters')}</strong>
          </span>
          <span className="rounded-[3px] border border-border bg-input px-1.5 py-0.5 text-sky-400">
            ΔXZ: <strong>{metrics.horizDist.toFixed(2)}{t('common.meters')}</strong>
          </span>
          <span className="rounded-[3px] border border-border bg-input px-1.5 py-0.5 text-emerald-400">
            ΔY: <strong>{dySign}{metrics.deltaY.toFixed(2)}{t('common.meters')}</strong>
          </span>
          <span className="rounded-[3px] border border-border bg-input px-1.5 py-0.5 text-amber-400">
            {t('ruler.slope')}: <strong>{metrics.slopeDeg.toFixed(1)}°</strong>
          </span>
        </div>
      ) : (
        <span className="text-muted">{t('ruler.hint')}</span>
      )}

      <div className="flex items-center gap-1">
        {rulerPoints.length > 0 && (
          <button
            type="button"
            onClick={clearRulerPoints}
            title={t('ruler.clear')}
            className="flex h-6 items-center gap-1 rounded-[4px] border border-border-strong bg-surface px-2 text-[10px] font-medium text-foreground hover:bg-hover"
          >
            <Trash2 className="h-3 w-3" />
            <span>{t('ruler.clear')}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setActiveTool('select')}
          title={t('ruler.exit')}
          className="flex h-6 items-center gap-1 rounded-[4px] border border-border-strong bg-surface px-2 text-[10px] font-medium text-foreground hover:bg-hover"
        >
          <X className="h-3 w-3" />
          <span>{t('ruler.exit')}</span>
        </button>
      </div>
    </div>
  );
}

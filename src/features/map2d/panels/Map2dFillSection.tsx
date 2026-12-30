import { Lasso, PaintBucket } from 'lucide-react';
import { useTranslation } from '../../../shared/i18n';
import { useMap2dStore } from '../store/useMap2dStore';

export function Map2dFillSection() {
  const { t } = useTranslation();

  const activeTool = useMap2dStore((state) => state.activeTool);
  const fillMode = useMap2dStore((state) => state.fillMode);
  const fillOpacity = useMap2dStore((state) => state.fillOpacity);
  const bucketTolerance = useMap2dStore((state) => state.bucketTolerance);

  const setActiveTool = useMap2dStore((state) => state.setActiveTool);
  const setFillMode = useMap2dStore((state) => state.setFillMode);
  const setFillOpacity = useMap2dStore((state) => state.setFillOpacity);
  const setBucketTolerance = useMap2dStore((state) => state.setBucketTolerance);

  const isFillActive = activeTool === 'lassoFill' || activeTool === 'bucketFill';

  return (
    <section className="space-y-2 border-t border-border pt-2.5">
      <h3 className="text-[11px] font-semibold tracking-wider text-muted uppercase">
        {t('map2d.fillTools')}
      </h3>

      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => setActiveTool('lassoFill')}
          className={`flex h-8 items-center justify-center gap-1 rounded-md border px-1.5 text-[11px] font-medium transition-colors ${
            activeTool === 'lassoFill'
              ? 'border-accent bg-accent-soft text-foreground'
              : 'border-border bg-surface text-muted hover:border-border-strong hover:bg-hover hover:text-foreground'
          }`}
        >
          <Lasso className="h-3.5 w-3.5 shrink-0 text-accent" />
          <span className="truncate">{t('map2d.toolLassoFill')}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTool('bucketFill')}
          className={`flex h-8 items-center justify-center gap-1 rounded-md border px-1.5 text-[11px] font-medium transition-colors ${
            activeTool === 'bucketFill'
              ? 'border-accent bg-accent-soft text-foreground'
              : 'border-border bg-surface text-muted hover:border-border-strong hover:bg-hover hover:text-foreground'
          }`}
        >
          <PaintBucket className="h-3.5 w-3.5 shrink-0 text-accent" />
          <span className="truncate">{t('map2d.toolBucketFill')}</span>
        </button>
      </div>

      {isFillActive && (
        <div className="space-y-2 rounded-md border border-border bg-surface p-2">
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => setFillMode('solid')}
              className={`h-6 rounded border text-[10px] font-medium transition-colors ${
                fillMode === 'solid'
                  ? 'border-accent bg-accent-soft text-foreground'
                  : 'border-border bg-panel text-muted hover:bg-hover hover:text-foreground'
              }`}
            >
              {t('map2d.fillModeSolid')}
            </button>
            <button
              type="button"
              onClick={() => setFillMode('textured')}
              className={`h-6 rounded border text-[10px] font-medium transition-colors ${
                fillMode === 'textured'
                  ? 'border-accent bg-accent-soft text-foreground'
                  : 'border-border bg-panel text-muted hover:bg-hover hover:text-foreground'
              }`}
            >
              {t('map2d.fillModeTextured')}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <label className="space-y-1">
              <span className="block text-[10px] text-muted">{t('map2d.opacity')}</span>
              <input
                type="number"
                min={0}
                max={100}
                value={fillOpacity}
                onChange={(event) => setFillOpacity(Number(event.target.value))}
                className="h-7 w-full rounded border border-border-strong bg-panel px-2 text-[11px] text-foreground outline-none focus:border-accent"
              />
            </label>

            {activeTool === 'bucketFill' && (
              <label className="space-y-1">
                <span className="block text-[10px] text-muted">{t('map2d.tolerance')}</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={bucketTolerance}
                  onChange={(event) => setBucketTolerance(Number(event.target.value))}
                  className="h-7 w-full rounded border border-border-strong bg-panel px-2 text-[11px] text-foreground outline-none focus:border-accent"
                />
              </label>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

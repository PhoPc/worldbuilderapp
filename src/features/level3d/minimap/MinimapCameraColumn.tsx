import { useTranslation } from '../../../shared/i18n';
import { MinimapOutputSection } from './MinimapOutputSection';
import { MinimapSliceSection } from './MinimapSliceSection';
import type { MinimapBounds, MinimapSettings } from './minimapTypes';

interface MinimapCameraColumnProps {
  settings: MinimapSettings;
  onUpdate: (patch: Partial<MinimapSettings>) => void;
  onFitY: () => void;
}

const QUICK_ROTATIONS = [0, 90, 180, 270] as const;

export function MinimapCameraColumn({ settings, onUpdate, onFitY }: MinimapCameraColumnProps) {
  const { t } = useTranslation();

  const updateBound = (key: keyof MinimapBounds, raw: string) => {
    const val = Number(raw);
    if (!Number.isFinite(val)) return;
    onUpdate({ customBounds: { ...settings.customBounds, [key]: val } });
  };

  return (
    <div className="space-y-3 text-xs">
      <div className="space-y-1.5">
        <span className="block wb-section-title">
          {t('minimap.cameraAndSlice')}
        </span>

        <div className="space-y-1">
          <span className="block text-[10px] text-muted">{t('minimap.viewMode')}</span>
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => onUpdate({ viewMode: 'topDown' })}
              className={`h-7 rounded border text-[10px] font-medium ${
                settings.viewMode === 'topDown'
                  ? 'border-accent bg-accent-soft text-foreground'
                  : 'border-border bg-surface text-muted hover:bg-hover'
              }`}
            >
              {t('minimap.viewTopDown')}
            </button>
            <button
              type="button"
              onClick={() => onUpdate({ viewMode: 'isometric', format: 'png' })}
              className={`h-7 rounded border text-[10px] font-medium ${
                settings.viewMode === 'isometric'
                  ? 'border-accent bg-accent-soft text-foreground'
                  : 'border-border bg-surface text-muted hover:bg-hover'
              }`}
            >
              {t('minimap.viewIsometric')}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={() => onUpdate({ boundsMode: 'auto' })}
            className={`h-7 rounded border text-[11px] font-medium ${
              settings.boundsMode === 'auto'
                ? 'border-accent bg-accent-soft text-foreground'
                : 'border-border bg-surface text-muted hover:bg-hover'
            }`}
          >
            {t('minimap.boundsAuto')}
          </button>
          <button
            type="button"
            onClick={() => onUpdate({ boundsMode: 'custom' })}
            className={`h-7 rounded border text-[11px] font-medium ${
              settings.boundsMode === 'custom'
                ? 'border-accent bg-accent-soft text-foreground'
                : 'border-border bg-surface text-muted hover:bg-hover'
            }`}
          >
            {t('minimap.boundsCustom')}
          </button>
        </div>

        {settings.boundsMode === 'auto' ? (
          <label className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-muted">{t('minimap.paddingM')}</span>
            <input
              type="number"
              min={0}
              max={50}
              step={0.5}
              value={settings.paddingMeters}
              onChange={(event) =>
                onUpdate({ paddingMeters: Math.max(0, Number(event.target.value) || 0) })
              }
              className="h-7 w-20 rounded border border-border-strong bg-surface px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent"
            />
          </label>
        ) : (
          <div className="grid grid-cols-2 gap-1.5">
            {(['minX', 'maxX', 'minZ', 'maxZ'] as const).map((key) => (
              <label key={key} className="space-y-0.5">
                <span className="block text-[10px] text-muted">{key}</span>
                <input
                  type="number"
                  step={1}
                  value={settings.customBounds[key]}
                  onChange={(event) => updateBound(key, event.target.value)}
                  className="h-7 w-full rounded border border-border-strong bg-surface px-1.5 font-mono text-[11px] text-foreground outline-none focus:border-accent"
                />
              </label>
            ))}
          </div>
        )}
      </div>

      <MinimapSliceSection settings={settings} onUpdate={onUpdate} onFitY={onFitY} />

      <div className="space-y-1.5 border-t border-border pt-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-muted">{t('minimap.rotation')}</span>
          <input
            type="number"
            min={-360}
            max={360}
            step={5}
            value={settings.rotationDeg}
            onChange={(event) => onUpdate({ rotationDeg: Number(event.target.value) || 0 })}
            className="h-6 w-16 rounded border border-border-strong bg-surface px-1.5 text-center font-mono text-[11px] text-foreground outline-none focus:border-accent"
          />
        </div>
        <div className="grid grid-cols-4 gap-1">
          {QUICK_ROTATIONS.map((deg) => (
            <button
              key={deg}
              type="button"
              onClick={() => onUpdate({ rotationDeg: deg })}
              className={`h-6 rounded border font-mono text-[10px] ${
                settings.rotationDeg === deg
                  ? 'border-accent bg-accent-soft text-foreground'
                  : 'border-border bg-surface text-muted hover:bg-hover'
              }`}
            >
              {deg}°
            </button>
          ))}
        </div>
      </div>

      <MinimapOutputSection settings={settings} onUpdate={onUpdate} />
    </div>
  );
}

import { Maximize2 } from 'lucide-react';
import { useTranslation } from '../../../shared/i18n';
import type { MinimapSettings } from './minimapTypes';

interface MinimapSliceSectionProps {
  settings: MinimapSettings;
  onUpdate: (patch: Partial<MinimapSettings>) => void;
  onFitY: () => void;
}

export function MinimapSliceSection({ settings, onUpdate, onFitY }: MinimapSliceSectionProps) {
  const { t } = useTranslation();

  return (
    <div className="space-y-2 border-t border-border pt-2.5">
      <div className="flex items-center justify-between gap-2">
        <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-foreground">
          <input
            type="checkbox"
            checked={settings.sliceEnabled}
            onChange={(event) => onUpdate({ sliceEnabled: event.target.checked })}
            className="h-3.5 w-3.5 accent-accent"
          />
          <span>{t('minimap.heightSlice')}</span>
        </label>

        <button
          type="button"
          onClick={onFitY}
          title={t('minimap.fitY')}
          className="inline-flex h-6 shrink-0 items-center gap-1 rounded border border-border-strong bg-surface px-1.5 text-[10px] font-medium text-foreground hover:border-accent hover:bg-accent-soft"
        >
          <Maximize2 className="h-2.5 w-2.5 text-accent" />
          <span>{t('minimap.fitY')}</span>
        </button>
      </div>

      {settings.sliceEnabled ? (
        <div className="space-y-1.5">
          <div className="grid grid-cols-2 gap-1.5">
            <label className="space-y-1">
              <span className="block text-[10px] text-muted">{t('minimap.minY')}</span>
              <input
                type="number"
                step={0.5}
                value={settings.minY}
                onChange={(event) => onUpdate({ minY: Number(event.target.value) || 0 })}
                className="h-7 w-full rounded border border-border-strong bg-surface px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-[10px] text-muted">{t('minimap.maxY')}</span>
              <input
                type="number"
                step={0.5}
                value={settings.maxY}
                onChange={(event) => onUpdate({ maxY: Number(event.target.value) || 0 })}
                className="h-7 w-full rounded border border-border-strong bg-surface px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent"
              />
            </label>
          </div>
          <label className="flex cursor-pointer items-center gap-1.5 text-[10px] text-muted hover:text-foreground">
            <input
              type="checkbox"
              checked={settings.clipTerrain}
              onChange={(event) => onUpdate({ clipTerrain: event.target.checked })}
              className="h-3 w-3 accent-accent"
            />
            <span>{t('minimap.clipTerrain')}</span>
          </label>
        </div>
      ) : (
        <p className="text-[10px] leading-snug text-subtle">{t('minimap.sliceOffHint')}</p>
      )}
    </div>
  );
}

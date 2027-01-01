import { Check, Trash2, Undo2 } from 'lucide-react';
import { SelectField, type SelectOption } from '../../../shared/components/SelectField';
import { useTranslation } from '../../../shared/i18n';
import { useAppStore } from '../../../shared/store/useAppStore';
import { applyActiveCartoPath } from './cartographyPointerHandlers';
import type { CartoPathPreset } from './pathEngine';
import { useCartographyStore } from './useCartographyStore';

export function PathToolControls() {
  const { t } = useTranslation();
  const showToast = useAppStore((s) => s.showToast);
  const pathPoints = useCartographyStore((s) => s.pathPoints);
  const pathSettings = useCartographyStore((s) => s.pathSettings);
  const setPathPreset = useCartographyStore((s) => s.setPathPreset);
  const updatePathSettings = useCartographyStore((s) => s.updatePathSettings);
  const popPathPoint = useCartographyStore((s) => s.popPathPoint);
  const clearPathPoints = useCartographyStore((s) => s.clearPathPoints);

  const presetOptions: SelectOption[] = [
    { value: 'road', label: t('carto.presetRoad') },
    { value: 'river', label: t('carto.presetRiver') },
    { value: 'dashed', label: t('carto.presetDashed') },
    { value: 'solid', label: t('carto.presetSolid') },
  ];

  return (
    <div className="space-y-2 rounded-[5px] border border-border bg-surface p-2 text-[11px]">
      <div className="space-y-1">
        <span className="text-[10px] text-muted">{t('carto.pathPreset')}</span>
        <SelectField
          value={pathSettings.preset}
          options={presetOptions}
          onChange={(val) => setPathPreset(val as CartoPathPreset)}
          ariaLabel={t('carto.pathPreset')}
        />
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <label className="space-y-1">
          <span className="block text-[10px] text-muted">{t('carto.widthPx')}</span>
          <input
            type="number"
            min={1}
            max={120}
            value={pathSettings.width}
            onChange={(e) => updatePathSettings({ width: Math.max(1, Math.min(120, Number(e.target.value) || 1)) })}
            className="h-7 w-full rounded-[4px] border border-border-strong bg-input px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent"
          />
        </label>
        <label className="space-y-1">
          <span className="block text-[10px] text-muted">{t('carto.borderWidthPx')}</span>
          <input
            type="number"
            min={0}
            max={30}
            value={pathSettings.borderWidth}
            onChange={(e) => updatePathSettings({ borderWidth: Math.max(0, Math.min(30, Number(e.target.value) || 0)) })}
            className="h-7 w-full rounded-[4px] border border-border-strong bg-input px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent"
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <label className="flex items-center justify-between gap-1 rounded-[4px] border border-border bg-input px-1.5 py-1">
          <span className="truncate text-[10px] text-muted">{t('carto.mainColor')}</span>
          <input
            type="color"
            value={pathSettings.primaryColor}
            onChange={(e) => updatePathSettings({ primaryColor: e.target.value })}
            className="h-4 w-5 cursor-pointer border-0 bg-transparent p-0"
          />
        </label>
        <label className="flex items-center justify-between gap-1 rounded-[4px] border border-border bg-input px-1.5 py-1">
          <span className="truncate text-[10px] text-muted">{t('carto.borderColor')}</span>
          <input
            type="color"
            value={pathSettings.borderColor}
            onChange={(e) => updatePathSettings({ borderColor: e.target.value })}
            className="h-4 w-5 cursor-pointer border-0 bg-transparent p-0"
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-x-2 gap-y-1 pt-0.5">
        <label className="flex cursor-pointer items-center gap-1.5 text-[10px] text-foreground">
          <input
            type="checkbox"
            checked={pathSettings.smooth}
            onChange={(e) => updatePathSettings({ smooth: e.target.checked })}
            className="h-3.5 w-3.5 accent-amber-500"
          />
          <span>{t('carto.smooth')}</span>
        </label>
        <label className="flex cursor-pointer items-center gap-1.5 text-[10px] text-foreground">
          <input
            type="checkbox"
            checked={pathSettings.closed}
            onChange={(e) => updatePathSettings({ closed: e.target.checked })}
            className="h-3.5 w-3.5 accent-amber-500"
          />
          <span>{t('carto.closed')}</span>
        </label>
        {pathSettings.preset === 'river' && (
          <label className="flex cursor-pointer items-center gap-1.5 text-[10px] text-foreground">
            <input
              type="checkbox"
              checked={pathSettings.taper}
              onChange={(e) => updatePathSettings({ taper: e.target.checked })}
              className="h-3.5 w-3.5 accent-amber-500"
            />
            <span>{t('carto.taper')}</span>
          </label>
        )}
        {pathSettings.preset === 'dashed' && (
          <label className="flex cursor-pointer items-center gap-1.5 text-[10px] text-foreground">
            <input
              type="checkbox"
              checked={pathSettings.showArrow}
              onChange={(e) => updatePathSettings({ showArrow: e.target.checked })}
              className="h-3.5 w-3.5 accent-amber-500"
            />
            <span>{t('carto.showArrow')}</span>
          </label>
        )}
      </div>

      <div className="flex items-center justify-between border-t border-border pt-1.5 text-[10px] text-subtle">
        <span className="font-mono">{t('carto.pointsCount', { count: pathPoints.length })}</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={pathPoints.length === 0}
            onClick={popPathPoint}
            title={t('carto.undoPoint')}
            className="flex h-6 w-6 items-center justify-center rounded-[4px] border border-border bg-input text-foreground hover:bg-hover disabled:opacity-40"
          >
            <Undo2 className="h-3 w-3" />
          </button>
          <button
            type="button"
            disabled={pathPoints.length === 0}
            onClick={clearPathPoints}
            title={t('carto.clearPath')}
            className="flex h-6 w-6 items-center justify-center rounded-[4px] border border-border bg-input text-foreground hover:bg-hover disabled:opacity-40"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      </div>

      <button
        type="button"
        data-testid="btn-apply-path"
        disabled={pathPoints.length < 2}
        onClick={() => applyActiveCartoPath(showToast, t)}
        className="flex h-7 w-full items-center justify-center gap-1.5 rounded-[4px] bg-accent px-2 text-[11px] font-semibold text-accent-foreground transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-45"
      >
        <Check className="h-3.5 w-3.5" />
        <span>{t('carto.applyPath')}</span>
      </button>
    </div>
  );
}

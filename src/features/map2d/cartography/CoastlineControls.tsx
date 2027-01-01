import { Waves } from 'lucide-react';
import { SelectField, type SelectOption } from '../../../shared/components/SelectField';
import { useTranslation } from '../../../shared/i18n';
import { useAppStore } from '../../../shared/store/useAppStore';
import { useMap2dStore } from '../store/useMap2dStore';
import { generateCoastline, type CoastlineTargetMode } from './coastlineEngine';
import { useCartographyStore } from './useCartographyStore';

export function CoastlineControls() {
  const { t } = useTranslation();
  const showToast = useAppStore((s) => s.showToast);
  const layers = useMap2dStore((s) => s.layers);
  const activeLayerId = useMap2dStore((s) => s.activeLayerId);
  const settings = useCartographyStore((s) => s.coastlineSettings);
  const update = useCartographyStore((s) => s.updateCoastlineSettings);

  const rasterLayers = layers.filter((l) => l.kind === 'raster');
  const sourceOptions: SelectOption[] = [
    { value: 'active', label: t('carto.activeLayerOption') },
    ...rasterLayers.map((l) => ({ value: l.id, label: l.name })),
  ];

  const targetOptions: SelectOption[] = [
    { value: 'newLayer', label: t('carto.targetNewLayer') },
    { value: 'activeLayer', label: t('carto.targetActiveLayer') },
  ];

  const handleGenerate = () => {
    const mapStore = useMap2dStore.getState();
    const resolvedSourceId =
      settings.sourceLayerId === 'active'
        ? (mapStore.layers.find((l) => l.id === mapStore.activeLayerId && l.kind === 'raster')?.id ??
          rasterLayers[rasterLayers.length - 1]?.id ??
          null)
        : settings.sourceLayerId;

    if (!resolvedSourceId) {
      showToast(t('carto.coastEmptyWarning'));
      return;
    }

    let targetLayerId: string | null = null;
    if (settings.targetMode === 'activeLayer') {
      const targetRes = mapStore.resolveTargetLayer('raster', (i) =>
        t('map2d.rasterLayerPrefix', { index: i }),
      );
      if (!targetRes.ok || !targetRes.layerId) {
        showToast(
          targetRes.reason === 'locked'
            ? t('map2d.layerLockedNotice')
            : t('map2d.layerHiddenNotice'),
        );
        return;
      }
      targetLayerId = targetRes.layerId;
    }

    const res = generateCoastline(resolvedSourceId, targetLayerId, settings);
    if (!res.ok) {
      showToast(t('carto.coastEmptyWarning'));
      return;
    }

    if (res.targetMode === 'newLayer' && res.fullLayerData) {
      mapStore.addRasterLayerWithData(t('carto.coastLayerName'), res.fullLayerData);
    } else if (targetLayerId && res.before && res.after) {
      mapStore.commitRasterStroke(targetLayerId, res.rect, res.before, res.after);
    }
    showToast(t('carto.coastSuccessNotice'));
  };

  const effectiveSource =
    settings.sourceLayerId === 'active' || rasterLayers.some((l) => l.id === settings.sourceLayerId)
      ? settings.sourceLayerId
      : 'active';

  return (
    <div className="space-y-2 rounded-[5px] border border-border bg-surface p-2 text-[11px]">
      <div className="space-y-1">
        <span className="text-[10px] text-muted">{t('carto.coastSourceLayer')}</span>
        <SelectField
          value={effectiveSource}
          options={sourceOptions}
          onChange={(sourceLayerId) => update({ sourceLayerId })}
          ariaLabel={t('carto.coastSourceLayer')}
        />
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <label className="space-y-1">
          <div className="flex items-center justify-between text-[10px] text-muted">
            <span>{t('carto.coastWidth')}</span>
            <span className="font-mono text-foreground">{settings.strokeWidth}px</span>
          </div>
          <input
            type="range"
            min={1}
            max={8}
            step={1}
            value={settings.strokeWidth}
            onChange={(e) => update({ strokeWidth: Number(e.target.value) })}
            className="wb-slider w-full"
          />
        </label>
        <label className="space-y-1">
          <div className="flex items-center justify-between text-[10px] text-muted">
            <span>{t('carto.rippleRings')}</span>
            <span className="font-mono text-foreground">{settings.rippleRings}</span>
          </div>
          <input
            type="range"
            min={0}
            max={3}
            step={1}
            value={settings.rippleRings}
            onChange={(e) => update({ rippleRings: Number(e.target.value) })}
            className="wb-slider w-full"
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <label className="flex items-center justify-between gap-1 rounded-[4px] border border-border bg-input px-1.5 py-1">
          <span className="truncate text-[10px] text-muted">{t('carto.inkColor')}</span>
          <input
            type="color"
            value={settings.strokeColor}
            onChange={(e) => update({ strokeColor: e.target.value })}
            className="h-4 w-5 cursor-pointer border-0 bg-transparent p-0"
          />
        </label>
        <label className="flex items-center justify-between gap-1 rounded-[4px] border border-border bg-input px-1.5 py-1">
          <span className="truncate text-[10px] text-muted">{t('carto.rippleColor')}</span>
          <input
            type="color"
            value={settings.rippleColor}
            onChange={(e) => update({ rippleColor: e.target.value })}
            className="h-4 w-5 cursor-pointer border-0 bg-transparent p-0"
          />
        </label>
      </div>

      <div className="space-y-1">
        <span className="text-[10px] text-muted">{t('carto.coastTarget')}</span>
        <SelectField
          value={settings.targetMode}
          options={targetOptions}
          onChange={(val) => update({ targetMode: val as CoastlineTargetMode })}
          ariaLabel={t('carto.coastTarget')}
        />
      </div>

      <button
        type="button"
        data-testid="btn-generate-coastline"
        disabled={!activeLayerId && rasterLayers.length === 0}
        onClick={handleGenerate}
        className="flex h-7 w-full items-center justify-center gap-1.5 rounded-[4px] bg-accent px-2 text-[11px] font-semibold text-accent-foreground transition-colors hover:bg-accent-hover disabled:opacity-45"
      >
        <Waves className="h-3.5 w-3.5" />
        <span>{t('carto.generateCoastline')}</span>
      </button>
    </div>
  );
}

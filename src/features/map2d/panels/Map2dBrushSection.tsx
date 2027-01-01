import { memo, useRef } from 'react';
import { Circle, Grid2x2, Paintbrush, Plus, Sparkles, Square } from 'lucide-react';
import { SelectField, type SelectOption } from '../../../shared/components/SelectField';
import { useAppStore } from '../../../shared/store/useAppStore';
import { useTranslation } from '../../../shared/i18n';
import { registerCustomBrushFromFile } from '../canvas/customBrushRegistry';
import type { SymmetryMode } from '../cartography/symmetryMath';
import { useCartographyStore } from '../cartography/useCartographyStore';
import { useMap2dStore } from '../store/useMap2dStore';
import type { BrushTip } from '../types';

export const Map2dBrushSection = memo(function Map2dBrushSection() {
  const { t } = useTranslation();
  const showToast = useAppStore((state) => state.showToast);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeTool = useMap2dStore((state) => state.activeTool);
  const brushTip = useMap2dStore((state) => state.brushTip);
  const brushOpacity = useMap2dStore((state) => state.brushOpacity);
  const brushSize = useMap2dStore((state) => state.brushSize);
  const customBrushes = useMap2dStore((state) => state.customBrushes);
  const selectedCustomBrushId = useMap2dStore((state) => state.selectedCustomBrushId);

  const setActiveTool = useMap2dStore((state) => state.setActiveTool);
  const setBrushTip = useMap2dStore((state) => state.setBrushTip);
  const setBrushOpacity = useMap2dStore((state) => state.setBrushOpacity);
  const setBrushSize = useMap2dStore((state) => state.setBrushSize);
  const addCustomBrush = useMap2dStore((state) => state.addCustomBrush);
  const selectCustomBrush = useMap2dStore((state) => state.selectCustomBrush);
  const symmetryMode = useCartographyStore((state) => state.symmetryMode);
  const setSymmetryMode = useCartographyStore((state) => state.setSymmetryMode);

  const symmetryOptions: SelectOption[] = [
    { value: 'off', label: t('carto.symOff') },
    { value: 'vertical', label: t('carto.symVertical') },
    { value: 'horizontal', label: t('carto.symHorizontal') },
    { value: 'quad', label: t('carto.symQuad') },
    { value: 'radial6', label: t('carto.symRadial6') },
    { value: 'radial8', label: t('carto.symRadial8') },
  ];

  const brushTips: ReadonlyArray<{ id: BrushTip; label: string; icon: typeof Circle }> = [
    { id: 'round', label: t('map2d.brushRound'), icon: Circle },
    { id: 'square', label: t('map2d.brushSquare'), icon: Square },
    { id: 'soft', label: t('map2d.brushSoft'), icon: Sparkles },
    { id: 'textured', label: t('map2d.brushTextured'), icon: Grid2x2 },
  ];

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const item = await registerCustomBrushFromFile(file);
      addCustomBrush(item);
      showToast(t('map2d.customBrushAdded', { name: item.name }));
    } catch {
      showToast(t('map2d.customBrushLoadError'));
    }
  };

  return (
    <section className="space-y-2 border-t border-border pt-2.5">
      <div className="flex items-center justify-between gap-1.5">
        <button
          type="button"
          onClick={() => setActiveTool('brush')}
          className={`flex h-7 flex-1 items-center gap-1.5 rounded-[4px] border px-2 text-xs font-semibold transition-colors ${
            activeTool === 'brush'
              ? 'border-accent bg-accent-soft text-foreground'
              : 'border-transparent text-foreground hover:bg-hover'
          }`}
        >
          <Paintbrush className="h-3.5 w-3.5 text-accent" />
          <span>{t('map2d.brush')}</span>
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          title={t('map2d.addBrush')}
          className="flex h-6 shrink-0 items-center gap-1 rounded border border-border-strong bg-surface px-1.5 text-[10px] font-medium text-foreground transition-colors hover:border-accent hover:bg-accent-soft"
        >
          <Plus className="h-3 w-3 text-accent" />
          <span>{t('map2d.addBrush')}</span>
        </button>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/webp"
        onChange={(event) => void handleFileChange(event)}
        className="hidden"
      />

      <div className="grid grid-cols-4 gap-1">
        {brushTips.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            title={label}
            aria-label={label}
            onClick={() => {
              setActiveTool('brush');
              setBrushTip(id);
            }}
            className={`flex h-7 items-center justify-center rounded border transition-colors ${
              brushTip === id
                ? 'border-accent bg-accent-soft text-accent'
                : 'border-border bg-surface text-muted hover:bg-hover hover:text-foreground'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
          </button>
        ))}
      </div>

      {customBrushes.length > 0 && (
        <div className="space-y-1">
          <span className="block text-[10px] text-muted">{t('map2d.customBrushes')}</span>
          <div className="grid grid-cols-4 gap-1">
            {customBrushes.map((brush) => {
              const isSelected =
                activeTool === 'brush' &&
                brushTip === 'custom' &&
                selectedCustomBrushId === brush.id;
              return (
                <button
                  key={brush.id}
                  type="button"
                  title={brush.name}
                  aria-label={brush.name}
                  onClick={() => selectCustomBrush(brush.id)}
                  className={`flex h-9 items-center justify-center rounded border p-0.5 transition-colors ${
                    isSelected
                      ? 'border-accent bg-accent-soft'
                      : 'border-border bg-surface hover:border-border-strong hover:bg-hover'
                  }`}
                >
                  <span className="flex h-full w-full items-center justify-center rounded-[3px] border border-border bg-input">
                    <img
                      src={brush.previewUrl}
                      alt={brush.name}
                      className="max-h-7 max-w-7 object-contain"
                    />
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-1.5">
        <label className="space-y-1">
          <span className="block text-[10px] text-muted">{t('map2d.opacity')}</span>
          <input
            type="number"
            min={0}
            max={100}
            value={brushOpacity}
            onChange={(event) => setBrushOpacity(Number(event.target.value))}
            className="h-7 w-full rounded-[4px] border border-border-strong bg-input px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent"
          />
        </label>
        <label className="space-y-1">
          <span className="block text-[10px] text-muted">
            {t('map2d.brushSize')} ({t('common.pixels')})
          </span>
          <input
            type="number"
            min={1}
            max={512}
            value={brushSize}
            onChange={(event) => setBrushSize(Number(event.target.value))}
            className="h-7 w-full rounded-[4px] border border-border-strong bg-input px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent"
          />
        </label>
      </div>

      <div className="space-y-1">
        <span className="block text-[10px] text-muted">{t('carto.symmetryLabel')}</span>
        <SelectField
          value={symmetryMode}
          options={symmetryOptions}
          onChange={(val) => setSymmetryMode(val as SymmetryMode)}
          ariaLabel={t('carto.symmetryLabel')}
        />
      </div>
    </section>
  );
});

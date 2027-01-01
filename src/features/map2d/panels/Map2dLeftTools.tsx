import {
  Eraser,
  Hand,
  Lasso,
  Layers2,
  MousePointerClick,
  Square,
  X,
} from 'lucide-react';
import { SelectField, type SelectOption } from '../../../shared/components/SelectField';
import { useTranslation } from '../../../shared/i18n';
import { Map2dCartographySection } from '../cartography/Map2dCartographySection';
import type { SymmetryMode } from '../cartography/symmetryMath';
import { useCartographyStore } from '../cartography/useCartographyStore';
import { useMap2dStore } from '../store/useMap2dStore';
import type { EraserStyle, Map2dTool } from '../types';
import { Map2dBrushSection } from './Map2dBrushSection';
import { Map2dFillSection } from './Map2dFillSection';
import { Map2dMorphSection } from './Map2dMorphSection';
import { Map2dStampSection } from './Map2dStampSection';
import { Map2dWriteSection } from './Map2dWriteSection';

export function Map2dLeftTools() {
  const { t } = useTranslation();

  const activeTool = useMap2dStore((state) => state.activeTool);
  const eraserStyle = useMap2dStore((state) => state.eraserStyle);
  const eraserOpacity = useMap2dStore((state) => state.eraserOpacity);
  const eraserSize = useMap2dStore((state) => state.eraserSize);
  const hasSelection = useMap2dStore(
    (state) => state.selectedNodeIds.length > 0 || state.activeAreaSelection !== null,
  );
  const clearSelection = useMap2dStore((state) => state.clearSelection);

  const setActiveTool = useMap2dStore((state) => state.setActiveTool);
  const setEraserStyle = useMap2dStore((state) => state.setEraserStyle);
  const setEraserOpacity = useMap2dStore((state) => state.setEraserOpacity);
  const setEraserSize = useMap2dStore((state) => state.setEraserSize);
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

  const selectionTools: ReadonlyArray<{ id: Map2dTool; label: string; icon: typeof Lasso }> = [
    { id: 'lasso', label: t('map2d.toolLasso'), icon: Lasso },
    { id: 'square', label: t('map2d.toolSquare'), icon: Square },
    { id: 'singleStamp', label: t('map2d.toolSingleStamp'), icon: MousePointerClick },
    { id: 'multiSelect', label: t('map2d.toolMultiSelect'), icon: Layers2 },
  ];

  const eraserStyles: ReadonlyArray<{ id: EraserStyle; label: string }> = [
    { id: 'soft', label: t('map2d.eraserSoft') },
    { id: 'hard', label: t('map2d.eraserHard') },
    { id: 'square', label: t('map2d.eraserSquare') },
  ];

  return (
    <aside className="wb-scroll h-full w-60 shrink-0 space-y-3 overflow-x-hidden overflow-y-auto border-r border-border bg-panel p-2.5 text-xs">
      <section className="space-y-1.5">
        <div className="flex items-center justify-between gap-1">
          <h3 className="wb-section-title">
            {t('map2d.selectionTools')}
          </h3>
          {hasSelection && (
            <button
              type="button"
              onClick={clearSelection}
              title={`${t('map2d.clearSelection')} (Esc)`}
              className="flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] text-accent hover:bg-accent-soft"
            >
              <X className="h-3 w-3" />
              <span>{t('map2d.clearSelection')}</span>
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {selectionTools.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTool(id)}
              className={`flex flex-col items-center justify-center gap-1 rounded-[4px] border px-2 py-2 text-[11px] font-medium transition-colors ${
                activeTool === id
                  ? 'border-accent bg-accent-soft text-foreground'
                  : 'border-border bg-surface text-muted hover:border-border-strong hover:bg-hover hover:text-foreground'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>
      </section>

      <Map2dBrushSection />

      <Map2dMorphSection />

      <Map2dFillSection />

      <Map2dStampSection />

      <section className="space-y-2 border-t border-border pt-2.5">
        <button
          type="button"
          onClick={() => setActiveTool('eraser')}
          className={`flex h-7 w-full items-center gap-1.5 rounded-[4px] border px-2 text-xs font-semibold transition-colors ${
            activeTool === 'eraser'
              ? 'border-accent bg-accent-soft text-foreground'
              : 'border-transparent text-foreground hover:bg-hover'
          }`}
        >
          <Eraser className="h-3.5 w-3.5 text-accent" />
          <span>{t('map2d.eraser')}</span>
        </button>

        <div className="grid grid-cols-3 gap-1">
          {eraserStyles.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setActiveTool('eraser');
                setEraserStyle(id);
              }}
              className={`h-7 rounded border px-1 text-[10px] font-medium transition-colors ${
                eraserStyle === id
                  ? 'border-accent bg-accent-soft text-foreground'
                  : 'border-border bg-surface text-muted hover:bg-hover hover:text-foreground'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <label className="space-y-1">
            <span className="block text-[10px] text-muted">{t('map2d.opacity')}</span>
            <input
              type="number"
              min={0}
              max={100}
              value={eraserOpacity}
              onChange={(event) => setEraserOpacity(Number(event.target.value))}
              className="h-7 w-full rounded border border-border-strong bg-surface px-2 text-[11px] text-foreground outline-none focus:border-accent"
            />
          </label>
          <label className="space-y-1">
            <span className="block text-[10px] text-muted">
              {t('map2d.eraserSize')} ({t('common.pixels')})
            </span>
            <input
              type="number"
              min={1}
              max={512}
              value={eraserSize}
              onChange={(event) => setEraserSize(Number(event.target.value))}
              className="h-7 w-full rounded border border-border-strong bg-surface px-2 text-[11px] text-foreground outline-none focus:border-accent"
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

      <Map2dCartographySection />

      <section className="border-t border-border pt-2.5">
        <button
          type="button"
          onClick={() => setActiveTool('pan')}
          className={`flex h-8 w-full items-center gap-2 rounded-[4px] border px-2.5 text-xs font-semibold transition-colors ${
            activeTool === 'pan'
              ? 'border-accent bg-accent-soft text-foreground'
              : 'border-border bg-surface text-foreground hover:bg-hover'
          }`}
        >
          <Hand className="h-3.5 w-3.5 text-accent" />
          <span>{t('map2d.panTool')}</span>
        </button>
      </section>

      <Map2dWriteSection />
    </aside>
  );
}

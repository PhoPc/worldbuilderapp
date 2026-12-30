import { useTranslation } from '../../../shared/i18n';
import type { Map2dLayerItem } from '../types';
import type { Export2dSettings, ExportRenderResult } from './exportTypes';

interface ExportPreviewColumnProps {
  layers: readonly Map2dLayerItem[];
  settings: Export2dSettings;
  result: ExportRenderResult | null;
  isRendering: boolean;
  onUpdate: (patch: Partial<Export2dSettings>) => void;
}

export function ExportPreviewColumn({
  layers,
  settings,
  result,
  isRendering,
  onUpdate,
}: ExportPreviewColumnProps) {
  const { t } = useTranslation();

  const toggleLayer = (layerId: string) => {
    const exists = settings.selectedLayerIds.includes(layerId);
    const next = exists
      ? settings.selectedLayerIds.filter((id) => id !== layerId)
      : [...settings.selectedLayerIds, layerId];
    onUpdate({ selectedLayerIds: next });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="space-y-1.5">
        <h3 className="text-[11px] font-semibold tracking-wider text-muted uppercase">
          {t('export2d.livePreview')}
        </h3>
        <div className="wb-canvas-checker relative flex h-44 w-full items-center justify-center overflow-hidden rounded-lg border border-border-strong p-2">
          {result?.previewUrl ? (
            <img
              src={result.previewUrl}
              alt={t('export2d.livePreview')}
              className="max-h-full max-w-full rounded-sm object-contain shadow-md"
              style={{
                imageRendering: settings.resampling === 'sharp' ? 'pixelated' : 'auto',
                opacity: isRendering ? 0.65 : 1,
              }}
            />
          ) : (
            <span className="text-[11px] text-muted">{t('export2d.calculating')}</span>
          )}
        </div>
        <div className="space-y-0.5 font-mono text-[11px] text-muted">
          <p>
            {t('export2d.originalSize')}:{' '}
            <span className="text-foreground">
              {result ? `${result.sourceWidth} × ${result.sourceHeight}` : '—'}
            </span>
          </p>
          <p>
            {t('export2d.exportSize')}:{' '}
            <span className="text-foreground">
              {settings.width} × {settings.height}
            </span>
          </p>
          {result?.isEmpty && (
            <p className="font-sans text-[10px] text-danger">{t('export2d.emptyCanvasWarning')}</p>
          )}
        </div>
      </div>

      <div className="space-y-2 border-t border-border pt-2.5">
        <h3 className="text-[11px] font-semibold tracking-wider text-muted uppercase">
          {t('export2d.exportContent')}
        </h3>
        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={() => onUpdate({ contentMode: 'all' })}
            className={`h-7 rounded border px-1.5 text-[11px] font-medium transition-colors ${
              settings.contentMode === 'all'
                ? 'border-accent bg-accent-soft text-foreground'
                : 'border-border bg-surface text-muted hover:bg-hover hover:text-foreground'
            }`}
          >
            {t('export2d.allLayers')}
          </button>
          <button
            type="button"
            onClick={() => onUpdate({ contentMode: 'selected' })}
            className={`h-7 rounded border px-1.5 text-[11px] font-medium transition-colors ${
              settings.contentMode === 'selected'
                ? 'border-accent bg-accent-soft text-foreground'
                : 'border-border bg-surface text-muted hover:bg-hover hover:text-foreground'
            }`}
          >
            {t('export2d.layerSelection')}
          </button>
        </div>

        {settings.contentMode === 'selected' && (
          <ul className="wb-scroll max-h-32 space-y-1 overflow-y-auto rounded-md border border-border bg-surface p-1.5">
            {[...layers].reverse().map((layer) => {
              const checked = settings.selectedLayerIds.includes(layer.id);
              return (
                <li key={layer.id}>
                  <label className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 text-[11px] hover:bg-hover">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleLayer(layer.id)}
                      className="accent-accent"
                    />
                    <span className="min-w-0 flex-1 truncate text-foreground">{layer.name}</span>
                    <span className="shrink-0 text-[9px] text-muted uppercase">
                      {layer.kind === 'raster' ? t('map2d.layerRaster') : t('map2d.layerObject')}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

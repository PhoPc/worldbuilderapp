import { Download, Loader2, RefreshCw } from 'lucide-react';
import { useTranslation } from '../../../shared/i18n';
import type { MinimapRenderResult, MinimapSettings } from './minimapTypes';

interface MinimapPreviewColumnProps {
  settings: MinimapSettings;
  result: MinimapRenderResult | null;
  isRendering: boolean;
  onRefresh: () => void;
  onCancel: () => void;
  onExport: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function MinimapPreviewColumn({
  settings,
  result,
  isRendering,
  onRefresh,
  onCancel,
  onExport,
}: MinimapPreviewColumnProps) {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col justify-between gap-3">
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="wb-section-title">
            {t('minimap.livePreview')}
          </span>
          <button
            type="button"
            disabled={isRendering}
            onClick={onRefresh}
            className="flex h-6 items-center gap-1 rounded-[4px] border border-border-strong bg-surface px-2 text-[10px] font-medium text-foreground hover:bg-hover disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${isRendering ? 'animate-spin' : ''}`} />
            <span>{t('minimap.refreshPreview')}</span>
          </button>
        </div>

        <div className="wb-canvas-checker relative flex aspect-square max-h-[340px] w-full items-center justify-center overflow-hidden rounded-[5px] border border-border-strong p-2">
          {result ? (
            <img
              src={result.previewUrl}
              alt={t('minimap.livePreview')}
              className="max-h-full max-w-full rounded-[3px] object-contain"
            />
          ) : (
            <Loader2 className="h-5 w-5 animate-spin text-muted" />
          )}
          {isRendering && result && (
            <div className="absolute right-2 bottom-2 flex items-center gap-1 rounded-[4px] border border-border-strong bg-panel/92 px-2 py-0.5 text-[10px] text-muted backdrop-blur-md">
              <Loader2 className="h-3 w-3 animate-spin" />
              <span>{t('minimap.rendering')}</span>
            </div>
          )}
        </div>

        {result && (
          <div className="grid grid-cols-2 gap-1.5 rounded-[4px] border border-border bg-input/60 p-2 font-mono text-[10px] text-muted">
            <div>
              <span className="block text-[9px] text-subtle uppercase">{t('minimap.dimensions')}</span>
              <span className="text-foreground">
                {result.metadata.widthPx} × {result.metadata.heightPx} px
              </span>
            </div>
            <div>
              <span className="block text-[9px] text-subtle uppercase">{t('minimap.scale')}</span>
              <span className="text-foreground">
                {result.metadata.pixelsPerMeter.toFixed(1)} px/m
              </span>
            </div>
            <div>
              <span className="block text-[9px] text-subtle uppercase">{t('minimap.boundsLabel')}</span>
              <span className="text-foreground">
                X[{result.metadata.minX.toFixed(1)}, {result.metadata.maxX.toFixed(1)}] Z[
                {result.metadata.minZ.toFixed(1)}, {result.metadata.maxZ.toFixed(1)}]
              </span>
            </div>
            <div>
              <span className="block text-[9px] text-subtle uppercase">{t('minimap.sizeLabel')}</span>
              <span className="text-foreground">
                {formatBytes(result.byteSize)} ({settings.format.toUpperCase()})
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
        <button
          type="button"
          onClick={onCancel}
          className="h-8 rounded-[4px] border border-border-strong bg-surface px-3 text-xs font-medium text-foreground hover:bg-hover"
        >
          {t('common.cancel')}
        </button>
        <button
          type="button"
          disabled={!result || isRendering}
          onClick={onExport}
          className="flex h-8 items-center gap-1.5 rounded-[4px] bg-accent px-3.5 text-xs font-semibold text-accent-foreground hover:bg-accent-hover disabled:opacity-50"
        >
          <Download className="h-3.5 w-3.5" />
          <span>{t('level3d.exportMinimap')}</span>
        </button>
      </div>
    </div>
  );
}

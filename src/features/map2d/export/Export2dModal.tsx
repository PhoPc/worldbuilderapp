import { useCallback, useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { Modal } from '../../../shared/components/Modal';
import { useAppStore } from '../../../shared/store/useAppStore';
import { useTranslation } from '../../../shared/i18n';
import { useMap2dStore } from '../store/useMap2dStore';
import { ExportDimensionsColumn } from './ExportDimensionsColumn';
import { ExportFormatColumn } from './ExportFormatColumn';
import { ExportPreviewColumn } from './ExportPreviewColumn';
import {
  compositeMapLayers,
  extractScopedCanvas,
  formatByteSize,
  renderExportOutput,
  triggerBlobDownload,
} from './exportEngine';
import type { Export2dSettings, ExportRenderResult } from './exportTypes';

const PREVIEW_DEBOUNCE_MS = 150;

export function Export2dModal() {
  const { t } = useTranslation();
  const showToast = useAppStore((state) => state.showToast);

  const isOpen = useMap2dStore((state) => state.isExportModalOpen);
  const closeExportModal = useMap2dStore((state) => state.closeExportModal);
  const projectName = useMap2dStore((state) => state.projectName);
  const mapWidth = useMap2dStore((state) => state.width);
  const mapHeight = useMap2dStore((state) => state.height);
  const layers = useMap2dStore((state) => state.layers);
  const objectNodes = useMap2dStore((state) => state.objectNodes);
  const areaSelection = useMap2dStore((state) => state.activeAreaSelection);

  const [settings, setSettings] = useState<Export2dSettings>(() => ({
    contentMode: 'all',
    selectedLayerIds: [],
    width: 1920,
    height: 1080,
    lockRatio: true,
    scope: 'allCanvas',
    fitMode: 'stretch',
    resampling: 'soft',
    transparentBackground: true,
    format: 'png',
    quality: 90,
    lossless: true,
    fileName: 'map-export',
  }));
  const [sourceSize, setSourceSize] = useState({ width: 1920, height: 1080 });
  const [result, setResult] = useState<ExportRenderResult | null>(null);
  const [isRendering, setIsRendering] = useState(false);

  const requestIdRef = useRef(0);
  const previewUrlRef = useRef<string | null>(null);

  const revokePreview = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!isOpen) {
      revokePreview();
      setResult(null);
      return;
    }
    const visibleIds = layers.filter((layer) => layer.visible).map((layer) => layer.id);
    const defaultName =
      projectName.trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-_]/g, '') ||
      'map-export';
    setSettings({
      contentMode: 'all',
      selectedLayerIds: visibleIds,
      width: mapWidth,
      height: mapHeight,
      lockRatio: true,
      scope: 'allCanvas',
      fitMode: 'stretch',
      resampling: 'soft',
      transparentBackground: true,
      format: 'png',
      quality: 90,
      lossless: true,
      fileName: defaultName,
    });
    setSourceSize({ width: mapWidth, height: mapHeight });
  }, [isOpen, layers, mapHeight, mapWidth, projectName, revokePreview]);

  useEffect(() => {
    if (!isOpen) return;
    const reqId = (requestIdRef.current += 1);
    setIsRendering(true);

    const timer = window.setTimeout(() => {
      const includedIds = new Set(
        settings.contentMode === 'all'
          ? layers.filter((layer) => layer.visible).map((layer) => layer.id)
          : settings.selectedLayerIds,
      );
      const composite = compositeMapLayers(mapWidth, mapHeight, layers, objectNodes, includedIds);
      const effectiveScope =
        settings.scope === 'selectedArea' && !areaSelection ? 'allCanvas' : settings.scope;
      const scoped = extractScopedCanvas(composite, effectiveScope, areaSelection);
      setSourceSize({ width: scoped.canvas.width, height: scoped.canvas.height });

      void renderExportOutput(scoped.canvas, settings, scoped.isEmpty)
        .then((next) => {
          if (requestIdRef.current !== reqId) {
            URL.revokeObjectURL(next.previewUrl);
            return;
          }
          revokePreview();
          previewUrlRef.current = next.previewUrl;
          setResult(next);
          setIsRendering(false);
        })
        .catch(() => {
          if (requestIdRef.current === reqId) {
            setIsRendering(false);
            showToast(t('export2d.exportError'));
          }
        });
    }, PREVIEW_DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [isOpen, settings, layers, objectNodes, mapWidth, mapHeight, areaSelection, revokePreview, showToast, t]);

  useEffect(() => () => revokePreview(), [revokePreview]);

  const handleUpdate = (patch: Partial<Export2dSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const handleExport = () => {
    if (!result) return;
    triggerBlobDownload(result.blob, settings.fileName, settings.format);
    const ext = settings.format;
    const fullName = settings.fileName.toLowerCase().endsWith(`.${ext}`)
      ? settings.fileName
      : `${settings.fileName || 'map-export'}.${ext}`;
    showToast(t('export2d.exportedNotice', { fileName: fullName }));
    closeExportModal();
  };

  return (
    <Modal
      isOpen={isOpen}
      title={t('export2d.title')}
      onClose={closeExportModal}
      maxWidthClass="max-w-5xl"
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        <ExportPreviewColumn
          layers={layers}
          settings={settings}
          result={result}
          isRendering={isRendering}
          onUpdate={handleUpdate}
        />

        <div className="border-t border-border pt-3 md:border-t-0 md:border-l md:pt-0 md:pl-4">
          <ExportDimensionsColumn
            sourceWidth={sourceSize.width}
            sourceHeight={sourceSize.height}
            hasAreaSelection={areaSelection !== null}
            settings={settings}
            onUpdate={handleUpdate}
          />
        </div>

        <div className="border-t border-border pt-3 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-4">
          <ExportFormatColumn settings={settings} onUpdate={handleUpdate} />
        </div>

        <div className="flex flex-col justify-between gap-4 border-t border-border pt-3 md:border-l md:pl-4 lg:border-t-0 lg:pt-0">
          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold tracking-wider text-muted uppercase">
                {t('export2d.exportName')}
              </span>
              <input
                type="text"
                value={settings.fileName}
                onChange={(event) => handleUpdate({ fileName: event.target.value })}
                className="h-8 w-full rounded-md border border-border-strong bg-surface px-2.5 text-xs text-foreground outline-none focus:border-accent"
              />
            </label>

            <div className="rounded-lg border border-border bg-surface p-3 text-xs">
              <p className="text-[10px] font-semibold tracking-wider text-muted uppercase">
                {t('export2d.estimatedSize')}
              </p>
              <p className="mt-1 font-mono text-base font-semibold text-foreground">
                {isRendering && !result
                  ? t('export2d.calculating')
                  : result
                    ? formatByteSize(result.byteSize)
                    : '—'}
              </p>
              <p className="mt-1 font-mono text-[10px] text-subtle">
                {settings.format.toUpperCase()} • {settings.width} × {settings.height} px
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
            <button
              type="button"
              onClick={closeExportModal}
              className="h-8 rounded-md border border-border-strong bg-surface px-3 text-xs font-medium text-foreground transition-colors hover:bg-hover"
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              disabled={!result || isRendering}
              onClick={handleExport}
              className="flex h-8 items-center gap-1.5 rounded-md bg-accent px-3.5 text-xs font-semibold text-accent-foreground transition-colors hover:bg-accent-hover disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{t('export2d.exportButton')}</span>
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Modal } from '../../../shared/components/Modal';
import { useAppStore } from '../../../shared/store/useAppStore';
import { useTranslation } from '../../../shared/i18n';
import { sanitizeExportBaseName, triggerFileDownload } from '../export/export3dEngine';
import { filterVisibleMarkers, filterVisibleObjects, filterVisibleScatters, filterVisibleSplines, filterVisibleTexts } from '../store/level3dGroupHelpers';
import { useLevel3dStore } from '../store/useLevel3dStore';
import { MinimapCameraColumn } from './MinimapCameraColumn';
import { computeSceneElevationRange } from './minimapCamera';
import { disposeMinimapRenderer, renderMinimapOutput } from './minimapEngine';
import { MinimapPreviewColumn } from './MinimapPreviewColumn';
import { MinimapStyleColumn } from './MinimapStyleColumn';
import {
  createDefaultMinimapSettings,
  type MinimapRenderResult,
  type MinimapSettings,
} from './minimapTypes';

const PREVIEW_DEBOUNCE_MS = 180;

export function ExportMinimapModal() {
  const { t } = useTranslation();
  const showToast = useAppStore((state) => state.showToast);

  const isOpen = useLevel3dStore((state) => state.isExportMinimapModalOpen);
  const closeModal = useLevel3dStore((state) => state.closeExportMinimapModal);
  const projectName = useLevel3dStore((state) => state.projectName);
  const objects = useLevel3dStore((state) => state.objects);
  const texts = useLevel3dStore((state) => state.texts);
  const splines = useLevel3dStore((state) => state.splines);
  const scatters = useLevel3dStore((state) => state.scatters);
  const markers = useLevel3dStore((state) => state.markers);
  const groups = useLevel3dStore((state) => state.groups);

  const visibleObjects = useMemo(() => filterVisibleObjects(objects, groups), [objects, groups]);
  const visibleTexts = useMemo(() => filterVisibleTexts(texts, groups), [texts, groups]);
  const visibleSplines = useMemo(() => filterVisibleSplines(splines, groups), [splines, groups]);
  const visibleScatters = useMemo(() => filterVisibleScatters(scatters, groups), [scatters, groups]);
  const visibleMarkers = useMemo(() => filterVisibleMarkers(markers, groups), [markers, groups]);

  const [settings, setSettings] = useState<MinimapSettings>(() =>
    createDefaultMinimapSettings('level'),
  );
  const [result, setResult] = useState<MinimapRenderResult | null>(null);
  const [isRendering, setIsRendering] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const reqIdRef = useRef(0);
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
      disposeMinimapRenderer();
      return;
    }
    const defaults = createDefaultMinimapSettings(sanitizeExportBaseName(projectName, 'level'));
    const range = computeSceneElevationRange(visibleObjects, visibleTexts);
    setSettings({ ...defaults, minY: range.minY, maxY: range.maxY });
  }, [isOpen, projectName, revokePreview]);

  useEffect(() => {
    if (!isOpen) return;
    const reqId = (reqIdRef.current += 1);
    setIsRendering(true);

    const timer = window.setTimeout(() => {
      void renderMinimapOutput(visibleObjects, settings, visibleTexts, visibleSplines, visibleScatters, visibleMarkers)
        .then((next) => {
          if (reqIdRef.current !== reqId) {
            URL.revokeObjectURL(next.previewUrl);
            return;
          }
          revokePreview();
          previewUrlRef.current = next.previewUrl;
          setResult(next);
          setIsRendering(false);
        })
        .catch(() => {
          if (reqIdRef.current === reqId) {
            setIsRendering(false);
            showToast(t('minimap.renderError'));
          }
        });
    }, PREVIEW_DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [isOpen, visibleObjects, visibleTexts, visibleSplines, visibleScatters, visibleMarkers, settings, refreshTick, revokePreview, showToast, t]);

  useEffect(
    () => () => {
      revokePreview();
      disposeMinimapRenderer();
    },
    [revokePreview],
  );

  const handleUpdate = (patch: Partial<MinimapSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const handleExport = () => {
    if (!result) return;
    const baseName = sanitizeExportBaseName(settings.fileName, 'level-minimap');
    const ext = settings.format;
    triggerFileDownload(result.blob, `${baseName}.${ext}`);
    if (settings.exportMetadataJson) {
      const json = JSON.stringify(result.metadata, null, 2);
      triggerFileDownload(new Blob([json], { type: 'application/json' }), `${baseName}.json`);
    }
    showToast(
      t('minimap.exportedNotice', {
        fileName: settings.exportMetadataJson ? `${baseName}.${ext} + .json` : `${baseName}.${ext}`,
      }),
    );
    closeModal();
  };

  return (
    <Modal isOpen={isOpen} title={t('minimap.title')} onClose={closeModal} maxWidthClass="max-w-5xl">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <MinimapCameraColumn
          settings={settings}
          onUpdate={handleUpdate}
          onFitY={() => handleUpdate(computeSceneElevationRange(visibleObjects, visibleTexts))}
        />

        <div className="border-t border-border pt-3 md:border-t-0 md:border-l md:pt-0 md:pl-4">
          <MinimapStyleColumn settings={settings} onUpdate={handleUpdate} />
        </div>

        <div className="border-t border-border pt-3 md:border-t-0 md:border-l md:pt-0 md:pl-4">
          <MinimapPreviewColumn
            settings={settings}
            result={result}
            isRendering={isRendering}
            onRefresh={() => setRefreshTick((v) => v + 1)}
            onCancel={closeModal}
            onExport={handleExport}
          />
        </div>
      </div>
    </Modal>
  );
}

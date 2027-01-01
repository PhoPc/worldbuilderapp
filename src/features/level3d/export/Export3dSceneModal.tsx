import { useMemo, useEffect, useState } from 'react';
import { Box, Download, Loader2 } from 'lucide-react';
import { Modal } from '../../../shared/components/Modal';
import { useAppStore } from '../../../shared/store/useAppStore';
import { useTranslation } from '../../../shared/i18n';
import { isCsgCutout } from '../primitives/csgEngine';
import {
  filterVisibleLights,
  filterVisibleMarkers,
  filterVisibleObjects,
  filterVisibleScatters,
  filterVisibleSplines,
  filterVisibleTexts,
} from '../store/level3dGroupHelpers';
import { useLevel3dStore } from '../store/useLevel3dStore';
import {
  buildSceneLayoutJson,
  exportSceneToGlb,
  sanitizeExportBaseName,
  triggerFileDownload,
} from './export3dEngine';

export function Export3dSceneModal() {
  const { t } = useTranslation();
  const showToast = useAppStore((state) => state.showToast);

  const isOpen = useLevel3dStore((state) => state.isExport3dModalOpen);
  const closeModal = useLevel3dStore((state) => state.closeExport3dModal);
  const projectName = useLevel3dStore((state) => state.projectName);
  const objects = useLevel3dStore((state) => state.objects);
  const lights = useLevel3dStore((state) => state.lights);
  const texts = useLevel3dStore((state) => state.texts);
  const splines = useLevel3dStore((state) => state.splines);
  const scatters = useLevel3dStore((state) => state.scatters);
  const markers = useLevel3dStore((state) => state.markers);
  const groups = useLevel3dStore((state) => state.groups);
  const environment = useLevel3dStore((state) => state.environment);
  const customAssets = useLevel3dStore((state) => state.customAssets);

  const visibleObjects = useMemo(() => filterVisibleObjects(objects, groups), [objects, groups]);
  const exportableObjects = useMemo(() => visibleObjects.filter((o) => !isCsgCutout(o)), [visibleObjects]);
  const visibleLights = useMemo(() => filterVisibleLights(lights, groups), [lights, groups]);
  const visibleTexts = useMemo(() => filterVisibleTexts(texts, groups), [texts, groups]);
  const visibleSplines = useMemo(() => filterVisibleSplines(splines, groups), [splines, groups]);
  const visibleScatters = useMemo(() => filterVisibleScatters(scatters, groups), [scatters, groups]);
  const visibleMarkers = useMemo(() => filterVisibleMarkers(markers, groups), [markers, groups]);

  const [fileName, setFileName] = useState('level-export');
  const [includeJson, setIncludeJson] = useState(true);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setFileName(sanitizeExportBaseName(projectName, 'level-export'));
    }
  }, [isOpen, projectName]);

  const primitiveCount = exportableObjects.filter((item) => item.kind !== 'custom').length;
  const customCount = exportableObjects.filter((item) => item.kind === 'custom').length;

  const handleExport = async () => {
    const baseName = sanitizeExportBaseName(fileName, 'level-export');
    setIsExporting(true);
    try {
      const glbBlob = await exportSceneToGlb(visibleObjects, visibleTexts, visibleSplines, visibleScatters);
      triggerFileDownload(glbBlob, `${baseName}.glb`);
      if (includeJson) {
        const jsonText = buildSceneLayoutJson(projectName, exportableObjects, customAssets, visibleLights, environment, visibleTexts, visibleSplines, visibleScatters, visibleMarkers);
        triggerFileDownload(new Blob([jsonText], { type: 'application/json' }), `${baseName}.json`);
      }
      showToast(
        t('export3d.exportedNotice', {
          fileName: includeJson ? `${baseName}.glb + .json` : `${baseName}.glb`,
        }),
      );
      closeModal();
    } catch {
      showToast(t('export3d.exportError'));
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} title={t('export3d.title')} onClose={closeModal} maxWidthClass="max-w-md">
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-[5px] border border-border bg-surface p-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[4px] bg-accent-soft text-accent">
            <Box className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0 flex-1 space-y-0.5 text-xs">
            <p className="font-semibold text-foreground">{t('export3d.summaryTitle')}</p>
            <p className="text-[11px] text-muted">
              {t('export3d.summaryStats', {
                total: exportableObjects.length,
                primitives: primitiveCount,
                custom: customCount,
              })}
            </p>
            <p className="text-[10px] text-subtle">{t('export3d.excludesHint')}</p>
          </div>
        </div>

        <label className="block space-y-1">
          <span className="wb-section-title">
            {t('export3d.fileName')}
          </span>
          <div className="flex items-center overflow-hidden rounded-[4px] border border-border-strong bg-input focus-within:border-accent">
            <input
              type="text"
              value={fileName}
              onChange={(event) => setFileName(event.target.value)}
              className="h-8 min-w-0 flex-1 bg-transparent px-2.5 text-xs text-foreground outline-none"
            />
            <span className="border-l border-border bg-panel px-2.5 font-mono text-[11px] text-muted">
              .glb
            </span>
          </div>
        </label>

        <label className="flex cursor-pointer items-center gap-2 rounded-[4px] border border-border bg-surface px-3 py-2 text-xs hover:border-border-strong">
          <input
            type="checkbox"
            checked={includeJson}
            onChange={(event) => setIncludeJson(event.target.checked)}
          />
          <span className="flex-1 text-foreground">{t('export3d.includeJson')}</span>
          <span className="font-mono text-[10px] text-muted">.json</span>
        </label>

        <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
          <button
            type="button"
            disabled={isExporting}
            onClick={closeModal}
            className="h-8 rounded-[4px] border border-border-strong bg-surface px-3 text-xs font-medium text-foreground hover:bg-hover disabled:opacity-50"
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            disabled={isExporting || (exportableObjects.length === 0 && visibleSplines.length === 0 && visibleScatters.length === 0)}
            onClick={() => void handleExport()}
            className="flex h-8 items-center gap-1.5 rounded-[4px] bg-accent px-3.5 text-xs font-semibold text-accent-foreground hover:bg-accent-hover disabled:opacity-50"
          >
            {isExporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span>{isExporting ? t('export3d.exporting') : t('export3d.exportButton')}</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}

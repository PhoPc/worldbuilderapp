import { useEffect, useRef } from 'react';
import type { TranslationKey } from '../shared/i18n';
import { getDesktopApi } from '../shared/storage/desktopBridge';
import type { ProjectType } from '../shared/types/app';
import { loadProjectBlob } from './projectCoordinator';

type TranslateFn = (key: TranslationKey, params?: Record<string, string | number>) => string;

function detectProjectTypeFromPath(filePath: string): ProjectType | undefined {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.wb2d')) return 'map2d';
  if (lower.endsWith('.wb3d')) return 'level3d';
  return undefined;
}

export function useStartupDesktopProject(translate: TranslateFn): void {
  const handledRef = useRef(false);

  useEffect(() => {
    if (handledRef.current) return;
    handledRef.current = true;

    const api = getDesktopApi();
    if (!api) return;

    void api
      .takeStartupProjectPath()
      .then(async (filePath) => {
        if (!filePath) return;
        const expectedType = detectProjectTypeFromPath(filePath);
        if (!expectedType) return;
        const file = await api.readFileAtPath(filePath);
        const blob = new Blob([file.data]);
        await loadProjectBlob(blob, expectedType, translate, {
          desktopPath: file.filePath,
          fileName: file.fileName,
        });
      })
      .catch(() => {
        // Ignore invalid or unreadable startup CLI path silently
      });
  }, [translate]);
}

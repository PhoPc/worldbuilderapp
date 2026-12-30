import { memo } from 'react';
import { useTranslation } from '../../../shared/i18n';
import { useMap2dStore } from '../store/useMap2dStore';

export const Map2dViewportStatusBar = memo(function Map2dViewportStatusBar() {
  const { t } = useTranslation();

  const width = useMap2dStore((state) => state.width);
  const height = useMap2dStore((state) => state.height);
  const zoom = useMap2dStore((state) => state.zoom);
  const activeLayerName = useMap2dStore(
    (state) => state.layers.find((l) => l.id === state.activeLayerId)?.name ?? '',
  );
  const selectedCount = useMap2dStore((state) => state.selectedNodeIds.length);
  const hasAreaSelection = useMap2dStore((state) => state.activeAreaSelection !== null);

  return (
    <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2 rounded-[4px] border border-border-strong bg-panel/92 px-2.5 py-1 font-mono text-[11px] text-muted backdrop-blur-md">
      <span>
        {width} × {height} {t('common.pixels')}
      </span>
      <span className="text-subtle">•</span>
      <span>{Math.round(zoom)}%</span>
      {activeLayerName && (
        <>
          <span className="text-subtle">•</span>
          <span className="font-sans text-foreground">{activeLayerName}</span>
        </>
      )}
      {selectedCount > 0 && (
        <>
          <span className="text-subtle">•</span>
          <span className="font-sans text-accent">
            {t('map2d.selectedCount', { count: selectedCount })}
          </span>
        </>
      )}
      {hasAreaSelection && (
        <>
          <span className="text-subtle">•</span>
          <span className="font-sans text-accent">{t('map2d.areaSelected')}</span>
        </>
      )}
    </div>
  );
});

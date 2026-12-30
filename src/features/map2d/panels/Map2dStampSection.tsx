import { Stamp, Trash2 } from 'lucide-react';
import { useTranslation } from '../../../shared/i18n';
import { useMap2dStore } from '../store/useMap2dStore';

export function Map2dStampSection() {
  const { t } = useTranslation();

  const activeTool = useMap2dStore((state) => state.activeTool);
  const stampSize = useMap2dStore((state) => state.stampSize);
  const stampRotation = useMap2dStore((state) => state.stampRotation);
  const stampRandomAngle = useMap2dStore((state) => state.stampRandomAngle);
  const selectedNodeCount = useMap2dStore((state) => state.selectedNodeIds.length);

  const setActiveTool = useMap2dStore((state) => state.setActiveTool);
  const setStampSize = useMap2dStore((state) => state.setStampSize);
  const setStampRotation = useMap2dStore((state) => state.setStampRotation);
  const setStampRandomAngle = useMap2dStore((state) => state.setStampRandomAngle);
  const deleteSelectedNodes = useMap2dStore((state) => state.deleteSelectedNodes);

  return (
    <section className="space-y-2 border-t border-border pt-2.5">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setActiveTool('stamp')}
          className={`flex h-8 min-w-0 flex-1 items-center gap-2 rounded-[4px] border px-2.5 text-xs font-semibold transition-colors ${
            activeTool === 'stamp'
              ? 'border-accent bg-accent-soft text-foreground'
              : 'border-border bg-surface text-foreground hover:bg-hover'
          }`}
        >
          <Stamp className="h-3.5 w-3.5 shrink-0 text-accent" />
          <span className="truncate">{t('map2d.stampTool')}</span>
        </button>

        {selectedNodeCount > 0 && activeTool !== 'write' && (
          <button
            type="button"
            onClick={deleteSelectedNodes}
            title={t('map2d.selectedNodesDeleteHint')}
            aria-label={t('map2d.selectedNodesDeleteHint')}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] border border-border-strong bg-surface text-muted transition-colors hover:border-danger hover:bg-danger-soft hover:text-danger"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {activeTool === 'stamp' && (
        <div className="space-y-2 rounded-[4px] border border-border bg-surface p-2">
          <div className="grid grid-cols-2 gap-1.5">
            <label className="space-y-1">
              <span className="block text-[10px] text-muted">
                {t('map2d.stampSize')} ({t('common.pixels')})
              </span>
              <input
                type="number"
                min={16}
                max={1024}
                value={stampSize}
                onChange={(event) => setStampSize(Number(event.target.value))}
                className="h-7 w-full rounded border border-border-strong bg-panel px-2 text-[11px] text-foreground outline-none focus:border-accent"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-[10px] text-muted">{t('map2d.stampRotation')}</span>
              <input
                type="number"
                min={0}
                max={359}
                disabled={stampRandomAngle}
                value={stampRotation}
                onChange={(event) => setStampRotation(Number(event.target.value))}
                className="h-7 w-full rounded border border-border-strong bg-panel px-2 text-[11px] text-foreground outline-none focus:border-accent disabled:opacity-50"
              />
            </label>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-[11px] text-foreground">
            <input
              type="checkbox"
              checked={stampRandomAngle}
              onChange={(event) => setStampRandomAngle(event.target.checked)}
              className="accent-accent"
            />
            <span>{t('map2d.stampRandomAngle')}</span>
          </label>
        </div>
      )}
    </section>
  );
}

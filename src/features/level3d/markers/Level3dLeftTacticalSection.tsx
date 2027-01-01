import { Ruler, Scan, Shield, UserRound, Waypoints } from 'lucide-react';
import { useTranslation } from '../../../shared/i18n';
import { LEVEL3D_DND_MIME } from '../scene/viewportDropHelper';
import { useLevel3dStore } from '../store/useLevel3dStore';
import type { MarkerDrawMode } from './markerTypes';

function startMarkerDrag(
  event: React.DragEvent<HTMLButtonElement>,
  kind: 'spawn' | 'trigger',
  label: string,
) {
  const serialized = JSON.stringify({ type: 'marker', kind, label });
  event.dataTransfer.setData(LEVEL3D_DND_MIME, serialized);
  event.dataTransfer.setData('text/plain', `wb3d-item:${serialized}`);
  event.dataTransfer.effectAllowed = 'copy';
}

export function Level3dLeftTacticalSection() {
  const { t } = useTranslation();

  const activeTool = useLevel3dStore((s) => s.activeTool);
  const markerDrawMode = useLevel3dStore((s) => s.markerDrawMode);
  const addSpawnMarker = useLevel3dStore((s) => s.addSpawnMarker);
  const addTriggerMarker = useLevel3dStore((s) => s.addTriggerMarker);
  const startMarkerTool = useLevel3dStore((s) => s.startMarkerTool);
  const startRulerTool = useLevel3dStore((s) => s.startRulerTool);
  const setActiveTool = useLevel3dStore((s) => s.setActiveTool);

  const drawTools: ReadonlyArray<{ mode: MarkerDrawMode; label: string; icon: typeof Shield }> = [
    { mode: 'cover', label: t('markers.coverLine'), icon: Shield },
    { mode: 'patrol', label: t('markers.patrolPath'), icon: Waypoints },
  ];

  const isRulerActive = activeTool === 'ruler';

  return (
    <section className="space-y-1.5 border-t border-border pt-2.5">
      <h3 className="wb-section-title">{t('markers.tacticalSection')}</h3>

      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          draggable
          onDragStart={(e) => startMarkerDrag(e, 'spawn', t('markers.spawnPoint'))}
          onClick={() => addSpawnMarker(t('markers.spawnPoint'), 'player')}
          title={`${t('markers.spawnPoint')} — ${t('level3d.dragCustomObjectHint')}`}
          className="flex flex-col items-center justify-center gap-1 rounded-[4px] border border-border bg-surface px-1.5 py-2 text-center text-[10px] font-medium leading-tight text-muted hover:border-accent hover:bg-accent-soft hover:text-foreground"
        >
          <UserRound className="h-4 w-4 text-emerald-500" />
          <span>{t('markers.spawnShort')}</span>
        </button>

        <button
          type="button"
          draggable
          onDragStart={(e) => startMarkerDrag(e, 'trigger', t('markers.triggerBox'))}
          onClick={() => addTriggerMarker(t('markers.triggerBox'))}
          title={`${t('markers.triggerBox')} — ${t('level3d.dragCustomObjectHint')}`}
          className="flex flex-col items-center justify-center gap-1 rounded-[4px] border border-border bg-surface px-1.5 py-2 text-center text-[10px] font-medium leading-tight text-muted hover:border-accent hover:bg-accent-soft hover:text-foreground"
        >
          <Scan className="h-4 w-4 text-purple-400" />
          <span>{t('markers.triggerShort')}</span>
        </button>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        {drawTools.map(({ mode, label, icon: Icon }) => {
          const isActive = activeTool === 'marker' && markerDrawMode === mode;
          return (
            <button
              key={mode}
              type="button"
              onClick={() => startMarkerTool(mode)}
              title={t('markers.drawHint')}
              className={`flex flex-col items-center justify-center gap-1 rounded-[4px] border px-1 py-1.5 text-[10px] font-medium ${
                isActive
                  ? 'border-accent bg-accent-soft text-foreground'
                  : 'border-border bg-surface text-muted hover:border-border-strong hover:bg-hover hover:text-foreground'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 ${isActive ? 'text-accent' : mode === 'cover' ? 'text-sky-400' : 'text-amber-400'}`} />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => (isRulerActive ? setActiveTool('select') : startRulerTool())}
        title={t('ruler.hint')}
        className={`flex h-8 w-full items-center justify-center gap-2 rounded-[4px] border px-2 text-[11px] font-medium ${
          isRulerActive
            ? 'border-accent bg-accent-soft text-foreground'
            : 'border-border bg-surface text-muted hover:border-border-strong hover:bg-hover hover:text-foreground'
        }`}
      >
        <Ruler className={`h-4 w-4 ${isRulerActive ? 'text-accent' : 'text-foreground'}`} />
        <span>{t('ruler.toolBtn')}</span>
      </button>
    </section>
  );
}

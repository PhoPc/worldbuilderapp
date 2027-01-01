import { Eye, EyeOff, LogOut, PersonStanding } from 'lucide-react';
import { useTranslation } from '../../../shared/i18n';
import { useLevel3dStore } from '../store/useLevel3dStore';
import type { IsoPitchDeg, WalkCameraMode } from './walkTypes';

export function WalkHudBar({ onExitWalk }: { onExitWalk: () => void }) {
  const { t } = useTranslation();
  const walkCameraMode = useLevel3dStore((s) => s.walkCameraMode);
  const walkCrouching = useLevel3dStore((s) => s.walkCrouching);
  const walkShowMarkers = useLevel3dStore((s) => s.walkShowMarkers);
  const walkIsoPitchDeg = useLevel3dStore((s) => s.walkIsoPitchDeg);
  const setWalkCameraMode = useLevel3dStore((s) => s.setWalkCameraMode);
  const setWalkCrouching = useLevel3dStore((s) => s.setWalkCrouching);
  const toggleWalkShowMarkers = useLevel3dStore((s) => s.toggleWalkShowMarkers);
  const setWalkIsoPitchDeg = useLevel3dStore((s) => s.setWalkIsoPitchDeg);

  const modes: ReadonlyArray<{ id: WalkCameraMode; label: string }> = [
    { id: 'fps', label: t('walk.modeFps') },
    { id: 'tps', label: t('walk.modeTps') },
    { id: 'iso', label: t('walk.modeIso') },
  ];

  return (
    <div className="pointer-events-auto absolute top-3 left-1/2 z-20 flex max-w-[calc(100%-24px)] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 rounded-[5px] border border-border-strong bg-panel/94 px-2.5 py-1.5 text-xs shadow-sm backdrop-blur-md">
      <span className="inline-flex shrink-0 items-center gap-1.5 pr-1 leading-none font-semibold text-foreground">
        <PersonStanding className="h-4 w-4 shrink-0 text-accent" />
        <span className="hidden sm:inline">{t('level3d.walkModeActive')}</span>
      </span>

      <div className="flex items-center overflow-hidden rounded-[4px] border border-border-strong bg-input">
        {modes.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setWalkCameraMode(m.id)}
            title={`${m.label} (V)`}
            className={`h-6 px-2 text-[10.5px] font-semibold transition-colors ${
              walkCameraMode === m.id
                ? 'bg-accent text-accent-foreground'
                : 'text-muted hover:bg-hover hover:text-foreground'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {walkCameraMode === 'iso' && (
        <div className="flex items-center overflow-hidden rounded-[4px] border border-border bg-input">
          {([35, 50] as IsoPitchDeg[]).map((deg) => (
            <button
              key={deg}
              type="button"
              onClick={() => setWalkIsoPitchDeg(deg)}
              title={t('walk.isoPitchHint')}
              className={`h-6 px-1.5 font-mono text-[10px] font-medium ${
                walkIsoPitchDeg === deg
                  ? 'bg-accent-soft text-foreground'
                  : 'text-muted hover:bg-hover hover:text-foreground'
              }`}
            >
              {deg}°
            </button>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={() => setWalkCrouching(!walkCrouching)}
        title={t('walk.crouchHint')}
        className={`inline-flex h-6 shrink-0 items-center gap-1 rounded-[4px] border px-2 font-mono text-[10px] font-medium ${
          walkCrouching
            ? 'border-accent bg-accent-soft text-foreground'
            : 'border-border bg-surface text-muted hover:bg-hover hover:text-foreground'
        }`}
      >
        <span>{walkCrouching ? t('walk.crouchLow') : t('walk.crouchStand')}</span>
        <span className="text-[9px] text-subtle">C</span>
      </button>

      <button
        type="button"
        onClick={toggleWalkShowMarkers}
        title={t('walk.showMarkersHint')}
        className={`inline-flex h-6 shrink-0 items-center gap-1 rounded-[4px] border px-2 text-[10px] font-medium ${
          walkShowMarkers
            ? 'border-accent bg-accent-soft text-foreground'
            : 'border-border bg-surface text-muted hover:bg-hover hover:text-foreground'
        }`}
      >
        {walkShowMarkers ? <Eye className="h-3 w-3 text-accent" /> : <EyeOff className="h-3 w-3" />}
        <span className="hidden md:inline">{t('walk.showMarkers')}</span>
        <span className="font-mono text-[9px] text-subtle">M</span>
      </button>

      <button
        type="button"
        onClick={onExitWalk}
        className="inline-flex h-6 shrink-0 items-center justify-center gap-1.5 rounded-[4px] bg-accent px-2.5 text-[11px] leading-none font-semibold whitespace-nowrap text-accent-foreground hover:bg-accent-hover"
      >
        <LogOut className="h-3.5 w-3.5 shrink-0" />
        <span>{t('level3d.exitWalk')}</span>
      </button>
    </div>
  );
}

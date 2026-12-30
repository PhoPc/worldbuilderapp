import { LogOut, PersonStanding } from 'lucide-react';
import { useTranslation } from '../../../shared/i18n';
import type { CameraMode } from '../types';

interface WalkHudOverlayProps {
  cameraMode: CameraMode;
  isDraggingPegman: boolean;
  onStartPegmanDrag: (event: React.PointerEvent<HTMLButtonElement>) => void;
  onClickWalk: () => void;
  onExitWalk: () => void;
}

export function WalkHudOverlay({
  cameraMode,
  isDraggingPegman,
  onStartPegmanDrag,
  onClickWalk,
  onExitWalk,
}: WalkHudOverlayProps) {
  const { t } = useTranslation();

  if (cameraMode === 'walk') {
    return (
      <div className="pointer-events-auto absolute top-3 left-1/2 z-20 flex max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-2.5 rounded-full border border-border-strong bg-panel/92 px-3 py-1.5 text-xs whitespace-nowrap shadow-lg backdrop-blur-sm">
        <span className="inline-flex shrink-0 items-center gap-1.5 leading-none font-semibold text-foreground">
          <PersonStanding className="h-4 w-4 shrink-0 text-accent" />
          <span>{t('level3d.walkModeActive')}</span>
        </span>
        <span className="hidden min-w-0 truncate text-[10px] leading-none text-muted md:inline">
          {t('level3d.walkControlsHint')}
        </span>
        <button
          type="button"
          onClick={onExitWalk}
          className="inline-flex h-7 shrink-0 items-center justify-center gap-1.5 rounded-full bg-accent px-3 text-[11px] leading-none font-semibold whitespace-nowrap text-accent-foreground hover:bg-accent-hover"
        >
          <LogOut className="h-3.5 w-3.5 shrink-0" />
          <span>{t('level3d.exitWalk')}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="pointer-events-auto absolute top-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2">
      <button
        type="button"
        onPointerDown={onStartPegmanDrag}
        onClick={onClickWalk}
        title={t('level3d.pegmanHint')}
        className={`inline-flex h-8 shrink-0 cursor-grab items-center justify-center gap-1.5 rounded-full border px-3 text-xs leading-none font-semibold whitespace-nowrap shadow-md backdrop-blur-sm transition-colors active:cursor-grabbing ${
          isDraggingPegman
            ? 'border-accent bg-accent text-accent-foreground'
            : 'border-border-strong bg-panel/90 text-foreground hover:border-accent hover:bg-accent-soft'
        }`}
      >
        <PersonStanding className="h-4 w-4 shrink-0" />
        <span>{isDraggingPegman ? t('level3d.dropToWalk') : t('level3d.pegmanWalk')}</span>
      </button>
    </div>
  );
}

import { PersonStanding } from 'lucide-react';
import { useTranslation } from '../../../shared/i18n';
import type { CameraMode } from '../types';
import { WalkHudBar } from '../walk/WalkHudBar';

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
    return <WalkHudBar onExitWalk={onExitWalk} />;
  }

  return (
    <div className="pointer-events-auto absolute top-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2">
      <button
        type="button"
        onPointerDown={onStartPegmanDrag}
        onClick={onClickWalk}
        title={t('level3d.pegmanHint')}
        className={`inline-flex h-8 shrink-0 cursor-grab items-center justify-center gap-1.5 rounded-[5px] border px-3 text-xs leading-none font-semibold whitespace-nowrap backdrop-blur-md transition-colors active:cursor-grabbing ${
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

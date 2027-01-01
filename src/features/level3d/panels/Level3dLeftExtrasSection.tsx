import { BrickWall, DoorOpen, Fence, Route, SquareDashed, Trees } from 'lucide-react';
import { useTranslation } from '../../../shared/i18n';
import { Level3dLeftTacticalSection } from '../markers/Level3dLeftTacticalSection';
import { LEVEL3D_DND_MIME } from '../scene/viewportDropHelper';
import { useLevel3dStore } from '../store/useLevel3dStore';
import type { CutoutPresetKind, SplineMode } from '../types';

function startCutoutDrag(event: React.DragEvent<HTMLButtonElement>, preset: CutoutPresetKind, label: string) {
  const serialized = JSON.stringify({ type: 'cutout', preset, label });
  event.dataTransfer.setData(LEVEL3D_DND_MIME, serialized);
  event.dataTransfer.setData('text/plain', `wb3d-item:${serialized}`);
  event.dataTransfer.effectAllowed = 'copy';
}

export function Level3dLeftExtrasSection() {
  const { t } = useTranslation();

  const activeTool = useLevel3dStore((s) => s.activeTool);
  const splineDrawMode = useLevel3dStore((s) => s.splineDrawMode);
  const addCutout = useLevel3dStore((s) => s.addCutout);
  const startSplineTool = useLevel3dStore((s) => s.startSplineTool);
  const startScatterTool = useLevel3dStore((s) => s.startScatterTool);

  const cutouts: ReadonlyArray<{ preset: CutoutPresetKind; label: string; sizeHint: string; icon: typeof DoorOpen }> = [
    { preset: 'door', label: t('csg.doorCutout'), sizeHint: '1.2×2.3m', icon: DoorOpen },
    { preset: 'window', label: t('csg.windowCutout'), sizeHint: '1.6×1.2m', icon: SquareDashed },
  ];

  const splineModes: ReadonlyArray<{ mode: SplineMode; label: string; icon: typeof Route }> = [
    { mode: 'road', label: t('spline.modeRoad'), icon: Route },
    { mode: 'wall', label: t('spline.modeWall'), icon: BrickWall },
    { mode: 'fence', label: t('spline.modeFence'), icon: Fence },
  ];

  return (
    <>
      <section className="space-y-1.5 border-t border-border pt-2.5">
        <h3 className="wb-section-title">{t('csg.cutoutsSection')}</h3>
        <div className="grid grid-cols-2 gap-1.5">
          {cutouts.map(({ preset, label, sizeHint, icon: Icon }) => (
            <button
              key={preset}
              type="button"
              draggable
              onDragStart={(event) => startCutoutDrag(event, preset, label)}
              onClick={() => addCutout(preset, label)}
              title={`${label} (${sizeHint}) — ${t('level3d.dragCustomObjectHint')}`}
              className="flex flex-col items-center justify-center gap-1 rounded-[4px] border border-dashed border-accent/60 bg-accent-soft/40 px-1.5 py-2 text-center text-[10px] font-medium leading-tight text-foreground hover:border-accent hover:bg-accent-soft"
            >
              <Icon className="h-4 w-4 text-accent" />
              <span>{label}</span>
              <span className="font-mono text-[8px] text-subtle">{sizeHint}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-1.5 border-t border-border pt-2.5">
        <h3 className="wb-section-title">{t('spline.toolSection')}</h3>
        <div className="grid grid-cols-3 gap-1">
          {splineModes.map(({ mode, label, icon: Icon }) => {
            const isActive = activeTool === 'spline' && splineDrawMode === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => startSplineTool(mode)}
                title={t('spline.toolHint')}
                className={`flex flex-col items-center justify-center gap-1 rounded-[4px] border px-1 py-1.5 text-[10px] font-medium ${
                  isActive
                    ? 'border-accent bg-accent-soft text-foreground'
                    : 'border-border bg-surface text-muted hover:border-border-strong hover:bg-hover hover:text-foreground'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${isActive ? 'text-accent' : 'text-foreground'}`} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="space-y-1.5 border-t border-border pt-2.5">
        <h3 className="wb-section-title">{t('scatter.toolSection')}</h3>
        <button
          type="button"
          onClick={startScatterTool}
          title={t('scatter.toolHint')}
          className={`flex h-8 w-full items-center justify-center gap-2 rounded-[4px] border px-2 text-[11px] font-medium ${
            activeTool === 'scatter'
              ? 'border-accent bg-accent-soft text-foreground'
              : 'border-border bg-surface text-muted hover:border-border-strong hover:bg-hover hover:text-foreground'
          }`}
        >
          <Trees className={`h-4 w-4 ${activeTool === 'scatter' ? 'text-accent' : 'text-foreground'}`} />
          <span>{t('scatter.brushBtn')}</span>
        </button>
      </section>

      <Level3dLeftTacticalSection />
    </>
  );
}

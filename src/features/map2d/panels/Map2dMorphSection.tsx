import { memo } from 'react';
import { Waves } from 'lucide-react';
import { useTranslation } from '../../../shared/i18n';
import { useMap2dStore } from '../store/useMap2dStore';
import type { MorphMode } from '../types';

export const Map2dMorphSection = memo(function Map2dMorphSection() {
  const { t } = useTranslation();
  const activeTool = useMap2dStore((state) => state.activeTool);
  const morphMode = useMap2dStore((state) => state.morphMode);
  const morphSize = useMap2dStore((state) => state.morphSize);
  const morphStrength = useMap2dStore((state) => state.morphStrength);
  const morphHardness = useMap2dStore((state) => state.morphHardness);

  const setActiveTool = useMap2dStore((state) => state.setActiveTool);
  const setMorphMode = useMap2dStore((state) => state.setMorphMode);
  const setMorphSize = useMap2dStore((state) => state.setMorphSize);
  const setMorphStrength = useMap2dStore((state) => state.setMorphStrength);
  const setMorphHardness = useMap2dStore((state) => state.setMorphHardness);

  const modes: ReadonlyArray<{ id: MorphMode; label: string }> = [
    { id: 'push', label: t('map2d.morphPush') },
    { id: 'bloat', label: t('map2d.morphBloat') },
    { id: 'pinch', label: t('map2d.morphPinch') },
    { id: 'swirlCw', label: t('map2d.morphSwirlCw') },
    { id: 'swirlCcw', label: t('map2d.morphSwirlCcw') },
    { id: 'smooth', label: t('map2d.morphSmooth') },
  ];

  return (
    <section className="space-y-2 border-t border-border pt-2.5">
      <button
        type="button"
        onClick={() => setActiveTool('morph')}
        className={`flex h-7 w-full items-center gap-1.5 rounded-[4px] border px-2 text-xs font-semibold ${
          activeTool === 'morph'
            ? 'border-accent bg-accent-soft text-foreground'
            : 'border-transparent text-foreground hover:bg-hover'
        }`}
      >
        <Waves className="h-3.5 w-3.5 text-accent" />
        <span>{t('map2d.morphTool')}</span>
      </button>

      <div className="grid grid-cols-3 gap-1">
        {modes.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => {
              setActiveTool('morph');
              setMorphMode(m.id);
            }}
            className={`h-6 rounded border px-1 text-[10px] font-medium ${
              activeTool === 'morph' && morphMode === m.id
                ? 'border-accent bg-accent-soft text-foreground'
                : 'border-border bg-surface text-muted hover:bg-hover hover:text-foreground'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-1">
        <label className="space-y-0.5">
          <span className="block text-[9px] text-muted">{t('map2d.morphSize')}</span>
          <input
            type="number"
            min={8}
            max={400}
            value={morphSize}
            onChange={(event) => setMorphSize(Number(event.target.value))}
            className="h-6 w-full rounded border border-border-strong bg-input px-1.5 font-mono text-[10px] text-foreground outline-none focus:border-accent"
          />
        </label>
        <label className="space-y-0.5">
          <span className="block text-[9px] text-muted">{t('map2d.morphStrength')}</span>
          <input
            type="number"
            min={5}
            max={100}
            value={morphStrength}
            onChange={(event) => setMorphStrength(Number(event.target.value))}
            className="h-6 w-full rounded border border-border-strong bg-input px-1.5 font-mono text-[10px] text-foreground outline-none focus:border-accent"
          />
        </label>
        <label className="space-y-0.5">
          <span className="block text-[9px] text-muted">{t('map2d.morphHardness')}</span>
          <input
            type="number"
            min={0}
            max={100}
            value={morphHardness}
            onChange={(event) => setMorphHardness(Number(event.target.value))}
            className="h-6 w-full rounded border border-border-strong bg-input px-1.5 font-mono text-[10px] text-foreground outline-none focus:border-accent"
          />
        </label>
      </div>
    </section>
  );
});

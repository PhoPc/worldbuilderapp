import { useTranslation } from '../../../shared/i18n';
import { useLevel3dStore } from '../store/useLevel3dStore';
import type { SceneLight3d, Vec3 } from '../types';

const AXES: ReadonlyArray<keyof Vec3> = ['x', 'y', 'z'];

export function Level3dLightInspector({ light }: { light: SceneLight3d }) {
  const { t } = useTranslation();
  const updateLightLive = useLevel3dStore((state) => state.updateLightLive);
  const commitLightChange = useLevel3dStore((state) => state.commitLightChange);

  const axisColors: Record<keyof Vec3, string> = {
    x: 'text-axis-x',
    y: 'text-axis-y',
    z: 'text-axis-z',
  };

  const commitField = <K extends keyof SceneLight3d>(key: K, value: SceneLight3d[K]) => {
    commitLightChange(light.id, { [key]: light[key] }, { [key]: value });
  };

  const updateVecAxis = (field: 'position' | 'rotation', axis: keyof Vec3, raw: string) => {
    const val = Number(raw);
    if (!Number.isFinite(val)) return;
    const before = { ...light[field] };
    const after = { ...light[field], [axis]: Math.round(val * 100) / 100 };
    commitLightChange(light.id, { [field]: before }, { [field]: after });
  };

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[11px] font-semibold tracking-wider text-muted uppercase">
          {t('level3d.inspector')}
        </h3>
        <span className="truncate rounded bg-accent-soft px-1.5 py-0.5 text-[10px] font-medium text-foreground">
          {light.name}
        </span>
      </div>

      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-muted">{t('level3d.objectLocation')}</span>
          <span className="font-mono text-[10px] text-subtle">{t('common.meters')}</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {AXES.map((axis) => (
            <label key={axis} className="flex h-7 items-center overflow-hidden rounded border border-border-strong bg-surface focus-within:border-accent">
              <span className={`w-4 shrink-0 text-center font-mono text-[10px] font-bold uppercase ${axisColors[axis]}`}>
                {axis}
              </span>
              <input
                type="number"
                step={0.25}
                value={light.position[axis]}
                onChange={(event) => updateVecAxis('position', axis, event.target.value)}
                aria-label={`${light.name} position ${axis.toUpperCase()}`}
                className="h-full min-w-0 flex-1 bg-transparent pr-1 font-mono text-[11px] text-foreground outline-none"
              />
            </label>
          ))}
        </div>
      </div>

      {light.kind === 'spot' && (
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-muted">{t('level3d.rotationDeg')}</span>
            <span className="font-mono text-[10px] text-subtle">{t('common.degrees')}</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {AXES.map((axis) => (
              <label key={axis} className="flex h-7 items-center overflow-hidden rounded border border-border-strong bg-surface focus-within:border-accent">
                <span className={`w-4 shrink-0 text-center font-mono text-[10px] font-bold uppercase ${axisColors[axis]}`}>
                  {axis}
                </span>
                <input
                  type="number"
                  step={5}
                  value={light.rotation[axis]}
                  onChange={(event) => updateVecAxis('rotation', axis, event.target.value)}
                  aria-label={`${light.name} rotation ${axis.toUpperCase()}`}
                  className="h-full min-w-0 flex-1 bg-transparent pr-1 font-mono text-[11px] text-foreground outline-none"
                />
              </label>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-1.5">
        <div className="space-y-1">
          <span className="block text-[10px] text-muted">{t('level3d.lightColor')}</span>
          <div className="flex h-7 items-center gap-1 rounded border border-border-strong bg-surface px-1">
            <input
              type="color"
              value={light.color}
              onChange={(event) => commitField('color', event.target.value)}
              aria-label={t('level3d.lightColor')}
              className="h-5 w-7 cursor-pointer border-0 bg-transparent p-0"
            />
            <span className="min-w-0 flex-1 truncate font-mono text-[10px] text-foreground uppercase">
              {light.color}
            </span>
          </div>
        </div>

        <label className="space-y-1">
          <span className="block text-[10px] text-muted">{t('level3d.lightIntensity')}</span>
          <input
            type="number"
            min={0}
            max={80}
            step={1}
            value={light.intensity}
            onChange={(event) => updateLightLive(light.id, { intensity: Number(event.target.value) })}
            onBlur={(event) => commitField('intensity', Number(event.target.value))}
            className="h-7 w-full rounded border border-border-strong bg-surface px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent"
          />
        </label>
      </div>

      <label className="block space-y-1">
        <div className="flex items-center justify-between text-[10px] text-muted">
          <span>{t('level3d.lightRange')}</span>
          <span className="font-mono">{light.distance}m</span>
        </div>
        <input
          type="range"
          min={2}
          max={80}
          step={1}
          value={light.distance}
          onChange={(event) => updateLightLive(light.id, { distance: Number(event.target.value) })}
          className="h-1.5 w-full cursor-pointer accent-accent"
        />
      </label>

      {light.kind === 'spot' && (
        <div className="grid grid-cols-2 gap-1.5">
          <label className="space-y-1">
            <span className="block text-[10px] text-muted">{t('level3d.coneAngle')}</span>
            <input
              type="number"
              min={5}
              max={80}
              step={2}
              value={light.angleDeg}
              onChange={(event) => updateLightLive(light.id, { angleDeg: Number(event.target.value) })}
              className="h-7 w-full rounded border border-border-strong bg-surface px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent"
            />
          </label>
          <label className="space-y-1">
            <span className="block text-[10px] text-muted">{t('level3d.penumbra')}</span>
            <input
              type="number"
              min={0}
              max={1}
              step={0.05}
              value={light.penumbra}
              onChange={(event) => updateLightLive(light.id, { penumbra: Number(event.target.value) })}
              className="h-7 w-full rounded border border-border-strong bg-surface px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent"
            />
          </label>
        </div>
      )}

      <label className="flex cursor-pointer items-center justify-between rounded-md border border-border bg-surface px-2 py-1.5 text-[11px] text-foreground">
        <span>{t('level3d.castShadow')}</span>
        <input
          type="checkbox"
          checked={light.castShadow}
          onChange={(event) => commitField('castShadow', event.target.checked)}
          className="h-3.5 w-3.5 accent-accent"
        />
      </label>
    </section>
  );
}

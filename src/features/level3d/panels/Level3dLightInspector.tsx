import { SelectField } from '../../../shared/components/SelectField';
import { useTranslation } from '../../../shared/i18n';
import { DEFAULT_LIGHT_FLICKER } from '../store/level3dSpawnHelpers';
import { useLevel3dStore } from '../store/useLevel3dStore';
import type { LightFlickerConfig, LightFlickerMode, SceneLight3d, Vec3 } from '../types';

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
  const axisBorders: Record<keyof Vec3, string> = {
    x: 'border-l-axis-x',
    y: 'border-l-axis-y',
    z: 'border-l-axis-z',
  };

  const flicker: LightFlickerConfig = light.flicker ?? DEFAULT_LIGHT_FLICKER;

  const commitField = <K extends keyof SceneLight3d>(key: K, value: SceneLight3d[K]) => {
    commitLightChange(light.id, { [key]: light[key] }, { [key]: value });
  };

  const updateFlickerLive = (patch: Partial<LightFlickerConfig>) => {
    updateLightLive(light.id, { flicker: { ...flicker, ...patch } });
  };

  const commitFlicker = (patch: Partial<LightFlickerConfig>) => {
    commitLightChange(
      light.id,
      { flicker: { ...flicker } },
      { flicker: { ...flicker, ...patch } },
    );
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
        <h3 className="wb-section-title">
          {t('level3d.inspector')}
        </h3>
        <span className="truncate rounded-[3px] border border-accent/40 bg-accent-soft px-1.5 py-0.5 text-[10px] font-medium text-foreground">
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
            <label key={axis} className={`flex h-7 items-center overflow-hidden rounded-[4px] border border-border-strong border-l-2 bg-input focus-within:border-accent ${axisBorders[axis]}`}>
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
              <label key={axis} className={`flex h-7 items-center overflow-hidden rounded-[4px] border border-border-strong border-l-2 bg-input focus-within:border-accent ${axisBorders[axis]}`}>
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
          <div className="flex h-7 items-center gap-1 rounded-[4px] border border-border-strong bg-input px-1">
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
            className="h-7 w-full rounded-[4px] border border-border-strong bg-input px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent"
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
              className="h-7 w-full rounded-[4px] border border-border-strong bg-input px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent"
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
              className="h-7 w-full rounded-[4px] border border-border-strong bg-input px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent"
            />
          </label>
        </div>
      )}

      <label className="flex cursor-pointer items-center justify-between rounded-[4px] border border-border bg-surface px-2 py-1.5 text-[11px] text-foreground">
        <span>{t('level3d.castShadow')}</span>
        <input
          type="checkbox"
          checked={light.castShadow}
          onChange={(event) => commitField('castShadow', event.target.checked)}
        />
      </label>

      <div className="space-y-2 rounded-[4px] border border-border bg-surface p-2">
        <label className="flex cursor-pointer items-center justify-between text-[11px] font-medium text-foreground">
          <span>{t('level3d.flickerEnabled')}</span>
          <input
            type="checkbox"
            checked={flicker.enabled}
            onChange={(event) => commitFlicker({ enabled: event.target.checked })}
          />
        </label>

        {flicker.enabled && (
          <div className="space-y-1.5 border-t border-border pt-2">
            <div className="space-y-1">
              <span className="block text-[10px] text-muted">{t('level3d.flickerMode')}</span>
              <SelectField
                size="sm"
                ariaLabel={t('level3d.flickerMode')}
                value={flicker.mode}
                onChange={(val) => commitFlicker({ mode: val as LightFlickerMode })}
                options={[
                  { value: 'candle', label: t('level3d.flickerCandle') },
                  { value: 'fluorescent', label: t('level3d.flickerFluorescent') },
                  { value: 'pulse', label: t('level3d.flickerPulse') },
                  { value: 'faulty', label: t('level3d.flickerFaulty') },
                ]}
              />
            </div>

            <label className="block space-y-0.5">
              <div className="flex justify-between text-[10px] text-muted">
                <span>{t('level3d.flickerSpeed')}</span>
                <span className="font-mono text-foreground">{flicker.speed.toFixed(1)}×</span>
              </div>
              <input
                type="range"
                min={0.2}
                max={10}
                step={0.2}
                value={flicker.speed}
                onChange={(event) => updateFlickerLive({ speed: Number(event.target.value) })}
                onPointerUp={(event) => commitFlicker({ speed: Number((event.target as HTMLInputElement).value) })}
                className="h-1.5 w-full cursor-pointer accent-accent"
              />
            </label>

            <label className="block space-y-0.5">
              <div className="flex justify-between text-[10px] text-muted">
                <span>{t('level3d.flickerIntensity')}</span>
                <span className="font-mono text-foreground">{flicker.intensity}%</span>
              </div>
              <input
                type="range"
                min={5}
                max={100}
                step={5}
                value={flicker.intensity}
                onChange={(event) => updateFlickerLive({ intensity: Number(event.target.value) })}
                onPointerUp={(event) => commitFlicker({ intensity: Number((event.target as HTMLInputElement).value) })}
                className="h-1.5 w-full cursor-pointer accent-accent"
              />
            </label>
          </div>
        )}
      </div>
    </section>
  );
}

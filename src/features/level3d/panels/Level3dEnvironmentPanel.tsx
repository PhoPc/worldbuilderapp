import { memo } from 'react';
import { Moon, Sun, Sunrise } from 'lucide-react';
import { useTranslation } from '../../../shared/i18n';
import { formatTimeOfDay } from '../scene/environmentMath';
import { useLevel3dStore } from '../store/useLevel3dStore';
import { Level3dAtmosphereSection } from './Level3dAtmosphereSection';

export const Level3dEnvironmentPanel = memo(function Level3dEnvironmentPanel() {
  const { t } = useTranslation();
  const environment = useLevel3dStore((state) => state.environment);
  const setEnvironment = useLevel3dStore((state) => state.setEnvironment);

  const presets = [
    {
      id: 'day',
      label: t('level3d.presetDay'),
      icon: Sun,
      active: environment.timeOfDay >= 9 && environment.timeOfDay <= 16,
      apply: () => setEnvironment({ timeOfDay: 13.5, useManualElevation: false }, true),
    },
    {
      id: 'sunset',
      label: t('level3d.presetSunset'),
      icon: Sunrise,
      active: environment.timeOfDay > 16 && environment.timeOfDay < 19.5,
      apply: () => setEnvironment({ timeOfDay: 18.0, useManualElevation: false }, true),
    },
    {
      id: 'night',
      label: t('level3d.presetNight'),
      icon: Moon,
      active: environment.timeOfDay >= 19.5 || environment.timeOfDay < 5.5,
      apply: () => setEnvironment({ timeOfDay: 22.5, useManualElevation: false }, true),
    },
  ];

  return (
    <section className="space-y-2 border-t border-border pt-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="wb-section-title">
          {t('level3d.environment')}
        </h3>
        <span className="rounded-[3px] border border-border bg-input px-1.5 py-0.5 font-mono text-[10px] font-semibold text-foreground">
          {formatTimeOfDay(environment.timeOfDay)}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-1">
        {presets.map(({ id, label, icon: Icon, active, apply }) => (
          <button
            key={id}
            type="button"
            onClick={apply}
            className={`flex h-7 items-center justify-center gap-1 rounded border text-[10px] font-medium ${
              active
                ? 'border-accent bg-accent-soft text-foreground'
                : 'border-border bg-surface text-muted hover:border-border-strong hover:bg-hover'
            }`}
          >
            <Icon className="h-3 w-3" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      <label className="block space-y-1">
        <div className="flex items-center justify-between text-[10px] text-muted">
          <span>{t('level3d.timeOfDay')}</span>
          <span className="font-mono">{formatTimeOfDay(environment.timeOfDay)}</span>
        </div>
        <input
          type="range"
          min={0}
          max={24}
          step={0.25}
          value={environment.timeOfDay}
          onChange={(event) =>
            setEnvironment({ timeOfDay: Number(event.target.value), useManualElevation: false })
          }
          aria-label={t('level3d.timeOfDay')}
          className="h-1.5 w-full cursor-pointer accent-accent"
        />
      </label>

      <label className="block space-y-1">
        <div className="flex items-center justify-between text-[10px] text-muted">
          <span>{t('level3d.sunAzimuth')}</span>
          <span className="font-mono">{Math.round(environment.sunAzimuthDeg)}°</span>
        </div>
        <input
          type="range"
          min={0}
          max={360}
          step={1}
          value={environment.sunAzimuthDeg}
          onChange={(event) => setEnvironment({ sunAzimuthDeg: Number(event.target.value) })}
          aria-label={t('level3d.sunAzimuth')}
          className="h-1.5 w-full cursor-pointer accent-accent"
        />
      </label>

      <label className="block space-y-1">
        <div className="flex items-center justify-between text-[10px] text-muted">
          <span>{t('level3d.sunElevation')}</span>
          <span className="font-mono">{Math.round(environment.sunElevationDeg)}°</span>
        </div>
        <input
          type="range"
          min={2}
          max={88}
          step={1}
          value={environment.sunElevationDeg}
          onChange={(event) =>
            setEnvironment({
              sunElevationDeg: Number(event.target.value),
              useManualElevation: true,
            })
          }
          aria-label={t('level3d.sunElevation')}
          className="h-1.5 w-full cursor-pointer accent-accent"
        />
      </label>

      <label className="flex cursor-pointer items-center justify-between rounded-[4px] border border-border bg-surface px-2 py-1.5 text-[11px] text-foreground">
        <span>{t('level3d.shadowsEnabled')}</span>
        <input
          type="checkbox"
          checked={environment.shadowsEnabled}
          onChange={(event) => setEnvironment({ shadowsEnabled: event.target.checked }, true)}
        />
      </label>

      <Level3dAtmosphereSection />
    </section>
  );
});

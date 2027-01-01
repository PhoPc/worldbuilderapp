import { memo } from 'react';
import { CloudFog, Sparkles, SunMedium } from 'lucide-react';
import { SelectField } from '../../../shared/components/SelectField';
import { useTranslation } from '../../../shared/i18n';
import { computeEnvironmentLight } from '../scene/environmentMath';
import { useLevel3dStore } from '../store/useLevel3dStore';
import type { FogMode } from '../types';

export const Level3dAtmosphereSection = memo(function Level3dAtmosphereSection() {
  const { t } = useTranslation();
  const env = useLevel3dStore((s) => s.environment);
  const setEnvironment = useLevel3dStore((s) => s.setEnvironment);

  const fogMode = env.fogMode ?? 'none';
  const fogColor = env.fogColor ?? '#cbd5e1';
  const fogNear = env.fogNear ?? 10;
  const fogFar = env.fogFar ?? 80;
  const fogDensity = env.fogDensity ?? 0.02;
  const exposure = env.exposure ?? 1.0;
  const bloomEnabled = Boolean(env.bloomEnabled);
  const bloomStrength = env.bloomStrength ?? 0.35;
  const bloomThreshold = env.bloomThreshold ?? 0.85;
  const bloomRadius = env.bloomRadius ?? 0.4;

  const applyPreset = (id: 'clear' | 'mist' | 'noir') => {
    if (id === 'clear') {
      setEnvironment({ fogMode: 'none', exposure: 1.0, bloomEnabled: false }, true);
    } else if (id === 'mist') {
      setEnvironment({
        timeOfDay: 7.5,
        useManualElevation: false,
        fogMode: 'linear',
        fogColor: '#d9e3ec',
        fogNear: 20,
        fogFar: 95,
        exposure: 1.05,
        bloomEnabled: true,
        bloomStrength: 0.25,
        bloomThreshold: 0.88,
        bloomRadius: 0.45,
      }, true);
    } else {
      setEnvironment({
        timeOfDay: 22.5,
        useManualElevation: false,
        fogMode: 'exp2',
        fogColor: '#0b1224',
        fogDensity: 0.015,
        exposure: 1.15,
        bloomEnabled: true,
        bloomStrength: 0.45,
        bloomThreshold: 0.82,
        bloomRadius: 0.5,
      }, true);
    }
  };

  const handleMatchSky = () => {
    const computed = computeEnvironmentLight(env);
    setEnvironment({ fogColor: computed.skyColor }, true);
  };

  return (
    <div className="space-y-2 border-t border-border pt-2">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
          <CloudFog className="h-3.5 w-3.5 text-accent" />
          {t('atmosphere.title')}
        </span>
      </div>

      {/* 3 One-Click Atmosphere Presets */}
      <div className="grid grid-cols-3 gap-1">
        <button
          type="button"
          onClick={() => applyPreset('clear')}
          className={`flex h-7 items-center justify-center rounded border px-1 text-[10px] font-medium ${
            fogMode === 'none' && !bloomEnabled
              ? 'border-accent bg-accent-soft text-foreground'
              : 'border-border bg-surface text-muted hover:border-border-strong hover:bg-hover'
          }`}
        >
          {t('atmosphere.presetClear')}
        </button>
        <button
          type="button"
          onClick={() => applyPreset('mist')}
          className={`flex h-7 items-center justify-center rounded border px-1 text-[10px] font-medium ${
            fogMode === 'linear'
              ? 'border-accent bg-accent-soft text-foreground'
              : 'border-border bg-surface text-muted hover:border-border-strong hover:bg-hover'
          }`}
        >
          {t('atmosphere.presetMist')}
        </button>
        <button
          type="button"
          onClick={() => applyPreset('noir')}
          className={`flex h-7 items-center justify-center rounded border px-1 text-[10px] font-medium ${
            fogMode === 'exp2'
              ? 'border-accent bg-accent-soft text-foreground'
              : 'border-border bg-surface text-muted hover:border-border-strong hover:bg-hover'
          }`}
        >
          {t('atmosphere.presetNoir')}
        </button>
      </div>

      {/* Fog Mode */}
      <div className="space-y-1">
        <span className="block text-[10px] text-muted">{t('atmosphere.fogMode')}</span>
        <SelectField
          size="sm"
          ariaLabel={t('atmosphere.fogMode')}
          value={fogMode}
          onChange={(val) => setEnvironment({ fogMode: val as FogMode }, true)}
          options={[
            { value: 'none', label: t('atmosphere.fogNone') },
            { value: 'linear', label: t('atmosphere.fogLinear') },
            { value: 'exp2', label: t('atmosphere.fogExp2') },
          ]}
        />
      </div>

      {fogMode !== 'none' && (
        <div className="space-y-1.5 rounded-[4px] border border-border bg-surface p-2">
          <div className="flex items-center gap-1.5">
            <div className="flex h-6 flex-1 items-center gap-1 rounded-[3px] border border-border-strong bg-input px-1">
              <input
                type="color"
                value={fogColor}
                aria-label={t('atmosphere.fogColor')}
                onChange={(e) => setEnvironment({ fogColor: e.target.value })}
                onBlur={(e) => setEnvironment({ fogColor: e.target.value }, true)}
                className="h-4.5 w-6 cursor-pointer border-0 bg-transparent p-0"
              />
              <span className="truncate font-mono text-[9.5px] uppercase text-foreground">{fogColor}</span>
            </div>
            <button
              type="button"
              onClick={handleMatchSky}
              className="h-6 shrink-0 rounded-[3px] border border-border-strong bg-panel px-2 text-[9.5px] font-medium text-foreground hover:border-accent hover:bg-accent-soft"
            >
              {t('atmosphere.matchSky')}
            </button>
          </div>

          {fogMode === 'linear' ? (
            <>
              <label className="block space-y-0.5">
                <div className="flex justify-between text-[10px] text-muted">
                  <span>{t('atmosphere.fogNear')}</span>
                  <span className="font-mono">{Math.round(fogNear)}m</span>
                </div>
                <input
                  type="range" min={1} max={150} step={1} value={fogNear}
                  onChange={(e) => setEnvironment({ fogNear: Number(e.target.value) })}
                  onPointerUp={() => setEnvironment({ fogNear }, true)}
                  className="h-1.5 w-full cursor-pointer accent-accent"
                />
              </label>
              <label className="block space-y-0.5">
                <div className="flex justify-between text-[10px] text-muted">
                  <span>{t('atmosphere.fogFar')}</span>
                  <span className="font-mono">{Math.round(fogFar)}m</span>
                </div>
                <input
                  type="range" min={5} max={300} step={1} value={fogFar}
                  onChange={(e) => setEnvironment({ fogFar: Number(e.target.value) })}
                  onPointerUp={() => setEnvironment({ fogFar }, true)}
                  className="h-1.5 w-full cursor-pointer accent-accent"
                />
              </label>
            </>
          ) : (
            <label className="block space-y-0.5">
              <div className="flex justify-between text-[10px] text-muted">
                <span>{t('atmosphere.fogDensity')}</span>
                <span className="font-mono">{fogDensity.toFixed(3)}</span>
              </div>
              <input
                type="range" min={0.002} max={0.08} step={0.001} value={fogDensity}
                onChange={(e) => setEnvironment({ fogDensity: Number(e.target.value) })}
                onPointerUp={() => setEnvironment({ fogDensity }, true)}
                className="h-1.5 w-full cursor-pointer accent-accent"
              />
            </label>
          )}
        </div>
      )}

      {/* Exposure */}
      <label className="block space-y-1 pt-0.5">
        <div className="flex items-center justify-between text-[10px] text-muted">
          <span className="inline-flex items-center gap-1">
            <SunMedium className="h-3 w-3 text-accent" />
            {t('atmosphere.exposure')}
          </span>
          <span className="font-mono">{exposure.toFixed(2)}</span>
        </div>
        <input
          type="range" min={0.5} max={2.0} step={0.05} value={exposure}
          onChange={(e) => setEnvironment({ exposure: Number(e.target.value) })}
          onPointerUp={() => setEnvironment({ exposure }, true)}
          aria-label={t('atmosphere.exposure')}
          className="h-1.5 w-full cursor-pointer accent-accent"
        />
      </label>

      {/* Optional Bloom */}
      <div className="space-y-1.5 rounded-[4px] border border-border bg-surface p-2">
        <label className="flex cursor-pointer items-center justify-between text-[11px] font-medium text-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-accent" />
            {t('atmosphere.bloom')}
          </span>
          <input
            type="checkbox"
            checked={bloomEnabled}
            onChange={(e) => setEnvironment({ bloomEnabled: e.target.checked }, true)}
            className="accent-accent"
          />
        </label>

        {bloomEnabled && (
          <div className="space-y-1 border-t border-border pt-1.5">
            <label className="block space-y-0.5">
              <div className="flex justify-between text-[10px] text-muted">
                <span>{t('atmosphere.bloomStrength')}</span>
                <span className="font-mono">{bloomStrength.toFixed(2)}</span>
              </div>
              <input
                type="range" min={0.05} max={1.5} step={0.05} value={bloomStrength}
                onChange={(e) => setEnvironment({ bloomStrength: Number(e.target.value) })}
                onPointerUp={() => setEnvironment({ bloomStrength }, true)}
                className="h-1.5 w-full cursor-pointer accent-accent"
              />
            </label>
            <label className="block space-y-0.5">
              <div className="flex justify-between text-[10px] text-muted">
                <span>{t('atmosphere.bloomThreshold')}</span>
                <span className="font-mono">{bloomThreshold.toFixed(2)}</span>
              </div>
              <input
                type="range" min={0.2} max={1.5} step={0.05} value={bloomThreshold}
                onChange={(e) => setEnvironment({ bloomThreshold: Number(e.target.value) })}
                onPointerUp={() => setEnvironment({ bloomThreshold }, true)}
                className="h-1.5 w-full cursor-pointer accent-accent"
              />
            </label>
            <label className="block space-y-0.5">
              <div className="flex justify-between text-[10px] text-muted">
                <span>{t('atmosphere.bloomRadius')}</span>
                <span className="font-mono">{bloomRadius.toFixed(2)}</span>
              </div>
              <input
                type="range" min={0} max={1} step={0.05} value={bloomRadius}
                onChange={(e) => setEnvironment({ bloomRadius: Number(e.target.value) })}
                onPointerUp={() => setEnvironment({ bloomRadius }, true)}
                className="h-1.5 w-full cursor-pointer accent-accent"
              />
            </label>
          </div>
        )}
      </div>
    </div>
  );
});

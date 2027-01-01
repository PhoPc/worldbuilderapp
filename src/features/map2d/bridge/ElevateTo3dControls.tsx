import { SelectField, type SelectOption } from '../../../shared/components/SelectField';
import type { Map2dTo3dMode, WallDetectionRule } from '../../../shared/bridge/mapTo3dBridgeTypes';
import { useTranslation } from '../../../shared/i18n';
import type { Map2dLayerItem } from '../types';
import { WALL_GRID_PRESETS, type Elevate2dSettings } from './map2dTo3dSampler';

interface ElevateTo3dControlsProps {
  settings: Elevate2dSettings;
  worldDepth: number;
  layers: readonly Map2dLayerItem[];
  onChange: (patch: Partial<Elevate2dSettings>) => void;
}

const WALL_COLOR_PRESETS = ['#9aa5b4', '#78716c', '#d6d3d1', '#64748b'] as const;

export function ElevateTo3dControls({
  settings,
  worldDepth,
  layers,
  onChange,
}: ElevateTo3dControlsProps) {
  const { t } = useTranslation();

  const layerOptions: SelectOption[] = [
    { value: 'all', label: t('bridge2d3d.allVisibleLayers') },
    ...layers.map((layer) => ({
      value: layer.id,
      label: layer.visible ? layer.name : `${layer.name} ${t('bridge2d3d.layerHiddenTag')}`,
    })),
  ];

  const ruleOptions: SelectOption[] = [
    { value: 'alpha', label: t('bridge2d3d.ruleAlpha') },
    { value: 'darkInk', label: t('bridge2d3d.ruleDarkInk') },
  ];

  const gridOptions: SelectOption[] = WALL_GRID_PRESETS.map((res) => ({
    value: String(res),
    label: `${res} × ${res}`,
  }));

  const modes: ReadonlyArray<{ id: Map2dTo3dMode; label: string }> = [
    { id: 'heightmap', label: t('bridge2d3d.modeHeightmap') },
    { id: 'walls', label: t('bridge2d3d.modeWalls') },
    { id: 'both', label: t('bridge2d3d.modeBoth') },
  ];

  const showHeightmap = settings.mode === 'heightmap' || settings.mode === 'both';
  const showWalls = settings.mode === 'walls' || settings.mode === 'both';

  return (
    <div className="space-y-3.5 text-xs">
      <div className="space-y-1.5">
        <p className="wb-section-title">{t('bridge2d3d.modeLabel')}</p>
        <div className="grid grid-cols-3 gap-1 rounded-[5px] border border-border bg-surface p-1">
          {modes.map((m) => {
            const active = settings.mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                data-testid={`bridge-mode-${m.id}`}
                onClick={() => onChange({ mode: m.id })}
                className={`h-7 rounded-[4px] px-2 text-[11px] font-medium transition-colors ${
                  active
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted hover:bg-hover hover:text-foreground'
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1.5 rounded-[5px] border border-border bg-surface p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium text-foreground">{t('bridge2d3d.worldWidth')}</span>
          <span className="font-mono text-[11px] text-accent">
            {t('bridge2d3d.worldSizeBadge', { w: settings.worldWidth, d: worldDepth })}
          </span>
        </div>
        <input
          type="range"
          min={20}
          max={120}
          step={2}
          value={settings.worldWidth}
          onChange={(e) => onChange({ worldWidth: Number(e.target.value) })}
          className="wb-slider w-full"
        />
        <p className="text-[10px] text-subtle">{t('bridge2d3d.aspectAutoHint')}</p>
      </div>

      {showHeightmap && (
        <div className="space-y-2.5 rounded-[5px] border border-border bg-surface p-2.5">
          <p className="wb-section-title">{t('bridge2d3d.heightmapSection')}</p>

          <div className="space-y-1">
            <span className="text-[11px] text-muted">{t('bridge2d3d.sourceLayer')}</span>
            <SelectField
              value={settings.heightmapLayerId}
              options={layerOptions}
              onChange={(heightmapLayerId) => onChange({ heightmapLayerId })}
              ariaLabel={t('bridge2d3d.sourceLayer')}
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-muted">{t('bridge2d3d.maxHeight')}</span>
                <span className="font-mono text-foreground">{settings.maxHeight.toFixed(1)} m</span>
              </div>
              <input
                type="range"
                min={1}
                max={30}
                step={0.5}
                value={settings.maxHeight}
                onChange={(e) => onChange({ maxHeight: Number(e.target.value) })}
                className="wb-slider w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-muted">{t('bridge2d3d.smoothing')}</span>
                <span className="font-mono text-foreground">{settings.smoothingPasses}</span>
              </div>
              <input
                type="range"
                min={0}
                max={4}
                step={1}
                value={settings.smoothingPasses}
                onChange={(e) => onChange({ smoothingPasses: Number(e.target.value) })}
                className="wb-slider w-full"
              />
            </div>
          </div>

          <div className="space-y-1.5 pt-0.5">
            <label className="flex cursor-pointer items-center gap-2 text-[11px] text-foreground">
              <input
                type="checkbox"
                checked={settings.invertHeight}
                onChange={(e) => onChange({ invertHeight: e.target.checked })}
                className="h-3.5 w-3.5 accent-amber-500"
              />
              <span>{t('bridge2d3d.invertHeight')}</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-[11px] text-foreground">
              <input
                type="checkbox"
                checked={settings.bakeColorsToTerrain}
                onChange={(e) => onChange({ bakeColorsToTerrain: e.target.checked })}
                className="h-3.5 w-3.5 accent-amber-500"
              />
              <span>{t('bridge2d3d.bakeColors')}</span>
            </label>
          </div>
        </div>
      )}

      {showWalls && (
        <div className="space-y-2.5 rounded-[5px] border border-border bg-surface p-2.5">
          <p className="wb-section-title">{t('bridge2d3d.wallsSection')}</p>

          <div className="space-y-1">
            <span className="text-[11px] text-muted">{t('bridge2d3d.sourceLayer')}</span>
            <SelectField
              value={settings.wallsLayerId}
              options={layerOptions}
              onChange={(wallsLayerId) => onChange({ wallsLayerId })}
              ariaLabel={t('bridge2d3d.sourceLayer')}
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <span className="text-[11px] text-muted">{t('bridge2d3d.detectionRule')}</span>
              <SelectField
                value={settings.wallDetectionRule}
                options={ruleOptions}
                onChange={(val) => onChange({ wallDetectionRule: val as WallDetectionRule })}
                ariaLabel={t('bridge2d3d.detectionRule')}
              />
            </div>

            <div className="space-y-1">
              <span className="text-[11px] text-muted">{t('bridge2d3d.gridResolution')}</span>
              <SelectField
                value={String(settings.wallGridResolution)}
                options={gridOptions}
                onChange={(val) => onChange({ wallGridResolution: Number(val) })}
                ariaLabel={t('bridge2d3d.gridResolution')}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-muted">{t('bridge2d3d.threshold')}</span>
                <span className="font-mono text-foreground">{settings.wallThreshold}%</span>
              </div>
              <input
                type="range"
                min={5}
                max={95}
                step={5}
                value={settings.wallThreshold}
                onChange={(e) => onChange({ wallThreshold: Number(e.target.value) })}
                className="wb-slider w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-muted">{t('bridge2d3d.wallHeight')}</span>
                <span className="font-mono text-foreground">{settings.wallHeight.toFixed(1)} m</span>
              </div>
              <input
                type="range"
                min={1.5}
                max={10}
                step={0.5}
                value={settings.wallHeight}
                onChange={(e) => onChange({ wallHeight: Number(e.target.value) })}
                className="wb-slider w-full"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="text-[11px] text-muted">{t('bridge2d3d.wallColor')}</span>
            <div className="flex items-center gap-1.5">
              {WALL_COLOR_PRESETS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  title={hex}
                  aria-label={hex}
                  onClick={() => onChange({ wallColor: hex })}
                  style={{ backgroundColor: hex }}
                  className={`h-5 w-5 rounded-[3px] border ${
                    settings.wallColor.toLowerCase() === hex
                      ? 'border-accent ring-1 ring-accent'
                      : 'border-border-strong'
                  }`}
                />
              ))}
              <input
                type="color"
                value={settings.wallColor}
                onChange={(e) => onChange({ wallColor: e.target.value })}
                className="h-5 w-7 cursor-pointer rounded-[3px] border border-border-strong bg-input p-0"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

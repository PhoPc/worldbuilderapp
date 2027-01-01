import { SelectField } from '../../../shared/components/SelectField';
import { useTranslation } from '../../../shared/i18n';
import type { MinimapSettings } from './minimapTypes';

const PRESET_RESOLUTIONS = [512, 1024, 2048, 4096] as const;

export function MinimapOutputSection({
  settings,
  onUpdate,
}: {
  settings: MinimapSettings;
  onUpdate: (patch: Partial<MinimapSettings>) => void;
}) {
  const { t } = useTranslation();

  return (
    <div className="space-y-2 border-t border-border pt-2.5">
      <span className="block wb-section-title">{t('minimap.overlayAndOutput')}</span>

      <div className="flex items-center justify-between gap-2">
        <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-foreground">
          <input
            type="checkbox"
            checked={settings.showGrid}
            onChange={(event) => onUpdate({ showGrid: event.target.checked })}
            className="h-3.5 w-3.5 accent-accent"
          />
          <span>{t('minimap.showGrid')}</span>
        </label>
        <div className="flex items-center gap-1">
          {([1, 5] as const).map((sp) => (
            <button
              key={sp}
              type="button"
              disabled={!settings.showGrid}
              onClick={() => onUpdate({ gridSpacing: sp })}
              className={`h-6 rounded border px-1.5 font-mono text-[10px] disabled:opacity-40 ${
                settings.gridSpacing === sp
                  ? 'border-accent bg-accent-soft text-foreground'
                  : 'border-border bg-surface text-muted hover:bg-hover'
              }`}
            >
              {sp}m
            </button>
          ))}
        </div>
      </div>

      <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-foreground">
        <input
          type="checkbox"
          checked={settings.show3dLabels}
          onChange={(event) => onUpdate({ show3dLabels: event.target.checked })}
        />
        <span>{t('minimap.show3dLabels')}</span>
      </label>

      <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-foreground">
        <input
          type="checkbox"
          checked={settings.includeTacticalMarkers}
          onChange={(event) => onUpdate({ includeTacticalMarkers: event.target.checked })}
          className="h-3.5 w-3.5 accent-accent"
        />
        <span>{t('minimap.includeTacticalMarkers')}</span>
      </label>

      <div className="flex items-center justify-between gap-2">
        <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-foreground">
          <input
            type="checkbox"
            checked={settings.transparentBg}
            onChange={(event) => onUpdate({ transparentBg: event.target.checked })}
            className="h-3.5 w-3.5 accent-accent"
          />
          <span>{t('minimap.transparentBg')}</span>
        </label>
        {!settings.transparentBg && settings.renderStyle !== 'mask' && (
          <input
            type="color"
            value={settings.bgColor}
            onChange={(event) => onUpdate({ bgColor: event.target.value })}
            aria-label={t('minimap.bgColor')}
            className="h-6 w-8 cursor-pointer rounded border border-border-strong bg-transparent p-0"
          />
        )}
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <div className="space-y-1">
          <span className="block text-[10px] text-muted">{t('minimap.resolution')}</span>
          <SelectField
            size="sm"
            ariaLabel={t('minimap.resolution')}
            value={PRESET_RESOLUTIONS.includes(settings.resolution as 512 | 1024 | 2048 | 4096) ? String(settings.resolution) : 'custom'}
            onChange={(val) => {
              if (val !== 'custom') onUpdate({ resolution: Number(val) });
            }}
            options={[
              ...PRESET_RESOLUTIONS.map((res) => ({ value: String(res), label: `${res} px` })),
              { value: 'custom', label: t('minimap.customRes') },
            ]}
          />
        </div>
        <div className="space-y-1">
          <span className="block text-[10px] text-muted">{t('minimap.format')}</span>
          <SelectField
            size="sm"
            ariaLabel={t('minimap.format')}
            value={settings.format}
            onChange={(val) => onUpdate({ format: val as 'png' | 'svg' })}
            options={[
              { value: 'png', label: 'PNG' },
              { value: 'svg', label: 'SVG', disabled: settings.renderStyle === 'shaded' || settings.viewMode === 'isometric' },
            ]}
          />
        </div>
      </div>

      <label className="flex items-center justify-between gap-2">
        <span className="text-[10px] text-muted">{t('minimap.customResPx')}</span>
        <input
          type="number"
          min={128}
          max={4096}
          step={64}
          value={settings.resolution}
          onChange={(event) =>
            onUpdate({ resolution: Math.max(128, Math.min(4096, Number(event.target.value) || 512)) })
          }
          className="h-7 w-20 rounded border border-border-strong bg-surface px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent"
        />
      </label>

      <label className="flex cursor-pointer items-center gap-2 rounded-[4px] border border-border bg-surface px-2 py-1.5 text-[11px] text-foreground hover:border-border-strong">
        <input
          type="checkbox"
          checked={settings.exportMetadataJson}
          onChange={(event) => onUpdate({ exportMetadataJson: event.target.checked })}
          className="h-3.5 w-3.5 accent-accent"
        />
        <span>{t('minimap.exportMetadata')}</span>
      </label>

      <label className="block space-y-1">
        <span className="block text-[10px] text-muted">{t('minimap.fileName')}</span>
        <input
          type="text"
          value={settings.fileName}
          onChange={(event) => onUpdate({ fileName: event.target.value })}
          className="h-7 w-full rounded border border-border-strong bg-surface px-2 text-[11px] text-foreground outline-none focus:border-accent"
        />
      </label>
    </div>
  );
}

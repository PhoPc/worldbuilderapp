import { SelectField } from '../../../shared/components/SelectField';
import { useTranslation } from '../../../shared/i18n';
import type {
  Export2dSettings,
  ExportFitMode,
  ExportImageFormat,
  ExportResampling,
} from './exportTypes';

interface ExportFormatColumnProps {
  settings: Export2dSettings;
  onUpdate: (patch: Partial<Export2dSettings>) => void;
}

export function ExportFormatColumn({ settings, onUpdate }: ExportFormatColumnProps) {
  const { t } = useTranslation();
  const fitModes: ReadonlyArray<{ id: ExportFitMode; label: string }> = [
    { id: 'stretch', label: t('export2d.fitStretch') },
    { id: 'crop', label: t('export2d.fitCrop') },
    { id: 'fit', label: t('export2d.fitContain') },
  ];

  const resamplings: ReadonlyArray<{ id: ExportResampling; label: string }> = [
    { id: 'soft', label: t('export2d.resamplingSoft') },
    { id: 'sharp', label: t('export2d.resamplingSharp') },
  ];

  const supportsTransparency = settings.format !== 'jpg';
  const supportsQuality = settings.format !== 'png';

  return (
    <div className="flex flex-col gap-3">
      <div className={`space-y-1.5 ${settings.lockRatio ? 'opacity-55' : ''}`}>
        <h3 className="text-[11px] font-semibold tracking-wider text-muted uppercase">
          {t('export2d.fitMode')}
        </h3>
        <div className="space-y-1">
          {fitModes.map((mode) => (
            <label
              key={mode.id}
              className={`flex items-center gap-2 rounded-md border px-2 py-1.5 text-[11px] transition-colors ${
                settings.lockRatio
                  ? 'cursor-not-allowed border-border bg-panel text-subtle'
                  : settings.fitMode === mode.id
                    ? 'cursor-pointer border-accent bg-accent-soft text-foreground'
                    : 'cursor-pointer border-border bg-surface text-foreground hover:bg-hover'
              }`}
            >
              <input
                type="radio"
                name="export-fit-mode"
                disabled={settings.lockRatio}
                checked={settings.fitMode === mode.id}
                onChange={() => onUpdate({ fitMode: mode.id })}
                className="accent-accent"
              />
              <span>{mode.label}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="space-y-1.5 border-t border-border pt-2.5">
        <h3 className="text-[11px] font-semibold tracking-wider text-muted uppercase">
          {t('export2d.resampling')}
        </h3>
        <div className="space-y-1">
          {resamplings.map((item) => (
            <label
              key={item.id}
              className={`flex cursor-pointer items-center gap-2 rounded-md border px-2 py-1.5 text-[11px] transition-colors ${
                settings.resampling === item.id
                  ? 'border-accent bg-accent-soft text-foreground'
                  : 'border-border bg-surface text-foreground hover:bg-hover'
              }`}
            >
              <input
                type="radio"
                name="export-resampling"
                checked={settings.resampling === item.id}
                onChange={() => onUpdate({ resampling: item.id })}
                className="accent-accent"
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="space-y-2 border-t border-border pt-2.5">
        <label
          className={`flex items-center gap-2 text-xs ${
            supportsTransparency ? 'cursor-pointer text-foreground' : 'cursor-not-allowed text-subtle'
          }`}
        >
          <input
            type="checkbox"
            disabled={!supportsTransparency}
            checked={supportsTransparency && settings.transparentBackground}
            onChange={(event) => onUpdate({ transparentBackground: event.target.checked })}
            className="accent-accent"
          />
          <span>{t('export2d.transparentBg')}</span>
        </label>

        <div className="block space-y-1">
          <span className="text-[11px] font-semibold tracking-wider text-muted uppercase">
            {t('export2d.imageFormat')}
          </span>
          <SelectField
            size="md"
            ariaLabel={t('export2d.imageFormat')}
            value={settings.format}
            onChange={(val) => {
              const fmt = val as ExportImageFormat;
              onUpdate({
                format: fmt,
                transparentBackground: fmt === 'jpg' ? false : settings.transparentBackground,
              });
            }}
            options={[
              { value: 'png', label: 'PNG' },
              { value: 'jpg', label: 'JPG' },
              { value: 'webp', label: 'WebP' },
            ]}
          />
        </div>

        <div className={`space-y-1.5 ${!supportsQuality ? 'opacity-55' : ''}`}>
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-muted">{t('export2d.imageQuality')}</span>
            <label className="flex items-center gap-1 text-[11px] text-foreground">
              <input
                type="checkbox"
                disabled={!supportsQuality}
                checked={!supportsQuality || settings.lossless}
                onChange={(event) => onUpdate({ lossless: event.target.checked })}
                className="accent-accent"
              />
              <span>{t('export2d.lossless')}</span>
            </label>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="range"
              min={10}
              max={100}
              disabled={!supportsQuality || settings.lossless}
              value={settings.quality}
              onChange={(event) => onUpdate({ quality: Number(event.target.value) })}
              className="h-1 min-w-0 flex-1 cursor-pointer accent-accent disabled:cursor-not-allowed"
            />
            <span className="w-9 text-right font-mono text-[11px] text-muted">
              {!supportsQuality || settings.lossless ? '100%' : `${settings.quality}%`}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

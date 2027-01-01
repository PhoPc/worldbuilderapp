import { SelectField, type SelectOption } from '../../../shared/components/SelectField';
import { useTranslation } from '../../../shared/i18n';
import type { CardinalLang, CompassStyle, ScaleBarStyle } from './cartographyStamps';
import { useCartographyStore } from './useCartographyStore';

export function CartoStampControls() {
  const { t } = useTranslation();
  const s = useCartographyStore((st) => st.stampSettings);
  const update = useCartographyStore((st) => st.updateStampSettings);

  const compassStyles: SelectOption[] = [
    { value: 'classic8', label: t('carto.compassClassic') },
    { value: 'minimalNorth', label: t('carto.compassMinimal') },
    { value: 'antique', label: t('carto.compassAntique') },
  ];
  const cardinalOptions: SelectOption[] = [
    { value: 'en', label: 'N / E / S / W' },
    { value: 'tr', label: 'K / D / G / B' },
  ];
  const scaleStyles: SelectOption[] = [
    { value: 'checker', label: t('carto.scaleChecker') },
    { value: 'ruler', label: t('carto.scaleRuler') },
  ];
  const divisionOptions: SelectOption[] = [2, 3, 4, 5].map((n) => ({
    value: String(n),
    label: String(n),
  }));

  return (
    <div className="space-y-2 rounded-[5px] border border-border bg-surface p-2 text-[11px]">
      <div className="grid grid-cols-2 gap-1 rounded-[4px] border border-border bg-input p-0.5">
        {(['compass', 'scaleBar'] as const).map((kind) => (
          <button
            key={kind}
            type="button"
            data-testid={`carto-stamp-kind-${kind}`}
            onClick={() => update({ kind })}
            className={`h-6 rounded-[3px] px-1.5 text-[10px] font-medium transition-colors ${
              s.kind === kind
                ? 'bg-accent text-accent-foreground'
                : 'text-muted hover:bg-hover hover:text-foreground'
            }`}
          >
            {kind === 'compass' ? t('carto.kindCompass') : t('carto.kindScaleBar')}
          </button>
        ))}
      </div>

      {s.kind === 'compass' ? (
        <>
          <div className="space-y-1">
            <span className="text-[10px] text-muted">{t('carto.stampStyle')}</span>
            <SelectField
              value={s.compassStyle}
              options={compassStyles}
              onChange={(val) => update({ compassStyle: val as CompassStyle })}
              ariaLabel={t('carto.stampStyle')}
            />
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <label className="space-y-1">
              <span className="block text-[10px] text-muted">{t('carto.stampSizePx')}</span>
              <input
                type="number"
                min={64}
                max={512}
                value={s.compassSize}
                onChange={(e) =>
                  update({ compassSize: Math.max(64, Math.min(512, Number(e.target.value) || 64)) })
                }
                className="h-7 w-full rounded-[4px] border border-border-strong bg-input px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-[10px] text-muted">{t('carto.compassAngle')}</span>
              <input
                type="number"
                min={0}
                max={360}
                value={s.compassRotation}
                onChange={(e) =>
                  update({
                    compassRotation: ((Math.round(Number(e.target.value) || 0) % 360) + 360) % 360,
                  })
                }
                className="h-7 w-full rounded-[4px] border border-border-strong bg-input px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent"
              />
            </label>
          </div>

          <div className="space-y-1">
            <span className="text-[10px] text-muted">{t('carto.cardinalLetters')}</span>
            <SelectField
              value={s.cardinalLang}
              options={cardinalOptions}
              onChange={(val) => update({ cardinalLang: val as CardinalLang })}
              ariaLabel={t('carto.cardinalLetters')}
            />
          </div>
        </>
      ) : (
        <>
          <div className="space-y-1">
            <span className="text-[10px] text-muted">{t('carto.stampStyle')}</span>
            <SelectField
              value={s.scaleBarStyle}
              options={scaleStyles}
              onChange={(val) => update({ scaleBarStyle: val as ScaleBarStyle })}
              ariaLabel={t('carto.stampStyle')}
            />
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <label className="space-y-1">
              <span className="block text-[10px] text-muted">{t('carto.scaleWidthPx')}</span>
              <input
                type="number"
                min={100}
                max={600}
                value={s.scaleBarWidth}
                onChange={(e) =>
                  update({ scaleBarWidth: Math.max(100, Math.min(600, Number(e.target.value) || 100)) })
                }
                className="h-7 w-full rounded-[4px] border border-border-strong bg-input px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent"
              />
            </label>
            <div className="space-y-1">
              <span className="block text-[10px] text-muted">{t('carto.scaleDivisions')}</span>
              <SelectField
                value={String(s.scaleBarDivisions)}
                options={divisionOptions}
                onChange={(val) => update({ scaleBarDivisions: Number(val) })}
                ariaLabel={t('carto.scaleDivisions')}
              />
            </div>
          </div>

          <label className="block space-y-1">
            <span className="block text-[10px] text-muted">{t('carto.scaleLabel')}</span>
            <input
              type="text"
              data-testid="input-scale-label"
              value={s.scaleBarLabel}
              onChange={(e) => update({ scaleBarLabel: e.target.value })}
              placeholder="500 m"
              className="h-7 w-full rounded-[4px] border border-border-strong bg-input px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent"
            />
          </label>
        </>
      )}

      <div className="space-y-1.5">
        <div className="grid grid-cols-2 gap-1.5">
          <label className="flex items-center justify-between gap-1 rounded-[4px] border border-border bg-input px-1.5 py-1">
            <span className="truncate text-[10px] text-muted">{t('carto.inkColor')}</span>
            <input
              type="color"
              value={s.primaryColor}
              onChange={(e) => update({ primaryColor: e.target.value })}
              className="h-4 w-5 cursor-pointer border-0 bg-transparent p-0"
            />
          </label>
          <label className="flex items-center justify-between gap-1 rounded-[4px] border border-border bg-input px-1.5 py-1">
            <span className="truncate text-[10px] text-muted">{t('carto.accentColor')}</span>
            <input
              type="color"
              value={s.accentColor}
              onChange={(e) => update({ accentColor: e.target.value })}
              className="h-4 w-5 cursor-pointer border-0 bg-transparent p-0"
            />
          </label>
        </div>

        <div className="grid grid-cols-3 gap-1">
          {([
            { id: 'dark', hex: '#1e293b', label: t('carto.quickInkDark') },
            { id: 'light', hex: '#f1f5f9', label: t('carto.quickInkLight') },
            { id: 'amber', hex: '#d97706', label: t('carto.quickInkAmber') },
          ] as const).map((swatch) => {
            const active = s.primaryColor.toLowerCase() === swatch.hex;
            return (
              <button
                key={swatch.id}
                type="button"
                data-testid={`carto-ink-${swatch.id}`}
                onClick={() => update({ primaryColor: swatch.hex })}
                className={`flex h-6 items-center justify-center gap-1 rounded-[4px] border bg-input px-1 text-[10px] text-foreground transition-colors hover:bg-hover ${
                  active ? 'border-accent ring-1 ring-accent' : 'border-border'
                }`}
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-[2px] border border-border-strong"
                  style={{ backgroundColor: swatch.hex }}
                />
                <span className="truncate">{swatch.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <p className="text-[10px] text-subtle">{t('carto.stampHint')}</p>
    </div>
  );
}

import { Lock, Unlock } from 'lucide-react';
import { useTranslation } from '../../../shared/i18n';
import type { Export2dSettings, ExportScope } from './exportTypes';

interface ExportDimensionsColumnProps {
  sourceWidth: number;
  sourceHeight: number;
  hasAreaSelection: boolean;
  settings: Export2dSettings;
  onUpdate: (patch: Partial<Export2dSettings>) => void;
}

function clampDim(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(16384, Math.max(1, Math.round(value)));
}

export function ExportDimensionsColumn({
  sourceWidth,
  sourceHeight,
  hasAreaSelection,
  settings,
  onUpdate,
}: ExportDimensionsColumnProps) {
  const { t } = useTranslation();
  const safeSrcW = Math.max(1, sourceWidth);
  const safeSrcH = Math.max(1, sourceHeight);
  const ratio = safeSrcW / safeSrcH;

  const widthPct = Math.round((settings.width / safeSrcW) * 1000) / 10;
  const heightPct = Math.round((settings.height / safeSrcH) * 1000) / 10;

  const handleWidthChange = (raw: number) => {
    const w = clampDim(raw);
    if (settings.lockRatio) {
      onUpdate({ width: w, height: clampDim(w / ratio) });
    } else {
      onUpdate({ width: w });
    }
  };

  const handleHeightChange = (raw: number) => {
    const h = clampDim(raw);
    if (settings.lockRatio) {
      onUpdate({ height: h, width: clampDim(h * ratio) });
    } else {
      onUpdate({ height: h });
    }
  };

  const handleWidthPctChange = (rawPct: number) => {
    if (!Number.isFinite(rawPct) || rawPct <= 0) return;
    handleWidthChange((safeSrcW * rawPct) / 100);
  };

  const handleHeightPctChange = (rawPct: number) => {
    if (!Number.isFinite(rawPct) || rawPct <= 0) return;
    handleHeightChange((safeSrcH * rawPct) / 100);
  };

  const scopes: ReadonlyArray<{ id: ExportScope; label: string; disabled?: boolean }> = [
    { id: 'allCanvas', label: t('export2d.scopeAllCanvas') },
    { id: 'filledArea', label: t('export2d.scopeFilledArea') },
    { id: 'selectedArea', label: t('export2d.scopeSelectedArea'), disabled: !hasAreaSelection },
  ];

  return (
    <div className="flex flex-col gap-3">
      <div className="space-y-2">
        <h3 className="text-[11px] font-semibold tracking-wider text-muted uppercase">
          {t('export2d.sizeAndRatio')}
        </h3>
        <label className="block space-y-1">
          <span className="text-[11px] text-muted">{t('export2d.widthPx')}</span>
          <input
            type="number"
            min={1}
            max={16384}
            value={settings.width}
            onChange={(event) => handleWidthChange(Number(event.target.value))}
            className="h-8 w-full rounded-md border border-border-strong bg-surface px-2.5 font-mono text-xs text-foreground outline-none focus:border-accent"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-[11px] text-muted">{t('export2d.heightPx')}</span>
          <input
            type="number"
            min={1}
            max={16384}
            value={settings.height}
            onChange={(event) => handleHeightChange(Number(event.target.value))}
            className="h-8 w-full rounded-md border border-border-strong bg-surface px-2.5 font-mono text-xs text-foreground outline-none focus:border-accent"
          />
        </label>
        <button
          type="button"
          onClick={() => {
            const nextLock = !settings.lockRatio;
            if (nextLock) {
              onUpdate({ lockRatio: true, height: clampDim(settings.width / ratio) });
            } else {
              onUpdate({ lockRatio: false });
            }
          }}
          aria-pressed={settings.lockRatio}
          className={`flex h-8 w-full items-center justify-center gap-1.5 rounded-md border text-xs font-medium transition-colors ${
            settings.lockRatio
              ? 'border-accent bg-accent-soft text-foreground'
              : 'border-border-strong bg-surface text-muted hover:bg-hover hover:text-foreground'
          }`}
        >
          {settings.lockRatio ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
          <span>{t('export2d.lockRatio')}</span>
        </button>
      </div>

      <div className="space-y-2 border-t border-border pt-2.5">
        <h3 className="text-[11px] font-semibold tracking-wider text-muted uppercase">
          {t('export2d.percentageScaling')}
        </h3>
        <div className="grid grid-cols-2 gap-1.5">
          <label className="space-y-1">
            <span className="text-[10px] text-muted">{t('export2d.widthPercent')}</span>
            <input
              type="number"
              min={1}
              max={1000}
              step={1}
              value={widthPct}
              onChange={(event) => handleWidthPctChange(Number(event.target.value))}
              className="h-7 w-full rounded border border-border-strong bg-surface px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] text-muted">{t('export2d.heightPercent')}</span>
            <input
              type="number"
              min={1}
              max={1000}
              step={1}
              value={heightPct}
              onChange={(event) => handleHeightPctChange(Number(event.target.value))}
              className="h-7 w-full rounded border border-border-strong bg-surface px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent"
            />
          </label>
        </div>
      </div>

      <div className="space-y-1.5 border-t border-border pt-2.5">
        <h3 className="text-[11px] font-semibold tracking-wider text-muted uppercase">
          {t('export2d.exportScope')}
        </h3>
        <div className="space-y-1">
          {scopes.map((scope) => (
            <label
              key={scope.id}
              className={`flex items-center gap-2 rounded-md border px-2 py-1.5 text-[11px] transition-colors ${
                scope.disabled
                  ? 'cursor-not-allowed border-border bg-panel text-subtle opacity-60'
                  : settings.scope === scope.id
                    ? 'cursor-pointer border-accent bg-accent-soft text-foreground'
                    : 'cursor-pointer border-border bg-surface text-foreground hover:bg-hover'
              }`}
            >
              <input
                type="radio"
                name="export-scope"
                disabled={scope.disabled}
                checked={settings.scope === scope.id}
                onChange={() => onUpdate({ scope: scope.id })}
                className="accent-accent"
              />
              <span>{scope.label}</span>
            </label>
          ))}
        </div>
        {!hasAreaSelection && (
          <p className="text-[10px] text-subtle">{t('export2d.noAreaSelectedHint')}</p>
        )}
      </div>
    </div>
  );
}

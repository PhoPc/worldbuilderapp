import { useState } from 'react';
import { Check, Plus, Trash2, X } from 'lucide-react';
import { Modal } from '../../../shared/components/Modal';
import { useAppStore } from '../../../shared/store/useAppStore';
import { useTranslation } from '../../../shared/i18n';
import { computeAspectRatioLabel } from '../../../shared/storage/preferencesStorage';
import type { New2dMapPayload, ResolutionPreset } from '../../../shared/types/app';

const MIN_DIMENSION = 64;
const MAX_DIMENSION = 16384;

interface New2dMapModalProps {
  onCreate: (payload: New2dMapPayload) => void;
}

export function New2dMapModal({ onCreate }: New2dMapModalProps) {
  const { t } = useTranslation();
  const isOpen = useAppStore((state) => state.isNew2dModalOpen);
  const close = useAppStore((state) => state.closeNew2dModal);
  const presets = useAppStore((state) => state.presets);
  const addCustomPreset = useAppStore((state) => state.addCustomPreset);
  const removeCustomPreset = useAppStore((state) => state.removeCustomPreset);
  const showToast = useAppStore((state) => state.showToast);

  const [selectedPresetId, setSelectedPresetId] = useState<string>('preset-1920x1080');
  const [width, setWidth] = useState<number>(1920);
  const [height, setHeight] = useState<number>(1080);
  const [projectName, setProjectName] = useState<string>('');
  const [isAddingPreset, setIsAddingPreset] = useState<boolean>(false);
  const [presetWidth, setPresetWidth] = useState<number>(2560);
  const [presetHeight, setPresetHeight] = useState<number>(1440);
  const [errorText, setErrorText] = useState<string>('');

  const handleSelectPreset = (preset: ResolutionPreset) => {
    setSelectedPresetId(preset.id);
    setWidth(preset.width);
    setHeight(preset.height);
    setErrorText('');
  };

  const isValidDimension = (value: number): boolean =>
    Number.isFinite(value) && value >= MIN_DIMENSION && value <= MAX_DIMENSION;

  const handleOpenAddPreset = () => {
    setPresetWidth(isValidDimension(width) ? width : 2048);
    setPresetHeight(isValidDimension(height) ? height : 1024);
    setIsAddingPreset(true);
    setErrorText('');
  };

  const handleSaveCustomPreset = () => {
    if (!isValidDimension(presetWidth) || !isValidDimension(presetHeight)) {
      setErrorText(t('new2d.validationRange'));
      return;
    }

    const result = addCustomPreset(presetWidth, presetHeight);
    if (!result.ok || !result.preset) {
      setErrorText(t('new2d.presetExists'));
      return;
    }

    setSelectedPresetId(result.preset.id);
    setWidth(result.preset.width);
    setHeight(result.preset.height);
    setIsAddingPreset(false);
    setErrorText('');
    showToast(
      t('new2d.presetSaved', {
        width: result.preset.width,
        height: result.preset.height,
        ratio: result.preset.ratioLabel,
      }),
    );
  };

  const handleCreate = () => {
    if (!isValidDimension(width) || !isValidDimension(height)) {
      setErrorText(t('new2d.validationRange'));
      return;
    }

    const finalName = projectName.trim() || t('common.defaultMapName');
    onCreate({
      name: finalName,
      width: Math.round(width),
      height: Math.round(height),
    });
    setProjectName('');
    setErrorText('');
  };

  return (
    <Modal isOpen={isOpen} title={t('new2d.title')} onClose={close} maxWidthClass="max-w-md">
      <div className="space-y-4 text-xs">
        <section className="space-y-2">
          <h3 className="text-[11px] font-semibold tracking-wider text-muted uppercase">
            {t('new2d.presetResolutions')}
          </h3>

          <div className="wb-scroll max-h-48 space-y-1.5 overflow-y-auto rounded-lg border border-border-strong bg-surface p-2">
            {presets.map((preset) => {
              const isSelected = selectedPresetId === preset.id;
              return (
                <div
                  key={preset.id}
                  className={`flex items-center gap-1 rounded-md border px-2.5 py-1.5 transition-colors ${
                    isSelected
                      ? 'border-accent bg-accent-soft text-foreground'
                      : 'border-transparent bg-panel text-foreground hover:border-border-strong hover:bg-hover'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectPreset(preset)}
                    className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left"
                  >
                    <span className="font-medium">
                      {preset.width} × {preset.height}{' '}
                      <span className="text-muted">({preset.ratioLabel})</span>
                    </span>
                    {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-accent" />}
                  </button>
                  {preset.isCustom && (
                    <button
                      type="button"
                      onClick={() => removeCustomPreset(preset.id)}
                      aria-label={t('new2d.deletePreset')}
                      title={t('new2d.deletePreset')}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-subtle transition-colors hover:bg-danger-soft hover:text-danger"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {!isAddingPreset ? (
            <button
              type="button"
              onClick={handleOpenAddPreset}
              className="flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-dashed border-border-strong bg-surface px-3 text-xs font-medium text-foreground transition-colors hover:border-accent hover:bg-accent-soft"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t('new2d.addCustomPreset')}</span>
            </button>
          ) : (
            <div className="space-y-2 rounded-lg border border-accent bg-accent-soft/40 p-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-foreground">
                  {t('new2d.customPresetRatio', {
                    ratio: computeAspectRatioLabel(presetWidth, presetHeight),
                  })}
                </span>
                <button
                  type="button"
                  onClick={() => setIsAddingPreset(false)}
                  aria-label={t('common.cancel')}
                  className="rounded p-0.5 text-muted hover:bg-hover hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={MIN_DIMENSION}
                  max={MAX_DIMENSION}
                  value={presetWidth}
                  onChange={(event) => setPresetWidth(Number(event.target.value))}
                  aria-label={t('new2d.width')}
                  className="h-8 min-w-0 flex-1 rounded-md border border-border-strong bg-surface px-2 text-xs text-foreground outline-none focus:border-accent"
                />
                <span className="text-muted">×</span>
                <input
                  type="number"
                  min={MIN_DIMENSION}
                  max={MAX_DIMENSION}
                  value={presetHeight}
                  onChange={(event) => setPresetHeight(Number(event.target.value))}
                  aria-label={t('new2d.height')}
                  className="h-8 min-w-0 flex-1 rounded-md border border-border-strong bg-surface px-2 text-xs text-foreground outline-none focus:border-accent"
                />
                <button
                  type="button"
                  onClick={handleSaveCustomPreset}
                  className="h-8 shrink-0 rounded-md bg-accent px-3 text-xs font-medium text-accent-foreground hover:bg-accent-hover"
                >
                  {t('new2d.savePreset')}
                </button>
              </div>
            </div>
          )}
        </section>

        <section className="space-y-2.5 border-t border-border pt-3.5">
          <h3 className="text-[11px] font-semibold tracking-wider text-muted uppercase">
            {t('new2d.customResolution')}
          </h3>

          <label className="block space-y-1">
            <span className="text-muted">{t('new2d.projectName')}</span>
            <input
              type="text"
              value={projectName}
              onChange={(event) => setProjectName(event.target.value)}
              placeholder={t('new2d.projectNamePlaceholder')}
              className="h-8 w-full rounded-md border border-border-strong bg-surface px-2.5 text-xs text-foreground outline-none focus:border-accent"
            />
          </label>

          <div className="flex items-end gap-2">
            <label className="min-w-0 flex-1 space-y-1">
              <span className="block text-muted">{t('new2d.width')}</span>
              <input
                type="number"
                min={MIN_DIMENSION}
                max={MAX_DIMENSION}
                value={width}
                onChange={(event) => {
                  setWidth(Number(event.target.value));
                  setSelectedPresetId('');
                  setErrorText('');
                }}
                className="h-8 w-full rounded-md border border-border-strong bg-surface px-2.5 text-xs text-foreground outline-none focus:border-accent"
              />
            </label>
            <span className="pb-1.5 text-sm text-muted">×</span>
            <label className="min-w-0 flex-1 space-y-1">
              <span className="block text-muted">{t('new2d.height')}</span>
              <input
                type="number"
                min={MIN_DIMENSION}
                max={MAX_DIMENSION}
                value={height}
                onChange={(event) => {
                  setHeight(Number(event.target.value));
                  setSelectedPresetId('');
                  setErrorText('');
                }}
                className="h-8 w-full rounded-md border border-border-strong bg-surface px-2.5 text-xs text-foreground outline-none focus:border-accent"
              />
            </label>
            <button
              type="button"
              onClick={handleCreate}
              className="h-8 shrink-0 rounded-md bg-accent px-4 text-xs font-semibold text-accent-foreground transition-colors hover:bg-accent-hover"
            >
              {t('common.create')}
            </button>
          </div>

          {errorText && (
            <p className="rounded-md bg-danger-soft px-2.5 py-1.5 text-[11px] font-medium text-danger">
              {errorText}
            </p>
          )}
        </section>
      </div>
    </Modal>
  );
}

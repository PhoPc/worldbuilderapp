import { useState } from 'react';
import { Archive, Check, FolderOutput, Loader2 } from 'lucide-react';
import { SelectField } from '../../../shared/components/SelectField';
import { useTranslation } from '../../../shared/i18n';
import { isDesktopApp } from '../../../shared/storage/desktopBridge';
import type { EnginePackageMinimapStyle, EnginePackageOptions, TargetGameEngine } from './enginePackageTypes';

interface EnginePackageTabProps {
  baseName: string;
  onBaseNameChange: (next: string) => void;
  disabled: boolean;
  isExporting: boolean;
  onCancel: () => void;
  onExportZip: (options: EnginePackageOptions) => void;
  onExportFolder: (options: EnginePackageOptions) => void;
}

export function EnginePackageTab({
  baseName,
  onBaseNameChange,
  disabled,
  isExporting,
  onCancel,
  onExportZip,
  onExportFolder,
}: EnginePackageTabProps) {
  const { t } = useTranslation();
  const isDesktop = isDesktopApp();

  const [targetEngine, setTargetEngine] = useState<TargetGameEngine>('godot4');
  const [addGodotCol, setAddGodotCol] = useState(true);
  const [includeMinimap, setIncludeMinimap] = useState(true);
  const [minimapStyle, setMinimapStyle] = useState<EnginePackageMinimapStyle>('shaded');
  const [includeLoaderScript, setIncludeLoaderScript] = useState(true);

  const handleEngineChange = (val: string) => {
    const next = val as TargetGameEngine;
    setTargetEngine(next);
    setAddGodotCol(next === 'godot4');
    if (next === 'generic') setIncludeLoaderScript(false);
    else setIncludeLoaderScript(true);
  };

  const options: EnginePackageOptions = {
    targetEngine,
    baseName,
    addGodotCollisionSuffixes: addGodotCol,
    includeMinimap,
    minimapStyle,
    includeLoaderScript: targetEngine !== 'generic' && includeLoaderScript,
  };

  const scriptFile =
    targetEngine === 'godot4'
      ? 'worldbuilder_loader.gd'
      : targetEngine === 'unity'
        ? 'WorldBuilderLevelLoader.cs'
        : null;

  const packageEntries = [
    { name: 'level.glb', active: true },
    { name: 'level_metadata.json', active: true },
    { name: 'minimap.png', active: includeMinimap },
    ...(scriptFile ? [{ name: scriptFile, active: includeLoaderScript }] : []),
    { name: 'IMPORT_README.txt', active: true },
  ];

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <span className="wb-section-title">{t('export3d.pkgTargetEngine')}</span>
          <SelectField
            size="sm"
            ariaLabel={t('export3d.pkgTargetEngine')}
            value={targetEngine}
            onChange={handleEngineChange}
            options={[
              { value: 'godot4', label: 'Godot 4' },
              { value: 'unity', label: 'Unity' },
              { value: 'generic', label: t('export3d.pkgEngineGeneric') },
            ]}
          />
        </div>
        <label className="block space-y-1">
          <span className="wb-section-title">{t('export3d.fileName')}</span>
          <input
            type="text"
            value={baseName}
            onChange={(e) => onBaseNameChange(e.target.value)}
            className="h-7 w-full rounded-[4px] border border-border-strong bg-input px-2 text-xs text-foreground outline-none focus:border-accent"
          />
        </label>
      </div>

      <div className="space-y-1.5 rounded-[5px] border border-border bg-surface p-2.5 text-xs">
        <label className="flex cursor-pointer items-start gap-2">
          <input
            type="checkbox"
            checked={addGodotCol}
            onChange={(e) => setAddGodotCol(e.target.checked)}
            className="mt-0.5 accent-accent"
          />
          <div className="min-w-0">
            <span className="block text-[11px] font-medium text-foreground">{t('export3d.pkgGodotCol')}</span>
            <span className="block text-[10px] text-subtle">{t('export3d.pkgGodotColHint')}</span>
          </div>
        </label>

        <div className="flex items-center gap-2 border-t border-border pt-1.5">
          <label className="flex flex-1 cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={includeMinimap}
              onChange={(e) => setIncludeMinimap(e.target.checked)}
              className="accent-accent"
            />
            <span className="text-[11px] font-medium text-foreground">{t('export3d.pkgIncludeMinimap')}</span>
          </label>
          <div className={`w-28 ${!includeMinimap ? 'pointer-events-none opacity-45' : ''}`}>
            <SelectField
              size="sm"
              ariaLabel={t('minimap.renderStyle')}
              value={minimapStyle}
              onChange={(v) => setMinimapStyle(v as EnginePackageMinimapStyle)}
              options={[
                { value: 'shaded', label: t('minimap.styleShaded') },
                { value: 'tactical', label: t('minimap.styleTactical') },
              ]}
            />
          </div>
        </div>

        {scriptFile && (
          <label className="flex cursor-pointer items-center gap-2 border-t border-border pt-1.5">
            <input
              type="checkbox"
              checked={includeLoaderScript}
              onChange={(e) => setIncludeLoaderScript(e.target.checked)}
              className="accent-accent"
            />
            <span className="flex-1 text-[11px] font-medium text-foreground">{t('export3d.pkgIncludeScript')}</span>
            <span className="font-mono text-[10px] text-muted">{scriptFile}</span>
          </label>
        )}
      </div>

      <div className="space-y-1 rounded-[4px] border border-border bg-input/60 p-2">
        <span className="block text-[9.5px] font-semibold uppercase tracking-wide text-subtle">
          {t('export3d.pkgContents')}
        </span>
        <div className="flex flex-wrap gap-1.5">
          {packageEntries.filter((e) => e.active).map((entry) => (
            <span key={entry.name} className="inline-flex items-center gap-1 rounded-[3px] border border-border bg-panel px-1.5 py-0.5 font-mono text-[10px] text-foreground">
              <Check className="h-2.5 w-2.5 text-accent" />
              {entry.name}
            </span>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
        <button
          type="button"
          disabled={isExporting}
          onClick={onCancel}
          className="h-8 rounded-[4px] border border-border-strong bg-surface px-3 text-xs font-medium text-foreground hover:bg-hover disabled:opacity-50"
        >
          {t('common.cancel')}
        </button>
        {isDesktop && (
          <button
            type="button"
            disabled={isExporting || disabled}
            onClick={() => onExportFolder(options)}
            className="flex h-8 items-center gap-1.5 rounded-[4px] border border-border-strong bg-surface px-3 text-xs font-medium text-foreground hover:border-accent hover:bg-accent-soft disabled:opacity-50"
          >
            <FolderOutput className="h-3.5 w-3.5 text-accent" />
            <span>{t('export3d.pkgExportFolder')}</span>
          </button>
        )}
        <button
          type="button"
          disabled={isExporting || disabled}
          onClick={() => onExportZip(options)}
          className="flex h-8 items-center gap-1.5 rounded-[4px] bg-accent px-3.5 text-xs font-semibold text-accent-foreground hover:bg-accent-hover disabled:opacity-50"
        >
          {isExporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Archive className="h-3.5 w-3.5" />}
          <span>{isExporting ? t('export3d.exporting') : t('export3d.pkgExportZip')}</span>
        </button>
      </div>
    </div>
  );
}

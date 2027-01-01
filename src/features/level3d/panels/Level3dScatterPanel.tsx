import { useRef, useState } from 'react';
import { Eraser, Loader2, LocateFixed, Paintbrush, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { SelectField } from '../../../shared/components/SelectField';
import { useAppStore } from '../../../shared/store/useAppStore';
import { useTranslation } from '../../../shared/i18n';
import { importCustomAssetFiles } from '../customAssets/customAssetImportHelper';
import { snapScatterInstancesToGround } from '../scatter/scatterBrushMath';
import { getDefaultCollisionForSource, MAX_SCATTER_INSTANCES, type ScatterPresetKind } from '../scatter/scatterTypes';
import { buildNewScatterLayer, cloneScatterInstance } from '../store/level3dScatterHelpers';
import { useLevel3dStore } from '../store/useLevel3dStore';

export function Level3dScatterPanel() {
  const { t } = useTranslation();
  const showToast = useAppStore((s) => s.showToast);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isImporting, setIsImporting] = useState(false);

  const brush = useLevel3dStore((s) => s.scatterBrush);
  const customAssets = useLevel3dStore((s) => s.customAssets);
  const addCustomAsset = useLevel3dStore((s) => s.addCustomAsset);
  const scatters = useLevel3dStore((s) => s.scatters);
  const selectedScatterId = useLevel3dStore((s) => s.selectedScatterId);
  const activeTool = useLevel3dStore((s) => s.activeTool);
  const setScatterBrush = useLevel3dStore((s) => s.setScatterBrush);
  const startScatterTool = useLevel3dStore((s) => s.startScatterTool);
  const addScatterLayerTemp = useLevel3dStore((s) => s.addScatterLayerTemp);
  const commitNewScatterLayer = useLevel3dStore((s) => s.commitNewScatterLayer);
  const commitScatterChange = useLevel3dStore((s) => s.commitScatterChange);
  const clearScatterLayer = useLevel3dStore((s) => s.clearScatterLayer);

  const selectedLayer = scatters.find((l) => l.id === selectedScatterId) ?? null;

  const sourceOptions = [
    { value: 'preset:pine', label: t('scatter.presetPine') },
    { value: 'preset:tree', label: t('scatter.presetTree') },
    { value: 'preset:rock', label: t('scatter.presetRock') },
    { value: 'preset:bush', label: t('scatter.presetBush') },
    { value: 'preset:grass', label: t('scatter.presetGrass') },
    ...customAssets.map((a) => ({ value: `custom:${a.id}`, label: `${a.name} (.${a.format})` })),
  ];
  const currentSourceValue =
    brush.sourceType === 'custom' && brush.customAssetId ? `custom:${brush.customAssetId}` : `preset:${brush.presetKind}`;

  const handleSourceChange = (val: string) => {
    if (val.startsWith('custom:')) {
      const assetId = val.slice(7);
      const col = getDefaultCollisionForSource('custom');
      setScatterBrush({ sourceType: 'custom', customAssetId: assetId, enableCollision: col, colorTint: '#ffffff' });
      return;
    }
    const kind = val.slice(7) as ScatterPresetKind;
    const col = getDefaultCollisionForSource('preset', kind);
    const spacing = kind === 'grass' ? 0.6 : kind === 'bush' ? 1.1 : kind === 'rock' ? 1.4 : 1.8;
    setScatterBrush({ sourceType: 'preset', presetKind: kind, customAssetId: null, enableCollision: col, minSpacing: spacing, colorTint: '#ffffff' });
  };

  const getPresetLabel = (kind: ScatterPresetKind): string => {
    switch (kind) {
      case 'pine': return t('scatter.presetPine');
      case 'tree': return t('scatter.presetTree');
      case 'rock': return t('scatter.presetRock');
      case 'bush': return t('scatter.presetBush');
      case 'grass': return t('scatter.presetGrass');
    }
  };

  const handleNewLayer = () => {
    const label = brush.sourceType === 'custom'
      ? (customAssets.find((a) => a.id === brush.customAssetId)?.name ?? t('scatter.layerDefault'))
      : getPresetLabel(brush.presetKind);
    const layer = buildNewScatterLayer(scatters, brush, label);
    addScatterLayerTemp(layer);
    commitNewScatterLayer(layer);
    if (activeTool !== 'scatter') startScatterTool();
  };

  const handleSnapToGround = () => {
    if (!selectedLayer || selectedLayer.instances.length === 0) return;
    const st = useLevel3dStore.getState();
    const before = selectedLayer.instances.map(cloneScatterInstance);
    const after = snapScatterInstancesToGround(selectedLayer.instances, st.objects, new Map());
    commitScatterChange(selectedLayer.id, { instances: before }, { instances: after });
  };

  const handleCustomModelFiles = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    event.target.value = '';

    setIsImporting(true);
    try {
      const { imported, failedNames, largeNames } = await importCustomAssetFiles(files);
      for (const name of largeNames) {
        showToast(t('project.largeModelWarning', { name }));
      }
      for (const asset of imported) {
        addCustomAsset(asset);
      }
      for (const name of failedNames) {
        showToast(t('level3d.customObjectLoadError', { name }));
      }
      if (imported.length > 0) {
        showToast(t('level3d.customObjectsAdded', { count: imported.length }));
        const latest = imported[imported.length - 1];
        if (latest) {
          setScatterBrush({
            sourceType: 'custom',
            customAssetId: latest.id,
            enableCollision: getDefaultCollisionForSource('custom'),
            colorTint: '#ffffff',
            mode: 'paint',
          });
          if (useLevel3dStore.getState().activeTool !== 'scatter') startScatterTool();
        }
      }
    } finally {
      setIsImporting(false);
    }
  };

  const activeCollision = selectedLayer ? selectedLayer.enableCollision : brush.enableCollision;
  const activeTint = selectedLayer ? selectedLayer.colorTint : brush.colorTint;

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="wb-section-title">{t('scatter.panelTitle')}</h3>
        {selectedLayer && (
          <span className="truncate rounded-[3px] border border-accent/40 bg-accent-soft px-1.5 py-0.5 font-mono text-[9.5px] text-foreground">
            {selectedLayer.instances.length}/{MAX_SCATTER_INSTANCES}
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-1">
        <button
          type="button"
          onClick={() => { setScatterBrush({ mode: 'paint' }); if (activeTool !== 'scatter') startScatterTool(); }}
          className={`flex h-7 items-center justify-center gap-1 rounded-[4px] border text-[11px] font-medium ${
            brush.mode === 'paint' && activeTool === 'scatter'
              ? 'border-accent bg-accent-soft text-foreground'
              : 'border-border bg-surface text-muted hover:bg-hover hover:text-foreground'
          }`}
        >
          <Paintbrush className="h-3.5 w-3.5 text-accent" />
          <span>{t('scatter.modePaint')}</span>
        </button>
        <button
          type="button"
          onClick={() => { setScatterBrush({ mode: 'erase' }); if (activeTool !== 'scatter') startScatterTool(); }}
          className={`flex h-7 items-center justify-center gap-1 rounded-[4px] border text-[11px] font-medium ${
            brush.mode === 'erase' && activeTool === 'scatter'
              ? 'border-danger bg-danger-soft text-danger'
              : 'border-border bg-surface text-muted hover:bg-hover hover:text-foreground'
          }`}
        >
          <Eraser className="h-3.5 w-3.5" />
          <span>{t('scatter.modeErase')}</span>
        </button>
      </div>

      <div className="space-y-1">
        <span className="block text-[10px] font-medium text-muted">{t('scatter.source')}</span>
        <SelectField size="sm" ariaLabel={t('scatter.source')} value={currentSourceValue} onChange={handleSourceChange} options={sourceOptions} />
        <input
          ref={fileInputRef}
          type="file"
          accept=".glb,.gltf,.obj"
          multiple
          onChange={(e) => void handleCustomModelFiles(e)}
          className="hidden"
        />
        <button
          type="button"
          disabled={isImporting}
          onClick={() => fileInputRef.current?.click()}
          className="flex h-7 w-full items-center justify-center gap-1 rounded-[4px] border border-border-strong bg-surface px-2 text-[10.5px] font-medium text-foreground transition-colors hover:border-accent hover:bg-accent-soft disabled:opacity-60"
        >
          {isImporting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
          ) : (
            <Plus className="h-3.5 w-3.5 text-accent" />
          )}
          <span>{isImporting ? t('level3d.loadingObject') : t('scatter.addCustomModel')}</span>
        </button>
      </div>

      <label className="block space-y-0.5">
        <div className="flex justify-between text-[10px] text-muted">
          <span>{t('level3d.brushRadius')}</span>
          <span className="font-mono">{brush.radius.toFixed(1)}m</span>
        </div>
        <input type="range" min={1} max={15} step={0.5} value={brush.radius} onChange={(e) => setScatterBrush({ radius: Number(e.target.value) })} className="h-1.5 w-full cursor-pointer accent-accent" />
      </label>

      <div className="grid grid-cols-2 gap-1.5">
        <label className="space-y-0.5">
          <span className="block text-[10px] text-muted">{t('scatter.density')}</span>
          <input type="number" min={1} max={16} step={1} value={brush.density} onChange={(e) => setScatterBrush({ density: Math.max(1, Math.min(16, Number(e.target.value) || 1)) })} className="h-7 w-full rounded-[4px] border border-border-strong bg-input px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent" />
        </label>
        <label className="space-y-0.5">
          <span className="block text-[10px] text-muted">{t('scatter.minSpacing')}</span>
          <input type="number" min={0.2} max={10} step={0.1} value={brush.minSpacing} onChange={(e) => setScatterBrush({ minSpacing: Math.max(0.2, Math.min(10, Number(e.target.value) || 0.2)) })} className="h-7 w-full rounded-[4px] border border-border-strong bg-input px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent" />
        </label>
        <label className="space-y-0.5">
          <span className="block text-[10px] text-muted">{t('scatter.minScale')}</span>
          <input type="number" min={0.2} max={4} step={0.05} value={brush.minScale} onChange={(e) => setScatterBrush({ minScale: Math.max(0.2, Number(e.target.value) || 0.2) })} className="h-7 w-full rounded-[4px] border border-border-strong bg-input px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent" />
        </label>
        <label className="space-y-0.5">
          <span className="block text-[10px] text-muted">{t('scatter.maxScale')}</span>
          <input type="number" min={0.2} max={5} step={0.05} value={brush.maxScale} onChange={(e) => setScatterBrush({ maxScale: Math.max(0.2, Number(e.target.value) || 0.2) })} className="h-7 w-full rounded-[4px] border border-border-strong bg-input px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent" />
        </label>
      </div>

      <label className="block space-y-0.5">
        <div className="flex justify-between text-[10px] text-muted">
          <span>{t('scatter.maxSlope')}</span>
          <span className="font-mono">{brush.maxSlopeDeg}°</span>
        </div>
        <input type="range" min={5} max={85} step={1} value={brush.maxSlopeDeg} onChange={(e) => setScatterBrush({ maxSlopeDeg: Number(e.target.value) })} className="h-1.5 w-full cursor-pointer accent-accent" />
      </label>

      <div className="space-y-1">
        <label className="flex cursor-pointer items-center justify-between rounded-[4px] border border-border bg-surface px-2 py-1 text-[11px] text-foreground">
          <span>{t('scatter.randomRotY')}</span>
          <input type="checkbox" checked={brush.randomRotationY} onChange={(e) => setScatterBrush({ randomRotationY: e.target.checked })} />
        </label>
        <label className="flex cursor-pointer items-center justify-between rounded-[4px] border border-border bg-surface px-2 py-1 text-[11px] text-foreground">
          <span>{t('scatter.alignNormal')}</span>
          <input type="checkbox" checked={brush.alignNormal} onChange={(e) => setScatterBrush({ alignNormal: e.target.checked })} />
        </label>
        <label className="flex cursor-pointer items-center justify-between rounded-[4px] border border-border bg-surface px-2 py-1 text-[11px] text-foreground">
          <span>{t('scatter.walkCollision')}</span>
          <input
            type="checkbox"
            checked={activeCollision}
            onChange={(e) => {
              const checked = e.target.checked;
              setScatterBrush({ enableCollision: checked });
              if (selectedLayer) commitScatterChange(selectedLayer.id, { enableCollision: selectedLayer.enableCollision }, { enableCollision: checked });
            }}
          />
        </label>
      </div>

      <div className="space-y-1">
        <span className="block text-[10px] text-muted">{t('level3d.colorTint')}</span>
        <div className="flex h-7 items-center gap-1 rounded-[4px] border border-border-strong bg-input px-1">
          <input
            type="color"
            value={activeTint}
            onChange={(e) => {
              const hex = e.target.value;
              setScatterBrush({ colorTint: hex });
              if (selectedLayer) commitScatterChange(selectedLayer.id, { colorTint: selectedLayer.colorTint }, { colorTint: hex });
            }}
            aria-label={t('level3d.colorTint')}
            className="h-5 w-7 cursor-pointer border-0 bg-transparent p-0"
          />
          <span className="flex-1 truncate font-mono text-[10px] uppercase text-foreground">{activeTint}</span>
          {activeTint.toLowerCase() !== '#ffffff' && (
            <button
              type="button"
              onClick={() => {
                setScatterBrush({ colorTint: '#ffffff' });
                if (selectedLayer) commitScatterChange(selectedLayer.id, { colorTint: selectedLayer.colorTint }, { colorTint: '#ffffff' });
              }}
              aria-label={t('level3d.resetTint')}
              className="text-muted hover:text-foreground"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1 border-t border-border pt-2">
        <button type="button" onClick={handleNewLayer} className="col-span-2 flex h-7 items-center justify-center gap-1 rounded-[4px] border border-border-strong bg-surface text-[11px] font-medium text-foreground hover:border-accent hover:bg-accent-soft">
          <Plus className="h-3.5 w-3.5 text-accent" />
          <span>{t('scatter.newLayer')}</span>
        </button>
        <button type="button" disabled={!selectedLayer || selectedLayer.instances.length === 0} onClick={handleSnapToGround} className="flex h-7 items-center justify-center gap-1 rounded-[4px] border border-border bg-surface text-[10px] font-medium text-foreground hover:bg-hover disabled:opacity-40">
          <LocateFixed className="h-3 w-3 text-accent" />
          <span>{t('scatter.snapGround')}</span>
        </button>
        <button type="button" disabled={!selectedLayer || selectedLayer.instances.length === 0} onClick={() => selectedLayer && clearScatterLayer(selectedLayer.id)} className="flex h-7 items-center justify-center gap-1 rounded-[4px] border border-border bg-surface text-[10px] font-medium text-foreground hover:bg-danger-soft hover:text-danger disabled:opacity-40">
          <Trash2 className="h-3 w-3" />
          <span>{t('scatter.clearLayer')}</span>
        </button>
      </div>
    </section>
  );
}

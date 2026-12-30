import { Eraser, RotateCcw } from 'lucide-react';
import { useTranslation } from '../../../shared/i18n';
import { TERRAIN_PAINT_PRESETS } from '../primitives/terrainPaintEngine';
import { useLevel3dStore } from '../store/useLevel3dStore';

export function TerrainPaintSection() {
  const { t } = useTranslation();
  const terrainPaintBrush = useLevel3dStore((s) => s.terrainPaintBrush);
  const setTerrainPaintBrush = useLevel3dStore((s) => s.setTerrainPaintBrush);
  const resetSelectedTerrainPaint = useLevel3dStore((s) => s.resetSelectedTerrainPaint);
  const activeTool = useLevel3dStore((s) => s.activeTool);
  const setActiveTool = useLevel3dStore((s) => s.setActiveTool);

  const ensureMorphTool = () => {
    if (activeTool !== 'morph') setActiveTool('morph');
  };

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-1">
        {TERRAIN_PAINT_PRESETS.map((preset) => {
          const isActive =
            !terrainPaintBrush.erase &&
            terrainPaintBrush.color.toLowerCase() === preset.color.toLowerCase();
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setTerrainPaintBrush({ color: preset.color, erase: false });
                ensureMorphTool();
              }}
              className={`flex h-7 items-center gap-1 rounded border px-1.5 text-[10px] font-medium ${
                isActive
                  ? 'border-accent bg-accent-soft text-foreground'
                  : 'border-border bg-surface text-muted hover:bg-hover hover:text-foreground'
              }`}
            >
              <span
                className="h-3 w-3 shrink-0 rounded-sm border border-black/20"
                style={{ backgroundColor: preset.color }}
              />
              <span className="truncate">{t(preset.labelKey)}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => {
            setTerrainPaintBrush({ erase: !terrainPaintBrush.erase });
            ensureMorphTool();
          }}
          className={`flex h-7 items-center justify-center gap-1 rounded border px-1.5 text-[10px] font-medium ${
            terrainPaintBrush.erase
              ? 'border-danger bg-danger-soft text-danger'
              : 'border-border bg-surface text-muted hover:bg-hover hover:text-foreground'
          }`}
        >
          <Eraser className="h-3 w-3 shrink-0" />
          <span className="truncate">{t('level3d.paintErase')}</span>
        </button>
      </div>

      <label className="flex h-7 items-center gap-2 rounded-[4px] border border-border-strong bg-input px-1.5">
        <span className="text-[10px] text-muted">{t('level3d.paintCustomColor')}</span>
        <input
          type="color"
          value={terrainPaintBrush.color}
          onChange={(e) => {
            setTerrainPaintBrush({ color: e.target.value, erase: false });
            ensureMorphTool();
          }}
          aria-label={t('level3d.paintCustomColor')}
          className="ml-auto h-5 w-8 cursor-pointer border-0 bg-transparent p-0"
        />
        <span className="font-mono text-[10px] text-foreground uppercase">
          {terrainPaintBrush.color}
        </span>
      </label>

      <div className="space-y-1.5">
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[10px]">
            <span className="text-muted">{t('level3d.brushRadius')}</span>
            <span className="font-mono text-foreground">{terrainPaintBrush.radius.toFixed(1)} m</span>
          </div>
          <input
            type="range"
            min={0.5}
            max={15}
            step={0.5}
            value={terrainPaintBrush.radius}
            onChange={(e) => setTerrainPaintBrush({ radius: Number(e.target.value) })}
            className="h-1.5 w-full accent-accent"
          />
        </label>

        <label className="block space-y-0.5">
          <div className="flex justify-between text-[10px]">
            <span className="text-muted">{t('level3d.paintStrength')}</span>
            <span className="font-mono text-foreground">{terrainPaintBrush.strength}%</span>
          </div>
          <input
            type="range"
            min={5}
            max={100}
            step={5}
            value={terrainPaintBrush.strength}
            onChange={(e) => setTerrainPaintBrush({ strength: Number(e.target.value) })}
            className="h-1.5 w-full accent-accent"
          />
        </label>

        <label className="block space-y-0.5">
          <div className="flex justify-between text-[10px]">
            <span className="text-muted">{t('level3d.brushFalloff')}</span>
            <span className="font-mono text-foreground">{terrainPaintBrush.falloff}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={terrainPaintBrush.falloff}
            onChange={(e) => setTerrainPaintBrush({ falloff: Number(e.target.value) })}
            className="h-1.5 w-full accent-accent"
          />
        </label>
      </div>

      <button
        type="button"
        onClick={resetSelectedTerrainPaint}
        className="flex h-7 w-full items-center justify-center gap-1.5 rounded border border-border-strong bg-surface text-[11px] font-medium text-foreground hover:bg-hover"
      >
        <RotateCcw className="h-3 w-3" />
        <span>{t('level3d.resetPaint')}</span>
      </button>
    </div>
  );
}

import { useRef } from 'react';
import { RotateCcw } from 'lucide-react';
import { useTranslation } from '../../../shared/i18n';
import { DEFAULT_OBJECT_MORPH } from '../primitives/meshMorphEngine';
import { useLevel3dStore } from '../store/useLevel3dStore';
import type { ObjectMorphParams, SceneObject3d, TerrainSculptMode } from '../types';
import { TerrainPaintSection } from './TerrainPaintSection';

interface Level3dMorphInspectorProps {
  object: SceneObject3d;
}

export function Level3dMorphInspector({ object }: Level3dMorphInspectorProps) {
  const { t } = useTranslation();
  const terrainToolTab = useLevel3dStore((s) => s.terrainToolTab);
  const setTerrainToolTab = useLevel3dStore((s) => s.setTerrainToolTab);
  const terrainBrush = useLevel3dStore((s) => s.terrainBrush);
  const setTerrainBrush = useLevel3dStore((s) => s.setTerrainBrush);
  const setActiveTool = useLevel3dStore((s) => s.setActiveTool);
  const activeTool = useLevel3dStore((s) => s.activeTool);
  const resetSelectedTerrain = useLevel3dStore((s) => s.resetSelectedTerrain);
  const resetSelectedMorph = useLevel3dStore((s) => s.resetSelectedMorph);
  const updateObjectLive = useLevel3dStore((s) => s.updateObjectLive);
  const commitObjectChange = useLevel3dStore((s) => s.commitObjectChange);

  const beforeMorphRef = useRef<ObjectMorphParams | null>(null);

  if (object.kind === 'custom') return null;

  if (object.kind === 'terrain') {
    const modes: ReadonlyArray<{ id: TerrainSculptMode; label: string }> = [
      { id: 'raise', label: t('level3d.sculptRaise') },
      { id: 'lower', label: t('level3d.sculptLower') },
      { id: 'smooth', label: t('level3d.sculptSmooth') },
      { id: 'flatten', label: t('level3d.sculptFlatten') },
      { id: 'noise', label: t('level3d.sculptNoise') },
    ];

    return (
      <div className="space-y-2 border-t border-border pt-2">
        <div className="flex items-center justify-between gap-2">
          <span className="wb-section-title">
            {t('level3d.morphTerrain')}
          </span>
          <button
            type="button"
            onClick={() => setActiveTool(activeTool === 'morph' ? 'move' : 'morph')}
            className={`h-6 rounded-[4px] border px-2 text-[10px] font-medium ${
              activeTool === 'morph'
                ? 'border-accent bg-accent-soft text-foreground'
                : 'border-border-strong bg-surface text-muted hover:text-foreground'
            }`}
          >
            {t('level3d.toolMorph')} (M)
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1 rounded-[4px] border border-border bg-input p-0.5">
          <button
            type="button"
            onClick={() => {
              setTerrainToolTab('sculpt');
              if (activeTool !== 'morph') setActiveTool('morph');
            }}
            className={`h-6 rounded-[3px] text-[10px] font-semibold ${
              terrainToolTab === 'sculpt'
                ? 'border border-accent bg-accent-soft text-foreground'
                : 'border border-transparent text-muted hover:text-foreground'
            }`}
          >
            {t('level3d.terrainTabSculpt')}
          </button>
          <button
            type="button"
            onClick={() => {
              setTerrainToolTab('paint');
              if (activeTool !== 'morph') setActiveTool('morph');
            }}
            className={`h-6 rounded-[3px] text-[10px] font-semibold ${
              terrainToolTab === 'paint'
                ? 'border border-accent bg-accent-soft text-foreground'
                : 'border border-transparent text-muted hover:text-foreground'
            }`}
          >
            {t('level3d.terrainTabPaint')}
          </button>
        </div>

        {terrainToolTab === 'paint' ? (
          <TerrainPaintSection />
        ) : (
          <>
            <div className="grid grid-cols-3 gap-1">
              {modes.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setTerrainBrush({ mode: m.id });
                    if (activeTool !== 'morph') setActiveTool('morph');
                  }}
                  className={`h-6 rounded border px-1 text-[10px] font-medium ${
                    terrainBrush.mode === m.id
                      ? 'border-accent bg-accent-soft text-foreground'
                      : 'border-border bg-surface text-muted hover:bg-hover hover:text-foreground'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              <label className="block space-y-0.5">
                <div className="flex justify-between text-[10px]">
                  <span className="text-muted">{t('level3d.brushRadius')}</span>
                  <span className="font-mono text-foreground">{terrainBrush.radius.toFixed(1)} m</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={15}
                  step={0.5}
                  value={terrainBrush.radius}
                  onChange={(e) => setTerrainBrush({ radius: Number(e.target.value) })}
                  className="h-1.5 w-full accent-accent"
                />
              </label>

              <label className="block space-y-0.5">
                <div className="flex justify-between text-[10px]">
                  <span className="text-muted">{t('level3d.brushStrength')}</span>
                  <span className="font-mono text-foreground">{terrainBrush.strength}%</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={100}
                  step={5}
                  value={terrainBrush.strength}
                  onChange={(e) => setTerrainBrush({ strength: Number(e.target.value) })}
                  className="h-1.5 w-full accent-accent"
                />
              </label>

              <label className="block space-y-0.5">
                <div className="flex justify-between text-[10px]">
                  <span className="text-muted">{t('level3d.brushFalloff')}</span>
                  <span className="font-mono text-foreground">{terrainBrush.falloff}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={terrainBrush.falloff}
                  onChange={(e) => setTerrainBrush({ falloff: Number(e.target.value) })}
                  className="h-1.5 w-full accent-accent"
                />
              </label>
            </div>

            <button
              type="button"
              onClick={resetSelectedTerrain}
              className="flex h-7 w-full items-center justify-center gap-1.5 rounded border border-border-strong bg-surface text-[11px] font-medium text-foreground hover:bg-hover"
            >
              <RotateCcw className="h-3 w-3" />
              <span>{t('level3d.resetTerrain')}</span>
            </button>
          </>
        )}
      </div>
    );
  }

  const morph: ObjectMorphParams = object.morph ?? DEFAULT_OBJECT_MORPH;

  const updateMorphLive = (patch: Partial<ObjectMorphParams>) => {
    updateObjectLive(object.id, { morph: { ...morph, ...patch } });
  };

  const commitMorph = (nextPatch?: Partial<ObjectMorphParams>) => {
    const before = beforeMorphRef.current ?? morph;
    beforeMorphRef.current = null;
    const after = nextPatch ? { ...morph, ...nextPatch } : morph;
    commitObjectChange(object.id, { morph: before }, { morph: after });
  };

  const sliders: ReadonlyArray<{
    key: 'taper' | 'bend' | 'twist' | 'shearX' | 'shearZ' | 'bulge';
    label: string;
    min: number;
    max: number;
    unit: string;
  }> = [
    { key: 'taper', label: t('level3d.taper'), min: -100, max: 100, unit: '%' },
    { key: 'bend', label: t('level3d.bend'), min: -180, max: 180, unit: '°' },
    { key: 'twist', label: t('level3d.twist'), min: -180, max: 180, unit: '°' },
    { key: 'shearX', label: t('level3d.shearX'), min: -100, max: 100, unit: '%' },
    { key: 'shearZ', label: t('level3d.shearZ'), min: -100, max: 100, unit: '%' },
    { key: 'bulge', label: t('level3d.bulge'), min: -100, max: 100, unit: '%' },
  ];

  return (
    <div className="space-y-2 border-t border-border pt-2">
      <div className="flex items-center justify-between gap-2">
        <span className="wb-section-title">
          {t('level3d.morphObject')}
        </span>
        <button
          type="button"
          onClick={resetSelectedMorph}
          className="flex h-5 items-center gap-1 rounded border border-border px-1.5 text-[10px] text-muted hover:text-foreground"
        >
          <RotateCcw className="h-2.5 w-2.5" />
          <span>{t('level3d.resetMorph')}</span>
        </button>
      </div>

      <div className="flex items-center justify-between text-[10px]">
        <span className="text-muted">{t('level3d.bendAxis')}</span>
        <div className="flex gap-1">
          {(['x', 'z'] as const).map((axis) => (
            <button
              key={axis}
              type="button"
              onClick={() => {
                beforeMorphRef.current = { ...morph };
                commitMorph({ bendAxis: axis });
              }}
              className={`h-5 w-7 rounded border font-mono text-[10px] uppercase ${
                morph.bendAxis === axis
                  ? 'border-accent bg-accent-soft text-foreground'
                  : 'border-border bg-surface text-muted hover:bg-hover'
              }`}
            >
              {axis}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1">
        {sliders.map((s) => (
          <label key={s.key} className="block space-y-0.5">
            <div className="flex justify-between text-[10px]">
              <span className="text-muted">{s.label}</span>
              <span className="font-mono text-foreground">
                {morph[s.key]}
                {s.unit}
              </span>
            </div>
            <input
              type="range"
              min={s.min}
              max={s.max}
              step={5}
              value={morph[s.key]}
              onPointerDown={() => {
                beforeMorphRef.current = { ...morph };
              }}
              onChange={(e) => updateMorphLive({ [s.key]: Number(e.target.value) })}
              onPointerUp={() => commitMorph()}
              onKeyUp={() => commitMorph()}
              className="h-1.5 w-full accent-accent"
            />
          </label>
        ))}
      </div>
    </div>
  );
}

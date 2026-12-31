import { useRef } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { SelectField } from '../../../shared/components/SelectField';
import { useTranslation } from '../../../shared/i18n';
import { getSplineModeDefaults } from '../store/level3dSplineHelpers';
import { useLevel3dStore } from '../store/useLevel3dStore';
import type { SceneSpline3d, SplineMode, Vec3 } from '../types';

const AXES: ReadonlyArray<keyof Vec3> = ['x', 'y', 'z'];

export function Level3dSplineInspector({ spline }: { spline: SceneSpline3d }) {
  const { t } = useTranslation();
  const textures = useLevel3dStore((s) => s.textures);
  const selectedPointIndex = useLevel3dStore((s) => s.selectedSplinePointIndex);
  const selectSplinePoint = useLevel3dStore((s) => s.selectSplinePoint);
  const updateSplineLive = useLevel3dStore((s) => s.updateSplineLive);
  const commitSplineChange = useLevel3dStore((s) => s.commitSplineChange);
  const ptBeforeRef = useRef<Vec3[] | null>(null);

  const modes: ReadonlyArray<{ id: SplineMode; label: string }> = [
    { id: 'road', label: t('spline.modeRoad') },
    { id: 'wall', label: t('spline.modeWall') },
    { id: 'fence', label: t('spline.modeFence') },
  ];

  const commitField = <K extends keyof SceneSpline3d>(key: K, value: SceneSpline3d[K]) => {
    commitSplineChange(spline.id, { [key]: spline[key] }, { [key]: value });
  };

  const handleModeChange = (mode: SplineMode) => {
    if (spline.mode === mode) return;
    const d = getSplineModeDefaults(mode);
    commitSplineChange(
      spline.id,
      { mode: spline.mode, width: spline.width, height: spline.height, color: spline.color },
      { mode, width: d.width, height: d.height, color: d.color },
    );
  };

  const handleAddPoint = () => {
    const last = spline.points[spline.points.length - 1] ?? { x: 0, y: 0, z: 0 };
    const prev = spline.points[spline.points.length - 2];
    const dirX = prev ? last.x - prev.x : 2;
    const dirZ = prev ? last.z - prev.z : 0;
    const len = Math.hypot(dirX, dirZ) || 1;
    const nextPt: Vec3 = {
      x: Math.round((last.x + (dirX / len) * 2.5) * 1000) / 1000,
      y: last.y,
      z: Math.round((last.z + (dirZ / len) * 2.5) * 1000) / 1000,
    };
    const before = spline.points.map((p) => ({ ...p }));
    const after = [...before, nextPt];
    commitSplineChange(spline.id, { points: before }, { points: after });
    selectSplinePoint(spline.id, after.length - 1);
  };

  const handleDeletePoint = (idx: number) => {
    if (spline.points.length <= 2) return;
    const before = spline.points.map((p) => ({ ...p }));
    const after = before.filter((_, i) => i !== idx);
    commitSplineChange(spline.id, { points: before }, { points: after });
    selectSplinePoint(spline.id, Math.max(0, Math.min(idx, after.length - 1)));
  };

  const activePtIdx =
    selectedPointIndex !== null && selectedPointIndex >= 0 && selectedPointIndex < spline.points.length
      ? selectedPointIndex
      : null;
  const activePt = activePtIdx !== null ? spline.points[activePtIdx]! : null;

  const axisColors: Record<keyof Vec3, string> = { x: 'text-axis-x', y: 'text-axis-y', z: 'text-axis-z' };
  const axisBorders: Record<keyof Vec3, string> = { x: 'border-l-axis-x', y: 'border-l-axis-y', z: 'border-l-axis-z' };

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="wb-section-title">{t('level3d.inspector')}</h3>
        <span className="truncate rounded-[3px] border border-accent/40 bg-accent-soft px-1.5 py-0.5 text-[10px] font-medium text-foreground">
          {spline.name}
        </span>
      </div>

      <div className="space-y-1">
        <span className="block text-[10px] font-medium text-muted">{t('spline.mode')}</span>
        <div className="grid grid-cols-3 gap-1">
          {modes.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => handleModeChange(m.id)}
              className={`h-7 rounded-[4px] border text-[10px] font-medium ${
                spline.mode === m.id
                  ? 'border-accent bg-accent-soft text-foreground'
                  : 'border-border bg-surface text-muted hover:bg-hover hover:text-foreground'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <label className="space-y-1">
          <span className="block text-[10px] text-muted">{t('spline.width')}</span>
          <input
            type="number" min={0.08} max={24} step={0.1} value={spline.width}
            onChange={(e) => updateSplineLive(spline.id, { width: Number(e.target.value) })}
            onBlur={(e) => commitField('width', Number(e.target.value))}
            className="h-7 w-full rounded-[4px] border border-border-strong bg-input px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent"
          />
        </label>
        <label className="space-y-1">
          <span className="block text-[10px] text-muted">{t('spline.height')}</span>
          <input
            type="number" min={0.08} max={20} step={0.1} value={spline.height}
            disabled={spline.mode === 'road'}
            onChange={(e) => updateSplineLive(spline.id, { height: Number(e.target.value) })}
            onBlur={(e) => commitField('height', Number(e.target.value))}
            className="h-7 w-full rounded-[4px] border border-border-strong bg-input px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent disabled:opacity-45"
          />
        </label>
      </div>

      <div className="space-y-1">
        <label className="flex cursor-pointer items-center justify-between rounded-[4px] border border-border bg-surface px-2 py-1 text-[11px] text-foreground">
          <span>{t('spline.closed')}</span>
          <input type="checkbox" checked={spline.closed} onChange={(e) => commitField('closed', e.target.checked)} />
        </label>
        <label className="flex cursor-pointer items-center justify-between rounded-[4px] border border-border bg-surface px-2 py-1 text-[11px] text-foreground">
          <span>{t('spline.smooth')}</span>
          <input type="checkbox" checked={spline.smooth} onChange={(e) => commitField('smooth', e.target.checked)} />
        </label>
        <label className="flex cursor-pointer items-center justify-between rounded-[4px] border border-border bg-surface px-2 py-1 text-[11px] text-foreground">
          <span>{t('spline.conformToTerrain')}</span>
          <input type="checkbox" checked={spline.conformToTerrain} onChange={(e) => commitField('conformToTerrain', e.target.checked)} />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <label className="space-y-1">
          <span className="block text-[10px] text-muted">{t('spline.segments')}</span>
          <input
            type="number" min={1} max={24} step={1} value={spline.segmentsPerSpan}
            onChange={(e) => updateSplineLive(spline.id, { segmentsPerSpan: Number(e.target.value) })}
            onBlur={(e) => commitField('segmentsPerSpan', Number(e.target.value))}
            className="h-7 w-full rounded-[4px] border border-border-strong bg-input px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent"
          />
        </label>
        <div className="space-y-1">
          <span className="block text-[10px] text-muted">{t('level3d.lightColor')}</span>
          <div className="flex h-7 items-center gap-1 rounded-[4px] border border-border-strong bg-input px-1">
            <input
              type="color" value={spline.color}
              onChange={(e) => updateSplineLive(spline.id, { color: e.target.value })}
              aria-label={t('level3d.lightColor')}
              className="h-5 w-7 cursor-pointer border-0 bg-transparent p-0"
            />
            <span className="truncate font-mono text-[10px] uppercase text-foreground">{spline.color}</span>
          </div>
        </div>
      </div>

      <div className="space-y-1">
        <span className="block text-[10px] text-muted">{t('level3d.textures')}</span>
        <SelectField
          size="sm"
          ariaLabel={t('level3d.textures')}
          value={spline.textureId ?? ''}
          onChange={(val) => commitField('textureId', val || null)}
          options={[
            { value: '', label: t('level3d.noTexture') },
            ...textures.map((tex) => ({ value: tex.id, label: tex.name })),
          ]}
        />
      </div>

      <div className="space-y-1.5 border-t border-border pt-2">
        <div className="flex items-center justify-between gap-1">
          <span className="text-[11px] font-medium text-muted">
            {t('spline.controlPoints')} ({spline.points.length})
          </span>
          <button
            type="button"
            onClick={handleAddPoint}
            className="flex h-6 items-center gap-1 rounded-[4px] border border-border-strong bg-surface px-1.5 text-[10px] font-medium text-foreground hover:border-accent hover:bg-accent-soft"
          >
            <Plus className="h-3 w-3 text-accent" />
            <span>{t('common.add')}</span>
          </button>
        </div>

        <div className="wb-scroll flex max-h-24 flex-wrap gap-1 overflow-y-auto">
          {spline.points.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => selectSplinePoint(spline.id, idx === activePtIdx ? null : idx)}
              className={`h-6 rounded-[3px] border px-2 font-mono text-[10px] ${
                idx === activePtIdx
                  ? 'border-accent bg-accent-soft text-foreground'
                  : 'border-border bg-surface text-muted hover:bg-hover hover:text-foreground'
              }`}
            >
              P{idx + 1}
            </button>
          ))}
        </div>

        {activePt && activePtIdx !== null && (
          <div className="space-y-1 rounded-[4px] border border-border bg-surface p-1.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] text-foreground">P{activePtIdx + 1}</span>
              <button
                type="button"
                disabled={spline.points.length <= 2}
                onClick={() => handleDeletePoint(activePtIdx)}
                title={t('common.delete')}
                aria-label={t('common.delete')}
                className="flex h-5 w-5 items-center justify-center rounded text-muted hover:bg-danger-soft hover:text-danger disabled:opacity-40"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {AXES.map((axis) => (
                <label key={axis} className={`flex h-6.5 items-center overflow-hidden rounded-[3px] border border-border-strong border-l-2 bg-input focus-within:border-accent ${axisBorders[axis]}`}>
                  <span className={`w-3.5 shrink-0 text-center font-mono text-[9px] font-bold uppercase ${axisColors[axis]}`}>{axis}</span>
                  <input
                    type="number" step={0.25} value={activePt[axis]}
                    onFocus={() => { ptBeforeRef.current = spline.points.map((p) => ({ ...p })); }}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (!Number.isFinite(val)) return;
                      updateSplineLive(spline.id, { points: spline.points.map((p, i) => (i === activePtIdx ? { ...p, [axis]: val } : p)) });
                    }}
                    onBlur={() => {
                      if (ptBeforeRef.current) commitSplineChange(spline.id, { points: ptBeforeRef.current }, { points: spline.points });
                      ptBeforeRef.current = null;
                    }}
                    className="h-full min-w-0 flex-1 bg-transparent pr-1 font-mono text-[10px] text-foreground outline-none"
                  />
                </label>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

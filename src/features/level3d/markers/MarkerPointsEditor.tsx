import { useRef } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useTranslation } from '../../../shared/i18n';
import { useLevel3dStore } from '../store/useLevel3dStore';
import type { Vec3 } from '../types';
import type { CoverMarker3d, PatrolMarker3d } from './markerTypes';

const AXES: ReadonlyArray<keyof Vec3> = ['x', 'y', 'z'];

export function MarkerVec3Row({
  label, value, step, min, onLive, onCommit,
}: {
  label: string; value: Vec3; step: number; min?: number;
  onLive: (next: Vec3) => void;
  onCommit: (before: Vec3, after: Vec3) => void;
}) {
  const beforeRef = useRef<Vec3 | null>(null);
  const axisColors: Record<keyof Vec3, string> = { x: 'text-axis-x', y: 'text-axis-y', z: 'text-axis-z' };
  const axisBorders: Record<keyof Vec3, string> = { x: 'border-l-axis-x', y: 'border-l-axis-y', z: 'border-l-axis-z' };
  return (
    <div className="space-y-1">
      <span className="block text-[10px] font-medium text-muted">{label}</span>
      <div className="grid grid-cols-3 gap-1">
        {AXES.map((axis) => (
          <label key={axis} className={`flex h-6.5 items-center overflow-hidden rounded-[3px] border border-border-strong border-l-2 bg-input focus-within:border-accent ${axisBorders[axis]}`}>
            <span className={`w-3.5 shrink-0 text-center font-mono text-[9px] font-bold uppercase ${axisColors[axis]}`}>{axis}</span>
            <input
              type="number" step={step} min={min} value={value[axis]}
              onKeyDown={(e) => e.stopPropagation()}
              onFocus={() => { beforeRef.current = { ...value }; }}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (!Number.isFinite(n)) return;
                onLive({ ...value, [axis]: min !== undefined ? Math.max(min, n) : n });
              }}
              onBlur={() => {
                if (beforeRef.current) onCommit(beforeRef.current, value);
                beforeRef.current = null;
              }}
              className="h-full min-w-0 flex-1 bg-transparent pr-1 font-mono text-[10px] text-foreground outline-none"
            />
          </label>
        ))}
      </div>
    </div>
  );
}

export function MarkerPointsEditor({ marker }: { marker: CoverMarker3d | PatrolMarker3d }) {
  const { t } = useTranslation();
  const selectedPointIndex = useLevel3dStore((s) => s.selectedMarkerPointIndex);
  const selectMarkerPoint = useLevel3dStore((s) => s.selectMarkerPoint);
  const updateMarkerLive = useLevel3dStore((s) => s.updateMarkerLive);
  const commitMarkerChange = useLevel3dStore((s) => s.commitMarkerChange);
  const ptBeforeRef = useRef<Vec3[] | null>(null);

  const handleAddPoint = () => {
    const last = marker.points[marker.points.length - 1] ?? { x: 0, y: 0, z: 0 };
    const prev = marker.points[marker.points.length - 2];
    const dirX = prev ? last.x - prev.x : 2;
    const dirZ = prev ? last.z - prev.z : 0;
    const len = Math.hypot(dirX, dirZ) || 1;
    const nextPt: Vec3 = {
      x: Math.round((last.x + (dirX / len) * 2.5) * 1000) / 1000,
      y: last.y,
      z: Math.round((last.z + (dirZ / len) * 2.5) * 1000) / 1000,
    };
    const before = marker.points.map((p) => ({ ...p }));
    const after = [...before, nextPt];
    commitMarkerChange(marker.id, { points: before }, { points: after });
    selectMarkerPoint(marker.id, after.length - 1);
  };

  const handleDeletePoint = (idx: number) => {
    if (marker.points.length <= 2) return;
    const before = marker.points.map((p) => ({ ...p }));
    const after = before.filter((_, i) => i !== idx);
    commitMarkerChange(marker.id, { points: before }, { points: after });
    selectMarkerPoint(marker.id, Math.max(0, Math.min(idx, after.length - 1)));
  };

  const activePtIdx =
    selectedPointIndex !== null && selectedPointIndex >= 0 && selectedPointIndex < marker.points.length
      ? selectedPointIndex
      : null;
  const activePt = activePtIdx !== null ? marker.points[activePtIdx]! : null;

  const axisColors: Record<keyof Vec3, string> = { x: 'text-axis-x', y: 'text-axis-y', z: 'text-axis-z' };
  const axisBorders: Record<keyof Vec3, string> = { x: 'border-l-axis-x', y: 'border-l-axis-y', z: 'border-l-axis-z' };

  return (
    <div className="space-y-1.5 border-t border-border pt-2">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[11px] font-medium text-muted">
          {t('spline.controlPoints')} ({marker.points.length})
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
        {marker.points.map((_, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => selectMarkerPoint(marker.id, idx === activePtIdx ? null : idx)}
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
              disabled={marker.points.length <= 2}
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
                  type="number"
                  step={0.25}
                  value={activePt[axis]}
                  onKeyDown={(e) => e.stopPropagation()}
                  onFocus={() => { ptBeforeRef.current = marker.points.map((p) => ({ ...p })); }}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (!Number.isFinite(val)) return;
                    updateMarkerLive(marker.id, { points: marker.points.map((p, i) => (i === activePtIdx ? { ...p, [axis]: val } : p)) });
                  }}
                  onBlur={() => {
                    if (ptBeforeRef.current) commitMarkerChange(marker.id, { points: ptBeforeRef.current }, { points: marker.points });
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
  );
}

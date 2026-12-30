import { useEffect, useRef, useState } from 'react';
import { clampScale3d, MIN_UV_TILE_SCALE } from '../primitives/primitiveGeometry';
import type { SceneObject3d, Vec3 } from '../types';

const AXES: ReadonlyArray<keyof Vec3> = ['x', 'y', 'z'];

interface Vec3InspectorGroupProps {
  object: SceneObject3d;
  field: 'position' | 'scale' | 'rotation';
  label: string;
  unit: string;
  step: number;
  clampMin?: number;
  onLiveChange: (id: string, patch: Partial<SceneObject3d>) => void;
  onCommit: (id: string, before: Partial<SceneObject3d>, after: Partial<SceneObject3d>) => void;
}

export function Vec3InspectorGroup({
  object,
  field,
  label,
  unit,
  step,
  clampMin,
  onLiveChange,
  onCommit,
}: Vec3InspectorGroupProps) {
  const axisColors: Record<keyof Vec3, string> = {
    x: 'text-axis-x',
    y: 'text-axis-y',
    z: 'text-axis-z',
  };
  const axisBorders: Record<keyof Vec3, string> = {
    x: 'border-l-axis-x',
    y: 'border-l-axis-y',
    z: 'border-l-axis-z',
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-muted">{label}</span>
        <span className="font-mono text-[10px] text-subtle">{unit}</span>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {AXES.map((axis) => (
          <NumericAxisInput
            key={`${object.id}-${field}-${axis}`}
            objectId={object.id}
            field={field}
            axis={axis}
            axisColor={axisColors[axis]}
            axisBorder={axisBorders[axis]}
            ariaLabel={`${label} ${axis.toUpperCase()}`}
            value={object[field][axis]}
            vecValue={object[field]}
            step={step}
            clampMin={clampMin}
            onLiveChange={onLiveChange}
            onCommit={onCommit}
          />
        ))}
      </div>
    </div>
  );
}

interface NumericAxisInputProps {
  objectId: string;
  field: 'position' | 'scale' | 'rotation';
  axis: keyof Vec3;
  axisColor: string;
  axisBorder: string;
  ariaLabel: string;
  value: number;
  vecValue: Vec3;
  step: number;
  clampMin?: number;
  onLiveChange: (id: string, patch: Partial<SceneObject3d>) => void;
  onCommit: (id: string, before: Partial<SceneObject3d>, after: Partial<SceneObject3d>) => void;
}

function NumericAxisInput({
  objectId,
  field,
  axis,
  axisColor,
  axisBorder,
  ariaLabel,
  value,
  vecValue,
  step,
  clampMin,
  onLiveChange,
  onCommit,
}: NumericAxisInputProps) {
  const [draft, setDraft] = useState(String(value));
  const [focused, setFocused] = useState(false);
  const beforeRef = useRef<Vec3 | null>(null);
  const timerRef = useRef<number | null>(null);
  const latestVecRef = useRef<Vec3>(vecValue);
  latestVecRef.current = vecValue;

  useEffect(() => {
    if (!focused) {
      setDraft(String(value));
    }
  }, [value, focused]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const flushCommit = (nextVec?: Vec3) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const before = beforeRef.current;
    const after = nextVec ?? latestVecRef.current;
    if (!before) return;
    beforeRef.current = { ...after };
    onCommit(objectId, { [field]: before }, { [field]: after });
  };

  const applyValue = (raw: string, immediateCommit: boolean) => {
    setDraft(raw);
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || raw.trim() === '' || raw === '-') return;
    const finalVal = clampMin !== undefined ? clampScale3d(parsed) : Math.round(parsed * 1000) / 1000;
    const nextVec: Vec3 = { ...latestVecRef.current, [axis]: finalVal };
    latestVecRef.current = nextVec;
    onLiveChange(objectId, { [field]: nextVec });

    if (immediateCommit) {
      flushCommit(nextVec);
      return;
    }
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => flushCommit(), 500);
  };

  return (
    <label className={`flex h-7 items-center overflow-hidden rounded-[4px] border border-border-strong border-l-2 bg-input focus-within:border-accent ${axisBorder}`}>
      <span className={`w-4 shrink-0 text-center font-mono text-[10px] font-bold uppercase ${axisColor}`}>
        {axis}
      </span>
      <input
        type="number"
        step={step}
        min={clampMin}
        value={draft}
        onFocus={() => {
          setFocused(true);
          beforeRef.current = { ...vecValue };
        }}
        onChange={(event) => applyValue(event.target.value, false)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            applyValue(draft, true);
            event.currentTarget.blur();
          }
        }}
        onBlur={() => {
          setFocused(false);
          const parsed = Number(draft);
          if (Number.isFinite(parsed) && draft.trim() !== '') {
            const finalVal =
              clampMin !== undefined ? clampScale3d(parsed) : Math.round(parsed * 1000) / 1000;
            const nextVec: Vec3 = { ...latestVecRef.current, [axis]: finalVal };
            flushCommit(nextVec);
            setDraft(String(finalVal));
          } else {
            flushCommit();
            setDraft(String(value));
          }
          beforeRef.current = null;
        }}
        aria-label={ariaLabel}
        className="h-full min-w-0 flex-1 bg-transparent pr-1 font-mono text-[11px] text-foreground outline-none"
      />
    </label>
  );
}

interface UvTileInputProps {
  object: SceneObject3d;
  label: string;
  onLiveChange: (value: number) => void;
  onCommit: (value: number) => void;
}

export function UvTileInput({ object, label, onLiveChange, onCommit }: UvTileInputProps) {
  const [draft, setDraft] = useState(String(object.uvTileScale));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setDraft(String(object.uvTileScale));
  }, [object.uvTileScale, focused]);

  const commit = () => {
    const parsed = Number(draft);
    const clamped = Number.isFinite(parsed)
      ? Math.max(MIN_UV_TILE_SCALE, Math.round(parsed * 1000) / 1000)
      : object.uvTileScale;
    setDraft(String(clamped));
    onCommit(clamped);
  };

  return (
    <label className="space-y-1">
      <span className="block text-[10px] text-muted">{label}</span>
      <input
        type="number"
        min={MIN_UV_TILE_SCALE}
        step={0.25}
        value={draft}
        onFocus={() => setFocused(true)}
        onChange={(event) => {
          setDraft(event.target.value);
          const parsed = Number(event.target.value);
          if (Number.isFinite(parsed) && parsed >= MIN_UV_TILE_SCALE) {
            onLiveChange(parsed);
          }
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            commit();
            event.currentTarget.blur();
          }
        }}
        onBlur={() => {
          setFocused(false);
          commit();
        }}
        aria-label={label}
        className="h-7 w-full rounded-[4px] border border-border-strong bg-input px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent"
      />
    </label>
  );
}

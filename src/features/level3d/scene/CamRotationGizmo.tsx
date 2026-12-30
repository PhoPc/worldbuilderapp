import { memo, useImperativeHandle, useRef, forwardRef } from 'react';
import * as THREE from 'three';
import { useTranslation } from '../../../shared/i18n';
import type { CameraViewPreset } from '../types';

export interface CamRotationGizmoHandle {
  updateQuaternion: (quat: THREE.Quaternion) => void;
}

interface CamRotationGizmoProps {
  onSelectPreset: (preset: CameraViewPreset) => void;
}

interface AxisDef {
  id: CameraViewPreset;
  label: string;
  vec: THREE.Vector3;
  colorClass: string;
  strokeClass: string;
  positive: boolean;
}

const AXES: ReadonlyArray<AxisDef> = [
  { id: 'right', label: 'X', vec: new THREE.Vector3(1, 0, 0), colorClass: 'fill-axis-x', strokeClass: 'stroke-axis-x', positive: true },
  { id: 'left', label: '-X', vec: new THREE.Vector3(-1, 0, 0), colorClass: 'fill-axis-x/55', strokeClass: 'stroke-axis-x/50', positive: false },
  { id: 'top', label: 'Y', vec: new THREE.Vector3(0, 1, 0), colorClass: 'fill-axis-y', strokeClass: 'stroke-axis-y', positive: true },
  { id: 'bottom', label: '-Y', vec: new THREE.Vector3(0, -1, 0), colorClass: 'fill-axis-y/55', strokeClass: 'stroke-axis-y/50', positive: false },
  { id: 'front', label: 'Z', vec: new THREE.Vector3(0, 0, 1), colorClass: 'fill-axis-z', strokeClass: 'stroke-axis-z', positive: true },
  { id: 'back', label: '-Z', vec: new THREE.Vector3(0, 0, -1), colorClass: 'fill-axis-z/55', strokeClass: 'stroke-axis-z/50', positive: false },
];

const CENTER = 42;
const RADIUS = 28;

export const CamRotationGizmo = memo(
  forwardRef<CamRotationGizmoHandle, CamRotationGizmoProps>(function CamRotationGizmo(
    { onSelectPreset },
    ref,
  ) {
    const { t } = useTranslation();
    const lineRefs = useRef<Map<CameraViewPreset, SVGLineElement>>(new Map());
    const circleRefs = useRef<Map<CameraViewPreset, SVGCircleElement>>(new Map());
    const textRefs = useRef<Map<CameraViewPreset, SVGTextElement>>(new Map());
    const groupRefs = useRef<Map<CameraViewPreset, SVGGElement>>(new Map());
    const svgRef = useRef<SVGSVGElement | null>(null);
    const invQuatRef = useRef(new THREE.Quaternion());
    const projectedRef = useRef(new THREE.Vector3());

    useImperativeHandle(
      ref,
      () => ({
        updateQuaternion: (quat: THREE.Quaternion) => {
          const inv = invQuatRef.current.copy(quat).invert();
          const proj = projectedRef.current;

          const depths: Array<{ axis: AxisDef; z: number }> = [];
          for (const axis of AXES) {
            proj.copy(axis.vec).applyQuaternion(inv);
            const sx = CENTER + proj.x * RADIUS;
            const sy = CENTER - proj.y * RADIUS;
            depths.push({ axis, z: proj.z });

            const line = lineRefs.current.get(axis.id);
            if (line) {
              line.setAttribute('x2', sx.toFixed(1));
              line.setAttribute('y2', sy.toFixed(1));
            }
            const circle = circleRefs.current.get(axis.id);
            if (circle) {
              circle.setAttribute('cx', sx.toFixed(1));
              circle.setAttribute('cy', sy.toFixed(1));
              circle.setAttribute('r', axis.positive ? '8.5' : '6');
            }
            const text = textRefs.current.get(axis.id);
            if (text) {
              text.setAttribute('x', sx.toFixed(1));
              text.setAttribute('y', (sy + 3).toFixed(1));
            }
          }

          // Painter's sort so front handles always sit on top
          const svg = svgRef.current;
          if (svg) {
            depths.sort((a, b) => a.z - b.z);
            for (const entry of depths) {
              const g = groupRefs.current.get(entry.axis.id);
              if (g) svg.appendChild(g);
            }
          }
        },
      }),
      [],
    );

    const presets: ReadonlyArray<{ id: CameraViewPreset; label: string }> = [
      { id: 'top', label: t('level3d.viewTop') },
      { id: 'front', label: t('level3d.viewFront') },
      { id: 'back', label: t('level3d.viewBack') },
      { id: 'left', label: t('level3d.viewLeft') },
      { id: 'right', label: t('level3d.viewRight') },
      { id: 'iso', label: t('level3d.viewIso') },
    ];

    return (
      <div className="absolute top-3 right-3 flex flex-col items-center gap-1.5 rounded-xl border border-border-strong bg-panel/90 p-2 shadow-md backdrop-blur-sm">
        <svg
          ref={svgRef}
          viewBox="0 0 84 84"
          className="h-[84px] w-[84px]"
          aria-label={t('level3d.camRotation')}
        >
          <circle cx={CENTER} cy={CENTER} r="36" className="fill-surface/55 stroke-border" strokeWidth="1" />
          {AXES.map((axis) => (
            <g
              key={axis.id}
              ref={(el) => {
                if (el) groupRefs.current.set(axis.id, el);
                else groupRefs.current.delete(axis.id);
              }}
              onClick={() => onSelectPreset(axis.id)}
              className="cursor-pointer"
            >
              {axis.positive && (
                <line
                  ref={(el) => {
                    if (el) lineRefs.current.set(axis.id, el);
                    else lineRefs.current.delete(axis.id);
                  }}
                  x1={CENTER}
                  y1={CENTER}
                  x2={CENTER}
                  y2={CENTER}
                  className={axis.strokeClass}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              )}
              <circle
                ref={(el) => {
                  if (el) circleRefs.current.set(axis.id, el);
                  else circleRefs.current.delete(axis.id);
                }}
                cx={CENTER}
                cy={CENTER}
                r={axis.positive ? '8.5' : '6'}
                className={axis.colorClass}
              />
              {axis.positive && (
                <text
                  ref={(el) => {
                    if (el) textRefs.current.set(axis.id, el);
                    else textRefs.current.delete(axis.id);
                  }}
                  x={CENTER}
                  y={CENTER + 3}
                  textAnchor="middle"
                  className="pointer-events-none fill-surface text-[9px] font-bold"
                >
                  {axis.label}
                </text>
              )}
            </g>
          ))}
        </svg>

        <span className="text-[10px] font-semibold text-muted">{t('level3d.camRotation')}</span>

        <div className="grid w-full grid-cols-3 gap-1">
          {presets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelectPreset(preset.id)}
              className="rounded border border-border bg-surface px-1 py-0.5 text-[9px] font-medium text-muted hover:border-accent hover:bg-accent-soft hover:text-foreground"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>
    );
  }),
);

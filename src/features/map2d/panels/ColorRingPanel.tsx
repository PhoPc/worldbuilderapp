import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from '../../../shared/i18n';
import {
  clampNumber,
  hexToHsv,
  hsvToHex,
  hsvToRgb,
  normalizeHex,
  type HsvColor,
} from '../canvas/colorMath';
import { useMap2dStore } from '../store/useMap2dStore';

const RING_SIZE = 184;
const CENTER = RING_SIZE / 2;
const OUTER_RADIUS = 88;
const INNER_RADIUS = 68;
const SQUARE_HALF = Math.floor((INNER_RADIUS - 7) / Math.SQRT2);
const SQUARE_SIZE = SQUARE_HALF * 2;
const SQUARE_LEFT = CENTER - SQUARE_HALF;
const SQUARE_TOP = CENTER - SQUARE_HALF;

type DragTarget = 'ring' | 'square' | null;

export const ColorRingPanel = memo(function ColorRingPanel() {
  const { t } = useTranslation();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragTargetRef = useRef<DragTarget>(null);
  const nodeColorBeforeRef = useRef<{ nodeId: string; fill: string } | null>(null);

  const selectedColorHex = useMap2dStore((state) => state.selectedColorHex);
  const selectedTextNodeId = useMap2dStore((state) => {
    if (state.selectedNodeIds.length !== 1) return null;
    const only = state.objectNodes.find((item) => item.id === state.selectedNodeIds[0]);
    return only?.type === 'text' ? only.id : null;
  });
  const setSelectedColorHex = useMap2dStore((state) => state.setSelectedColorHex);
  const updateTextNode = useMap2dStore((state) => state.updateTextNode);
  const commitNodesTransform = useMap2dStore((state) => state.commitNodesTransform);

  const [hsv, setHsv] = useState<HsvColor>(() => hexToHsv(selectedColorHex));
  const [hexInput, setHexInput] = useState(selectedColorHex);
  const lastEmittedHexRef = useRef(selectedColorHex);

  useEffect(() => {
    const normalized = normalizeHex(selectedColorHex);
    if (normalized && normalized !== lastEmittedHexRef.current) {
      setHsv(hexToHsv(normalized));
      setHexInput(normalized);
      lastEmittedHexRef.current = normalized;
    } else if (!normalized) {
      setHexInput(selectedColorHex);
    }
  }, [selectedColorHex]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = RING_SIZE * dpr;
    canvas.height = RING_SIZE * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, RING_SIZE, RING_SIZE);

    // Draw hue donut ring
    const ringRadius = (OUTER_RADIUS + INNER_RADIUS) / 2;
    const ringWidth = OUTER_RADIUS - INNER_RADIUS;
    for (let deg = 0; deg < 360; deg += 1) {
      const startAngle = ((deg - 0.8) * Math.PI) / 180;
      const endAngle = ((deg + 1.2) * Math.PI) / 180;
      ctx.beginPath();
      ctx.arc(CENTER, CENTER, ringRadius, startAngle, endAngle);
      ctx.strokeStyle = `hsl(${deg}, 100%, 50%)`;
      ctx.lineWidth = ringWidth;
      ctx.stroke();
    }

    // Draw SV square
    const pureRgb = hsvToRgb({ h: hsv.h, s: 1, v: 1 });
    ctx.fillStyle = `rgb(${pureRgb.r}, ${pureRgb.g}, ${pureRgb.b})`;
    ctx.fillRect(SQUARE_LEFT, SQUARE_TOP, SQUARE_SIZE, SQUARE_SIZE);

    const satGrad = ctx.createLinearGradient(SQUARE_LEFT, 0, SQUARE_LEFT + SQUARE_SIZE, 0);
    satGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    satGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = satGrad;
    ctx.fillRect(SQUARE_LEFT, SQUARE_TOP, SQUARE_SIZE, SQUARE_SIZE);

    const valGrad = ctx.createLinearGradient(0, SQUARE_TOP, 0, SQUARE_TOP + SQUARE_SIZE);
    valGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    valGrad.addColorStop(1, 'rgba(0, 0, 0, 1)');
    ctx.fillStyle = valGrad;
    ctx.fillRect(SQUARE_LEFT, SQUARE_TOP, SQUARE_SIZE, SQUARE_SIZE);

    ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.lineWidth = 1;
    ctx.strokeRect(SQUARE_LEFT + 0.5, SQUARE_TOP + 0.5, SQUARE_SIZE - 1, SQUARE_SIZE - 1);

    // Hue marker
    const hueRad = (hsv.h * Math.PI) / 180;
    const hx = CENTER + Math.cos(hueRad) * ringRadius;
    const hy = CENTER + Math.sin(hueRad) * ringRadius;
    ctx.beginPath();
    ctx.arc(hx, hy, 6.5, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(hx, hy, 7.5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // SV marker
    const sx = SQUARE_LEFT + hsv.s * SQUARE_SIZE;
    const sy = SQUARE_TOP + (1 - hsv.v) * SQUARE_SIZE;
    ctx.beginPath();
    ctx.arc(sx, sy, 6, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(sx, sy, 7, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }, [hsv]);

  const emitHsv = useCallback(
    (nextHsv: HsvColor) => {
      const hex = hsvToHex(nextHsv);
      setHsv(nextHsv);
      setHexInput(hex);
      lastEmittedHexRef.current = hex;
      setSelectedColorHex(hex);
      if (selectedTextNodeId) {
        updateTextNode(selectedTextNodeId, { fill: hex }, false);
      }
    },
    [selectedTextNodeId, setSelectedColorHex, updateTextNode],
  );

  const getLocalCoords = (clientX: number, clientY: number): { x: number; y: number } => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: CENTER, y: CENTER };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / Math.max(1, rect.width)) * RING_SIZE,
      y: ((clientY - rect.top) / Math.max(1, rect.height)) * RING_SIZE,
    };
  };

  const applyPointer = (clientX: number, clientY: number, target: DragTarget) => {
    const { x, y } = getLocalCoords(clientX, clientY);
    if (target === 'ring') {
      const angle = (Math.atan2(y - CENTER, x - CENTER) * 180) / Math.PI;
      const h = (angle + 360) % 360;
      emitHsv({ ...hsv, h });
      return;
    }
    if (target === 'square') {
      const s = clampNumber((x - SQUARE_LEFT) / SQUARE_SIZE, 0, 1);
      const v = clampNumber(1 - (y - SQUARE_TOP) / SQUARE_SIZE, 0, 1);
      emitHsv({ ...hsv, s, v });
    }
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = getLocalCoords(event.clientX, event.clientY);
    const dist = Math.hypot(x - CENTER, y - CENTER);
    let target: DragTarget = null;
    if (dist >= INNER_RADIUS - 4 && dist <= OUTER_RADIUS + 4) {
      target = 'ring';
    } else if (
      x >= SQUARE_LEFT - 4 &&
      x <= SQUARE_LEFT + SQUARE_SIZE + 4 &&
      y >= SQUARE_TOP - 4 &&
      y <= SQUARE_TOP + SQUARE_SIZE + 4
    ) {
      target = 'square';
    }
    if (!target) return;

    dragTargetRef.current = target;
    if (selectedTextNodeId) {
      nodeColorBeforeRef.current = { nodeId: selectedTextNodeId, fill: selectedColorHex };
    } else {
      nodeColorBeforeRef.current = null;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    applyPointer(event.clientX, event.clientY, target);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragTargetRef.current) return;
    applyPointer(event.clientX, event.clientY, dragTargetRef.current);
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragTargetRef.current) return;
    dragTargetRef.current = null;
    event.currentTarget.releasePointerCapture(event.pointerId);
    const before = nodeColorBeforeRef.current;
    nodeColorBeforeRef.current = null;
    if (before && before.fill !== lastEmittedHexRef.current) {
      commitNodesTransform([
        {
          nodeId: before.nodeId,
          before: { fill: before.fill },
          after: { fill: lastEmittedHexRef.current },
        },
      ]);
    }
  };

  const handleHexChange = (raw: string) => {
    setHexInput(raw);
    const normalized = normalizeHex(raw);
    if (normalized) {
      setHsv(hexToHsv(normalized));
      lastEmittedHexRef.current = normalized;
      setSelectedColorHex(normalized);
      if (selectedTextNodeId) {
        updateTextNode(selectedTextNodeId, { fill: normalized }, true);
      }
    }
  };

  const handleHexBlur = () => {
    const normalized = normalizeHex(hexInput);
    if (normalized) {
      setHexInput(normalized);
    } else {
      setHexInput(lastEmittedHexRef.current);
    }
  };

  return (
    <section className="space-y-2">
      <h3 className="text-[11px] font-semibold tracking-wider text-muted uppercase">
        {t('map2d.colorRing')}
      </h3>
      <div className="flex flex-col items-center gap-2 rounded-lg border border-border bg-surface p-2.5">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          aria-label={t('map2d.colorRing')}
          style={{ width: RING_SIZE, height: RING_SIZE }}
          className="cursor-crosshair touch-none"
        />
        <label className="flex w-full items-center gap-2">
          <span
            className="h-6 w-6 shrink-0 rounded border border-border-strong shadow-inner"
            style={{ backgroundColor: lastEmittedHexRef.current }}
          />
          <span className="text-[10px] font-medium text-muted uppercase">
            {t('map2d.hexLabel')}
          </span>
          <input
            type="text"
            value={hexInput}
            onChange={(event) => handleHexChange(event.target.value)}
            onBlur={handleHexBlur}
            aria-label={t('map2d.hexLabel')}
            className="h-7 min-w-0 flex-1 rounded border border-border-strong bg-panel px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent"
          />
        </label>
      </div>
    </section>
  );
});

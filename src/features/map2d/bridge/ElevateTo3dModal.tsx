import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Box, Info } from 'lucide-react';
import {
  BRIDGE_MAX_WALL_BLOCKS,
  BRIDGE_TERRAIN_RESOLUTION,
  type Map2dTo3dPayload,
} from '../../../shared/bridge/mapTo3dBridgeTypes';
import { Modal } from '../../../shared/components/Modal';
import { useTranslation } from '../../../shared/i18n';
import { useMap2dStore } from '../store/useMap2dStore';
import { renderElevatePreview } from './elevatePreviewRenderer';
import { ElevateTo3dControls } from './ElevateTo3dControls';
import {
  buildMap2dTo3dPayload,
  computeWorldDepth,
  findSafeWallGridResolution,
  type Elevate2dSettings,
  type ElevateBuildResult,
} from './map2dTo3dSampler';

interface ElevateTo3dModalProps {
  onConfirmElevate: (payload: Map2dTo3dPayload) => void;
}

const DEFAULT_SETTINGS: Elevate2dSettings = {
  mode: 'heightmap',
  worldWidth: 40,
  heightmapLayerId: 'all',
  maxHeight: 8,
  smoothingPasses: 1,
  invertHeight: false,
  bakeColorsToTerrain: true,
  wallsLayerId: 'all',
  wallDetectionRule: 'alpha',
  wallThreshold: 35,
  wallGridResolution: 64,
  wallHeight: 3.0,
  wallColor: '#9aa5b4',
};

export function ElevateTo3dModal({ onConfirmElevate }: ElevateTo3dModalProps) {
  const { t } = useTranslation();
  const isOpen = useMap2dStore((state) => state.isElevate3dModalOpen);
  const closeModal = useMap2dStore((state) => state.closeElevate3dModal);
  const projectName = useMap2dStore((state) => state.projectName);
  const mapWidth = useMap2dStore((state) => state.width);
  const mapHeight = useMap2dStore((state) => state.height);
  const layers = useMap2dStore((state) => state.layers);
  const objectNodes = useMap2dStore((state) => state.objectNodes);

  const [settings, setSettings] = useState<Elevate2dSettings>(DEFAULT_SETTINGS);
  const [buildResult, setBuildResult] = useState<ElevateBuildResult | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  const worldDepth = useMemo(
    () => computeWorldDepth(settings.worldWidth, mapWidth, mapHeight),
    [settings.worldWidth, mapWidth, mapHeight],
  );

  useEffect(() => {
    if (!isOpen) return;
    setSettings((prev) => {
      const validHm = prev.heightmapLayerId === 'all' || layers.some((l) => l.id === prev.heightmapLayerId);
      const validWl = prev.wallsLayerId === 'all' || layers.some((l) => l.id === prev.wallsLayerId);
      return {
        ...prev,
        heightmapLayerId: validHm ? prev.heightmapLayerId : 'all',
        wallsLayerId: validWl ? prev.wallsLayerId : 'all',
      };
    });
  }, [isOpen, layers]);

  useEffect(() => {
    if (!isOpen) {
      setBuildResult(null);
      return;
    }
    const timer = window.setTimeout(() => {
      const next = buildMap2dTo3dPayload({
        sourceProjectName: projectName,
        canvasWidth: mapWidth,
        canvasHeight: mapHeight,
        layers,
        objectNodes,
        settings,
      });
      setBuildResult(next);
    }, 90);
    return () => window.clearTimeout(timer);
  }, [isOpen, projectName, mapWidth, mapHeight, layers, objectNodes, settings]);

  useEffect(() => {
    if (!isOpen || !buildResult || !previewCanvasRef.current) return;
    renderElevatePreview(previewCanvasRef.current, {
      mode: settings.mode,
      aspectWidth: mapWidth,
      aspectHeight: mapHeight,
      heightmap: buildResult.heightmapPreview,
      wallSourceCanvas: buildResult.wallSourceCanvas,
      previewRects: buildResult.previewRects,
      gridCols: buildResult.gridCols,
      gridRows: buildResult.gridRows,
    });
  }, [isOpen, buildResult, settings.mode, mapWidth, mapHeight]);

  const handleUpdate = (patch: Partial<Elevate2dSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const handleLowerGrid = () => {
    if (!buildResult?.wallSourceCanvas) return;
    const safeRes = findSafeWallGridResolution(
      buildResult.wallSourceCanvas,
      settings.worldWidth,
      worldDepth,
      {
        rule: settings.wallDetectionRule,
        threshold: settings.wallThreshold,
        currentResolution: settings.wallGridResolution,
        wallHeight: settings.wallHeight,
      },
    );
    handleUpdate({ wallGridResolution: safeRes });
  };

  const isWallsMode = settings.mode === 'walls';
  const isBothMode = settings.mode === 'both';
  const showWallsMeta = isWallsMode || isBothMode;
  const rawWalls = buildResult?.rawWallBlockCount ?? 0;
  const wallsEmpty = showWallsMeta && buildResult !== null && rawWalls === 0;
  const confirmDisabled = !buildResult || (isWallsMode && wallsEmpty);

  const handleConfirm = () => {
    if (confirmDisabled) return;
    const fresh = buildMap2dTo3dPayload({
      sourceProjectName: projectName,
      canvasWidth: mapWidth,
      canvasHeight: mapHeight,
      layers,
      objectNodes,
      settings,
    });
    closeModal();
    onConfirmElevate(fresh.payload);
  };

  const terrainGrid = BRIDGE_TERRAIN_RESOLUTION + 1;

  return (
    <Modal
      isOpen={isOpen}
      title={t('bridge2d3d.modalTitle')}
      onClose={closeModal}
      maxWidthClass="max-w-4xl"
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="wb-section-title">{t('bridge2d3d.previewLabel')}</span>
              <span className="font-mono text-[10px] text-subtle">
                {mapWidth} × {mapHeight} px
              </span>
            </div>
            <div className="overflow-hidden rounded-[5px] border border-border-strong bg-input">
              <canvas
                ref={previewCanvasRef}
                width={420}
                height={280}
                className="block h-[260px] w-full object-contain"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="rounded-[4px] border border-border bg-input px-2 py-0.5 font-mono text-foreground">
              {t('bridge2d3d.worldSizeBadge', { w: settings.worldWidth, d: worldDepth })}
            </span>
            {(settings.mode === 'heightmap' || isBothMode) && (
              <span className="rounded-[4px] border border-border bg-input px-2 py-0.5 font-mono text-muted">
                {t('bridge2d3d.heightmapBadge', { cols: terrainGrid, rows: terrainGrid })}
              </span>
            )}
            {showWallsMeta && buildResult && (
              <>
                <span
                  data-testid="bridge-wall-count-badge"
                  className={`rounded-[4px] border px-2 py-0.5 font-mono ${
                    buildResult.wallsExceedLimit || (isWallsMode && wallsEmpty)
                      ? 'border-amber-500/50 bg-amber-500/10 text-amber-500'
                      : 'border-border bg-input text-foreground'
                  }`}
                >
                  {t('bridge2d3d.estimatedWalls', { count: rawWalls })}
                </span>
                <span className="rounded-[4px] border border-border bg-input px-2 py-0.5 font-mono text-subtle">
                  {t('bridge2d3d.gridBadge', { cols: buildResult.gridCols, rows: buildResult.gridRows })}
                </span>
              </>
            )}
          </div>

          {isWallsMode && wallsEmpty && (
            <div className="flex items-start gap-2 rounded-[5px] border border-danger/40 bg-danger-soft px-3 py-2 text-[11px] text-danger">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{t('bridge2d3d.emptyWallsWarning')}</span>
            </div>
          )}

          {isBothMode && wallsEmpty && (
            <div className="flex items-start gap-2 rounded-[5px] border border-border bg-surface px-3 py-2 text-[11px] text-muted">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
              <span>{t('bridge2d3d.emptyWallsBothHint')}</span>
            </div>
          )}

          {showWallsMeta && buildResult?.wallsExceedLimit && (
            <div className="flex items-center justify-between gap-2 rounded-[5px] border border-amber-500/50 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-500">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  {t('bridge2d3d.wallLimitWarning', {
                    raw: buildResult.rawWallBlockCount,
                    max: BRIDGE_MAX_WALL_BLOCKS,
                  })}
                </span>
              </div>
              <button
                type="button"
                onClick={handleLowerGrid}
                className="h-7 shrink-0 rounded-[4px] border border-amber-500/60 bg-surface px-2.5 text-[11px] font-semibold text-foreground hover:bg-hover"
              >
                {t('bridge2d3d.lowerGridBtn')}
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-col justify-between gap-4 border-t border-border pt-3 md:border-t-0 md:border-l md:pt-0 md:pl-4">
          <ElevateTo3dControls
            settings={settings}
            worldDepth={worldDepth}
            layers={layers}
            onChange={handleUpdate}
          />

          <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
            <button
              type="button"
              onClick={closeModal}
              className="h-8 rounded-[4px] border border-border-strong bg-surface px-3 text-xs font-medium text-foreground transition-colors hover:bg-hover"
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              data-testid="btn-confirm-elevate-3d"
              disabled={confirmDisabled}
              onClick={handleConfirm}
              className="flex h-8 items-center gap-1.5 rounded-[4px] bg-accent px-3.5 text-xs font-semibold text-accent-foreground transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Box className="h-3.5 w-3.5" />
              <span>{t('bridge2d3d.confirmButton')}</span>
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

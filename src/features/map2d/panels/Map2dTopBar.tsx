import { Box, Download, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, Redo2, Save, Undo2, ZoomIn, ZoomOut } from 'lucide-react';
import { MainMenu } from '../../../shared/components/MainMenu';
import { WindowControls } from '../../../shared/components/WindowControls';
import { useAppStore } from '../../../shared/store/useAppStore';
import { useTranslation } from '../../../shared/i18n';
import { useMap2dStore } from '../store/useMap2dStore';

export interface Map2dTopBarProps {
  onNew2dProject: () => void;
  onNew3dProject: () => void;
  onSave: () => void;
  onSaveAs: () => void;
  onOpen2dProject: () => void;
  onOpen3dProject: () => void;
  onBackToHub: () => void;
}

export function Map2dTopBar({
  onNew2dProject,
  onNew3dProject,
  onSave,
  onSaveAs,
  onOpen2dProject,
  onOpen3dProject,
  onBackToHub,
}: Map2dTopBarProps) {
  const { t } = useTranslation();

  const projectName = useMap2dStore((state) => state.projectName);
  const isDirty = useMap2dStore((state) => state.isDirty);
  const width = useMap2dStore((state) => state.width);
  const height = useMap2dStore((state) => state.height);
  const zoom = useMap2dStore((state) => state.zoom);
  const canUndo = useMap2dStore((state) => state.canUndo);
  const canRedo = useMap2dStore((state) => state.canRedo);
  const activeLayerName = useMap2dStore(
    (state) => state.layers.find((l) => l.id === state.activeLayerId)?.name ?? '',
  );

  const zoomIn = useMap2dStore((state) => state.zoomIn);
  const zoomOut = useMap2dStore((state) => state.zoomOut);
  const fitToViewport = useMap2dStore((state) => state.fitToViewport);
  const undo = useMap2dStore((state) => state.undo);
  const redo = useMap2dStore((state) => state.redo);
  const openExportModal = useMap2dStore((state) => state.openExportModal);
  const openElevate3dModal = useMap2dStore((state) => state.openElevate3dModal);
  const leftPanelOpen = useAppStore((state) => state.leftPanelOpen);
  const rightPanelOpen = useAppStore((state) => state.rightPanelOpen);
  const toggleLeftPanel = useAppStore((state) => state.toggleLeftPanel);
  const toggleRightPanel = useAppStore((state) => state.toggleRightPanel);

  return (
    <header data-tauri-drag-region className="wb-drag flex h-11 shrink-0 items-center gap-1.5 overflow-hidden border-b border-border bg-panel px-2.5 whitespace-nowrap">
      <img src="./applogo.png" alt={t('app.title')} className="pointer-events-none mr-0.5 h-6 w-6 shrink-0 object-contain" />

      <MainMenu
        onNew2dProject={onNew2dProject}
        onNew3dProject={onNew3dProject}
        onSaveAs={onSaveAs}
        onOpen2dProject={onOpen2dProject}
        onOpen3dProject={onOpen3dProject}
        onBackToHub={onBackToHub}
      />

      <div className="pointer-events-none h-5 w-px shrink-0 bg-border" />

      <button
        type="button"
        onClick={onSave}
        title={`${t('common.save')} (Ctrl+S)`}
        className="flex h-7 shrink-0 items-center gap-1.5 rounded-[4px] border border-transparent px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-hover"
      >
        <Save className="h-3.5 w-3.5 text-muted" />
        <span>{t('common.save')}</span>
        {isDirty && <span className="h-1.5 w-1.5 rounded-full bg-accent" />}
      </button>

      <div className="pointer-events-none h-5 w-px shrink-0 bg-border" />

      <button type="button" onClick={undo} disabled={!canUndo} title={`${t('common.undo')} (Ctrl+Z)`} aria-label={t('common.undo')} className="flex h-7 shrink-0 items-center gap-1 rounded-[4px] px-2 text-xs font-medium text-foreground transition-colors hover:bg-hover disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent">
        <Undo2 className="h-3.5 w-3.5 text-muted" />
        <span className="hidden xl:inline">{t('common.undo')}</span>
      </button>

      <button type="button" onClick={redo} disabled={!canRedo} title={`${t('common.redo')} (Ctrl+Y)`} aria-label={t('common.redo')} className="flex h-7 shrink-0 items-center gap-1 rounded-[4px] px-2 text-xs font-medium text-foreground transition-colors hover:bg-hover disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent">
        <Redo2 className="h-3.5 w-3.5 text-muted" />
        <span className="hidden xl:inline">{t('common.redo')}</span>
      </button>

      <div className="pointer-events-none h-5 w-px shrink-0 bg-border" />

      <button type="button" onClick={zoomIn} title={t('map2d.zoomIn')} aria-label={t('map2d.zoomIn')} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] text-foreground hover:bg-hover">
        <ZoomIn className="h-3.5 w-3.5" />
      </button>
      <button type="button" onClick={fitToViewport} title={`${t('map2d.fitToViewport')} (Ctrl+0)`} aria-label={t('map2d.fitToViewport')} className="h-7 min-w-[48px] shrink-0 rounded-[4px] px-1.5 text-center font-mono text-[11px] font-medium text-muted hover:bg-hover hover:text-foreground">
        {Math.round(zoom)}%
      </button>
      <button type="button" onClick={zoomOut} title={t('map2d.zoomOut')} aria-label={t('map2d.zoomOut')} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] text-foreground hover:bg-hover">
        <ZoomOut className="h-3.5 w-3.5" />
      </button>

      <div className="pointer-events-none h-5 w-px shrink-0 bg-border" />

      <button type="button" onClick={openExportModal} className="flex h-7 shrink-0 items-center gap-1.5 rounded-[4px] bg-accent px-2.5 text-xs font-semibold text-accent-foreground hover:bg-accent-hover">
        <Download className="h-3.5 w-3.5" />
        <span>{t('common.export')}</span>
      </button>

      <button
        type="button"
        data-testid="btn-elevate-3d"
        onClick={openElevate3dModal}
        title={t('bridge2d3d.modalTitle')}
        className="flex h-7 shrink-0 items-center gap-1.5 rounded-[4px] border border-border-strong bg-surface px-2.5 text-xs font-medium text-foreground transition-colors hover:border-accent/60 hover:bg-hover"
      >
        <Box className="h-3.5 w-3.5 text-accent" />
        <span>{t('bridge2d3d.topbarButton')}</span>
      </button>

      <div className="pointer-events-none h-5 w-px shrink-0 bg-border" />

      <div data-tauri-drag-region className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden px-1 text-xs">
        <span className="pointer-events-none shrink-0 font-semibold text-muted">{t('map2d.mapInformation')}:</span>
        <span className="pointer-events-none truncate font-medium text-foreground">{projectName}</span>
        <span className="pointer-events-none shrink-0 rounded-[3px] border border-border bg-input px-1.5 py-0.5 font-mono text-[11px] text-muted">
          {width} × {height} {t('common.pixels')}
        </span>
        {activeLayerName && (
          <span className="pointer-events-none hidden shrink-0 truncate rounded-[3px] border border-border bg-input px-1.5 py-0.5 text-[11px] text-subtle lg:inline">
            {activeLayerName}
          </span>
        )}
      </div>

      <button
        type="button"
        onClick={toggleLeftPanel}
        title={t('common.toggleLeftPanel')}
        aria-label={t('common.toggleLeftPanel')}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] text-muted hover:bg-hover hover:text-foreground"
      >
        {leftPanelOpen ? <PanelLeftClose className="h-3.5 w-3.5" /> : <PanelLeftOpen className="h-3.5 w-3.5" />}
      </button>
      <button
        type="button"
        onClick={toggleRightPanel}
        title={t('common.toggleRightPanel')}
        aria-label={t('common.toggleRightPanel')}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] text-muted hover:bg-hover hover:text-foreground"
      >
        {rightPanelOpen ? <PanelRightClose className="h-3.5 w-3.5" /> : <PanelRightOpen className="h-3.5 w-3.5" />}
      </button>

      <WindowControls />
    </header>
  );
}

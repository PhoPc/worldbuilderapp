import { Box, FolderOpen, Magnet, Map as MapIcon, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, Redo2, Save, Undo2 } from 'lucide-react';
import { MainMenu } from '../../../shared/components/MainMenu';
import { WindowControls } from '../../../shared/components/WindowControls';
import { useAppStore } from '../../../shared/store/useAppStore';
import { useTranslation } from '../../../shared/i18n';
import { useLevel3dStore } from '../store/useLevel3dStore';

export interface Level3dTopBarProps {
  onNew2dProject: () => void;
  onNew3dProject: () => void;
  onSave: () => void;
  onSaveAs: () => void;
  onOpen2dProject: () => void;
  onOpen3dProject: () => void;
  onBackToHub: () => void;
}

export function Level3dTopBar({
  onNew2dProject,
  onNew3dProject,
  onSave,
  onSaveAs,
  onOpen2dProject,
  onOpen3dProject,
  onBackToHub,
}: Level3dTopBarProps) {
  const { t } = useTranslation();

  const projectName = useLevel3dStore((state) => state.projectName);
  const isDirty = useLevel3dStore((state) => state.isDirty);
  const snapEnabled = useLevel3dStore((state) => state.snapEnabled);
  const stepScale = useLevel3dStore((state) => state.stepScale);
  const canUndo = useLevel3dStore((state) => state.canUndo);
  const canRedo = useLevel3dStore((state) => state.canRedo);
  const toggleSnap = useLevel3dStore((state) => state.toggleSnap);
  const setStepScale = useLevel3dStore((state) => state.setStepScale);
  const undo = useLevel3dStore((state) => state.undo);
  const redo = useLevel3dStore((state) => state.redo);
  const openExportMinimapModal = useLevel3dStore((state) => state.openExportMinimapModal);
  const openExport3dModal = useLevel3dStore((state) => state.openExport3dModal);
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

      <button type="button" onClick={onSave} title={`${t('common.save')} (Ctrl+S)`} className="flex h-7 shrink-0 items-center gap-1.5 rounded-[4px] px-2 text-xs font-medium text-foreground hover:bg-hover">
        <Save className="h-3.5 w-3.5 text-muted" />
        <span>{t('common.save')}</span>
        {isDirty && <span className="h-1.5 w-1.5 rounded-full bg-accent" />}
      </button>

      <button type="button" onClick={onOpen3dProject} title={t('common.open')} aria-label={t('common.open')} className="flex h-7 shrink-0 items-center gap-1.5 rounded-[4px] px-2 text-xs font-medium text-foreground hover:bg-hover">
        <FolderOpen className="h-3.5 w-3.5 text-muted" />
        <span className="hidden xl:inline">{t('common.open')}</span>
      </button>

      <div className="pointer-events-none h-5 w-px shrink-0 bg-border" />

      <button type="button" disabled={!canUndo} onClick={undo} title={`${t('common.undo')} (Ctrl+Z)`} aria-label={t('common.undo')} className="flex h-7 shrink-0 items-center gap-1 rounded-[4px] px-2 text-xs font-medium text-foreground hover:bg-hover disabled:opacity-40 disabled:hover:bg-transparent">
        <Undo2 className="h-3.5 w-3.5 text-muted" />
        <span className="hidden 2xl:inline">{t('common.undo')}</span>
      </button>

      <button type="button" disabled={!canRedo} onClick={redo} title={`${t('common.redo')} (Ctrl+Y)`} aria-label={t('common.redo')} className="flex h-7 shrink-0 items-center gap-1 rounded-[4px] px-2 text-xs font-medium text-foreground hover:bg-hover disabled:opacity-40 disabled:hover:bg-transparent">
        <Redo2 className="h-3.5 w-3.5 text-muted" />
        <span className="hidden 2xl:inline">{t('common.redo')}</span>
      </button>

      <div className="pointer-events-none h-5 w-px shrink-0 bg-border" />

      <button type="button" onClick={toggleSnap} role="switch" aria-checked={snapEnabled} className={`flex h-7 shrink-0 items-center gap-1.5 rounded-[4px] border px-2 text-xs font-medium ${snapEnabled ? 'border-accent bg-accent-soft text-foreground' : 'border-border-strong bg-surface text-muted hover:bg-hover'}`}>
        <Magnet className={`h-3.5 w-3.5 ${snapEnabled ? 'text-accent' : 'text-muted'}`} />
        <span>{t('level3d.snap')}</span>
        <span className={`relative inline-flex h-4 w-7 items-center rounded-[3px] border ${snapEnabled ? 'border-accent bg-accent' : 'border-border-strong bg-input'}`}>
          <span className={`h-2.5 w-2.5 rounded-[2px] transition-transform ${snapEnabled ? 'translate-x-3.5 bg-accent-foreground' : 'translate-x-0.5 bg-muted'}`} />
        </span>
      </button>

      <label className="flex shrink-0 items-center gap-1.5 pl-1 text-xs" title={t('level3d.stepScale')}>
        <span className="hidden text-muted xl:inline">{t('level3d.stepScale')}</span>
        <input type="number" min={0.05} max={100} step={0.1} value={stepScale} onChange={(event) => setStepScale(Number(event.target.value))} aria-label={t('level3d.stepScale')} className="h-7 w-16 rounded-[4px] border border-border-strong bg-input px-2 text-center font-mono text-[11px] text-foreground outline-none focus:border-accent" />
        <span className="font-mono text-[11px] text-muted">{t('common.meters')}</span>
      </label>

      <div className="pointer-events-none h-5 w-px shrink-0 bg-border" />

      <button type="button" onClick={openExportMinimapModal} className="flex h-7 shrink-0 items-center gap-1.5 rounded-[4px] border border-border-strong bg-surface px-2 text-xs font-medium text-foreground hover:border-accent hover:bg-accent-soft xl:px-2.5">
        <MapIcon className="h-3.5 w-3.5 text-accent" />
        <span>{t('level3d.exportMinimap')}</span>
      </button>

      <button type="button" onClick={openExport3dModal} className="flex h-7 shrink-0 items-center gap-1.5 rounded-[4px] bg-accent px-2 text-xs font-semibold text-accent-foreground hover:bg-accent-hover xl:px-2.5">
        <Box className="h-3.5 w-3.5" />
        <span>{t('level3d.export3dScene')}</span>
      </button>

      <div data-tauri-drag-region className="ml-auto flex min-w-0 items-center gap-1 pl-2">
        <span className="pointer-events-none hidden max-w-[140px] truncate rounded-[4px] border border-border bg-input px-2 py-0.5 text-[11px] font-medium text-muted lg:inline-block">
          {projectName}
        </span>
        <button
          type="button"
          onClick={toggleLeftPanel}
          title={t('common.toggleLeftPanel')}
          aria-label={t('common.toggleLeftPanel')}
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] border ${leftPanelOpen ? 'border-border bg-surface text-foreground' : 'border-accent bg-accent-soft text-accent'} hover:bg-hover`}
        >
          {leftPanelOpen ? <PanelLeftClose className="h-3.5 w-3.5" /> : <PanelLeftOpen className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          onClick={toggleRightPanel}
          title={t('common.toggleRightPanel')}
          aria-label={t('common.toggleRightPanel')}
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] border ${rightPanelOpen ? 'border-border bg-surface text-foreground' : 'border-accent bg-accent-soft text-accent'} hover:bg-hover`}
        >
          {rightPanelOpen ? <PanelRightClose className="h-3.5 w-3.5" /> : <PanelRightOpen className="h-3.5 w-3.5" />}
        </button>
      </div>

      <WindowControls />
    </header>
  );
}

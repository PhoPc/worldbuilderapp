import { useEffect, useState } from 'react';
import type { Map2dTo3dPayload } from '../../shared/bridge/mapTo3dBridgeTypes';
import { useTranslation } from '../../shared/i18n';
import { eventMatchesBinding } from '../../shared/storage/keybindingsStorage';
import { useAppStore } from '../../shared/store/useAppStore';
import { ElevateTo3dModal } from './bridge/ElevateTo3dModal';
import { applyActiveCartoPath } from './cartography/cartographyPointerHandlers';
import { useCartographyStore } from './cartography/useCartographyStore';
import { Map2dViewport } from './canvas/Map2dViewport';
import { Export2dModal } from './export/Export2dModal';
import { Map2dLeftTools } from './panels/Map2dLeftTools';
import { Map2dRightPanel } from './panels/Map2dRightPanel';
import { Map2dTopBar, type Map2dTopBarProps } from './panels/Map2dTopBar';
import { useMap2dStore } from './store/useMap2dStore';

interface Map2dEditorShellProps extends Map2dTopBarProps {
  onElevateTo3d: (payload: Map2dTo3dPayload) => void;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export function Map2dEditorShell({ onElevateTo3d, ...topBarProps }: Map2dEditorShellProps) {
  const { t } = useTranslation();
  const [isSpacePanning, setIsSpacePanning] = useState(false);
  const leftPanelOpen = useAppStore((state) => state.leftPanelOpen);
  const rightPanelOpen = useAppStore((state) => state.rightPanelOpen);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const appState = useAppStore.getState();
      if (
        appState.isCapturingKeybinding ||
        appState.isSettingsModalOpen ||
        appState.isAboutModalOpen ||
        isEditableElement(event.target) ||
        isEditableElement(document.activeElement)
      ) {
        return;
      }

      const kb = appState.keybindings;
      const store = useMap2dStore.getState();
      if (store.isExportModalOpen || store.isElevate3dModalOpen) return;

      if (eventMatchesBinding(event, kb.saveAs)) {
        event.preventDefault();
        topBarProps.onSaveAs();
        return;
      }
      if (eventMatchesBinding(event, kb.save)) {
        event.preventDefault();
        topBarProps.onSave();
        return;
      }
      if (event.code === 'Space' && !event.repeat) {
        event.preventDefault();
        setIsSpacePanning(true);
        return;
      }
      if (eventMatchesBinding(event, kb.undo)) {
        event.preventDefault();
        store.undo();
        return;
      }
      if (eventMatchesBinding(event, kb.redo) || ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'z')) {
        event.preventDefault();
        store.redo();
        return;
      }
      if (eventMatchesBinding(event, kb.toggleLeftPanel)) {
        event.preventDefault();
        appState.toggleLeftPanel();
        return;
      }
      if (eventMatchesBinding(event, kb.toggleRightPanel)) {
        event.preventDefault();
        appState.toggleRightPanel();
        return;
      }
      if (eventMatchesBinding(event, kb.toggleAllPanels)) {
        event.preventDefault();
        appState.toggleAllPanels();
        return;
      }
      if (eventMatchesBinding(event, kb.map2dFit)) {
        event.preventDefault();
        store.fitToViewport();
        return;
      }
      if (store.activeTool === 'path') {
        const carto = useCartographyStore.getState();
        if (event.key === 'Enter' && carto.pathPoints.length >= 2) {
          event.preventDefault();
          applyActiveCartoPath(appState.showToast, t);
          return;
        }
        if (event.key === 'Backspace' && carto.pathPoints.length > 0) {
          event.preventDefault();
          carto.popPathPoint();
          return;
        }
        if (event.key === 'Escape') {
          event.preventDefault();
          if (carto.pathPoints.length > 0) carto.clearPathPoints();
          else store.setActiveTool('brush');
          return;
        }
      }
      if (store.activeTool === 'cartoStamp' && event.key === 'Escape') {
        event.preventDefault();
        useCartographyStore.getState().setHoverPoint(null);
        store.setActiveTool('brush');
        return;
      }

      if (eventMatchesBinding(event, kb.map2dBrush)) {
        store.setActiveTool('brush');
      } else if (eventMatchesBinding(event, kb.map2dMorph)) {
        store.setActiveTool('morph');
      } else if (eventMatchesBinding(event, kb.map2dEraser)) {
        store.setActiveTool('eraser');
      } else if (eventMatchesBinding(event, kb.map2dFill)) {
        store.setActiveTool('bucketFill');
      } else if (eventMatchesBinding(event, kb.map2dStamp)) {
        store.setActiveTool('stamp');
      } else if (eventMatchesBinding(event, kb.map2dWrite)) {
        store.setActiveTool('write');
      } else if (((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'd') || event.key === 'Escape') {
        if (store.selectedNodeIds.length > 0 || store.activeAreaSelection !== null || event.ctrlKey || event.metaKey) {
          event.preventDefault();
          store.clearSelection();
        }
      } else if (event.key === 'Delete' || event.key === 'Backspace') {
        if (store.selectedNodeIds.length > 0) {
          event.preventDefault();
          store.deleteSelectedNodes();
        }
      }
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'Space') setIsSpacePanning(false);
    };
    const handleBlur = () => setIsSpacePanning(false);

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [t, topBarProps.onSave, topBarProps.onSaveAs]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-app text-foreground select-none">
      <Map2dTopBar {...topBarProps} />
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {leftPanelOpen && <Map2dLeftTools />}
        <Map2dViewport isSpacePanning={isSpacePanning} />
        {rightPanelOpen && <Map2dRightPanel />}
      </div>
      <Export2dModal />
      <ElevateTo3dModal onConfirmElevate={onElevateTo3d} />
    </div>
  );
}

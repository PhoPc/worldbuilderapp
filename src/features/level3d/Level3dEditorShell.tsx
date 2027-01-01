import { useEffect } from 'react';
import type { Map2dTo3dPayload } from '../../shared/bridge/mapTo3dBridgeTypes';
import { useTranslation } from '../../shared/i18n';
import { eventMatchesBinding } from '../../shared/storage/keybindingsStorage';
import { useAppStore } from '../../shared/store/useAppStore';
import { applyMap2dPayloadTo3dStore } from './bridge/applyMap2dPayload';
import { Export3dSceneModal } from './export/Export3dSceneModal';
import { ExportMinimapModal } from './minimap/ExportMinimapModal';
import { Level3dLeftTools } from './panels/Level3dLeftTools';
import { Level3dRightPanel } from './panels/Level3dRightPanel';
import { Level3dTopBar, type Level3dTopBarProps } from './panels/Level3dTopBar';
import { freeCamRmbRef } from './scene/FreeCameraController';
import { Level3dViewport } from './scene/Level3dViewport';
import { useLevel3dStore } from './store/useLevel3dStore';

interface Level3dEditorShellProps extends Level3dTopBarProps {
  pendingBridgePayload?: Map2dTo3dPayload | null;
  onBridgePayloadConsumed?: () => void;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export function Level3dEditorShell({
  pendingBridgePayload,
  onBridgePayloadConsumed,
  ...topBarProps
}: Level3dEditorShellProps) {
  const { t } = useTranslation();
  const leftPanelOpen = useAppStore((state) => state.leftPanelOpen);
  const rightPanelOpen = useAppStore((state) => state.rightPanelOpen);

  useEffect(() => {
    if (!pendingBridgePayload) return;
    const result = applyMap2dPayloadTo3dStore(pendingBridgePayload, {
      terrainName: t('level3d.primTerrain'),
      floorName: t('level3d.primFloor'),
      wallsGroupName: t('bridge2d3d.wallsGroupName'),
      wallPrefix: t('bridge2d3d.wallPrefix'),
    });
    const showToast = useAppStore.getState().showToast;
    const name = pendingBridgePayload.sourceProjectName;
    if (result.hasTerrain && result.wallCount > 0) {
      showToast(t('bridge2d3d.successBoth', { name, count: result.wallCount }));
    } else if (result.hasTerrain) {
      showToast(t('bridge2d3d.successTerrain', { name }));
    } else {
      showToast(t('bridge2d3d.successWalls', { name, count: result.wallCount }));
    }
    onBridgePayloadConsumed?.();

    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        useLevel3dStore.getState().requestCameraFocus(result.focusTarget, result.focusRadius);
      });
    });
    const fallbackTimer = window.setTimeout(() => {
      useLevel3dStore.getState().requestCameraFocus(result.focusTarget, result.focusRadius);
    }, 90);
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      window.clearTimeout(fallbackTimer);
    };
  }, [pendingBridgePayload, onBridgePayloadConsumed, t]);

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
      const store = useLevel3dStore.getState();
      if (store.isExport3dModalOpen || store.isExportMinimapModalOpen) return;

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

      // In Walk mode, disable editor shortcuts; in Free mode, keep non-WASD/QE shortcuts active
      if (store.cameraMode === 'walk') {
        if (eventMatchesBinding(event, kb.undo)) {
          event.preventDefault();
          store.undo();
        } else if (
          eventMatchesBinding(event, kb.redo) ||
          ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'z')
        ) {
          event.preventDefault();
          store.redo();
        }
        return;
      }

      const isFreeFlying = store.cameraMode === 'free' && freeCamRmbRef.active;
      const isFree = store.cameraMode === 'free';

      if (eventMatchesBinding(event, kb.undo)) {
        event.preventDefault();
        store.undo();
        return;
      }
      if (
        eventMatchesBinding(event, kb.redo) ||
        ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'z')
      ) {
        event.preventDefault();
        store.redo();
        return;
      }
      if (isFreeFlying) return;

      if (store.activeTool === 'spline') {
        if (event.key === 'Enter' || event.key === 'Escape') {
          event.preventDefault();
          if (event.key === 'Enter' && store.splineDraftPoints.length >= 2) {
            store.finishSplineDraft(store.splineDrawMode === 'road' ? 'Road' : store.splineDrawMode === 'wall' ? 'Wall' : 'Fence');
          } else {
            store.cancelSplineDraft();
          }
          return;
        }
      }
      if (store.activeTool === 'marker') {
        if (event.key === 'Enter' || event.key === 'Escape') {
          event.preventDefault();
          if (event.key === 'Enter' && store.markerDraftPoints.length >= 2) {
            store.finishMarkerDraft(store.markerDrawMode === 'cover' ? 'Cover' : 'Patrol');
          } else {
            store.cancelMarkerDraft();
          }
          return;
        }
      }
      if (store.activeTool === 'ruler' && event.key === 'Escape') {
        event.preventDefault();
        store.clearRulerPoints();
        store.setActiveTool('select');
        return;
      }
      if (store.activeTool === 'scatter' && event.key === 'Escape') {
        event.preventDefault();
        store.setActiveTool('select');
        store.setTerrainBrushActive(false);
        return;
      }
      if (event.key === 'Escape' && store.selectedSplineId && store.selectedSplinePointIndex !== null) {
        event.preventDefault();
        store.selectSplinePoint(store.selectedSplineId, null);
        return;
      }
      if (event.key === 'Escape' && store.selectedMarkerId && store.selectedMarkerPointIndex !== null) {
        event.preventDefault();
        store.selectMarkerPoint(store.selectedMarkerId, null);
        return;
      }

      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'g') {
        event.preventDefault();
        if (event.shiftKey) store.ungroupSelection();
        else store.createGroupFromSelection();
        return;
      }
      if (eventMatchesBinding(event, kb.level3dDuplicate)) {
        event.preventDefault();
        store.duplicateSelected();
        return;
      }
      if (isFree && !event.ctrlKey && !event.metaKey && !event.altKey) {
        if (event.key === '1') { store.setActiveTool('select'); return; }
        if (event.key === '2') { store.setActiveTool('move'); return; }
        if (event.key === '3') { store.setActiveTool('rotate'); return; }
        if (event.key === '4') { store.setActiveTool('scale'); return; }
        if (event.key === '5') { store.setActiveTool('morph'); return; }
      }

      if (eventMatchesBinding(event, kb.level3dSelect)) {
        store.setActiveTool('select');
      } else if (eventMatchesBinding(event, kb.level3dMove)) {
        store.setActiveTool('move');
      } else if (eventMatchesBinding(event, kb.level3dRotate)) {
        store.setActiveTool('rotate');
      } else if (eventMatchesBinding(event, kb.level3dScale)) {
        store.setActiveTool('scale');
      } else if (eventMatchesBinding(event, kb.level3dMorph)) {
        store.setActiveTool('morph');
      } else if (eventMatchesBinding(event, kb.level3dFocus)) {
        event.preventDefault();
        store.focusSelected();
      } else if (
        eventMatchesBinding(event, kb.level3dDelete) ||
        event.key === 'Backspace'
      ) {
        if (store.selectedIds.length > 0) {
          event.preventDefault();
          store.deleteSelected();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [topBarProps.onSave, topBarProps.onSaveAs]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-app text-foreground select-none">
      <Level3dTopBar {...topBarProps} />
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {leftPanelOpen && <Level3dLeftTools />}
        <Level3dViewport />
        {rightPanelOpen && <Level3dRightPanel />}
      </div>
      <Export3dSceneModal />
      <ExportMinimapModal />
    </div>
  );
}

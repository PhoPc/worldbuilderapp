import { useCallback, useEffect, useRef, useState } from 'react';
import { HubScreen } from '../features/hub/HubScreen';
import { New2dMapModal } from '../features/hub/components/New2dMapModal';
import { Level3dEditorShell } from '../features/level3d/Level3dEditorShell';
import { useLevel3dStore } from '../features/level3d/store/useLevel3dStore';
import { Map2dEditorShell } from '../features/map2d/Map2dEditorShell';
import { useMap2dStore } from '../features/map2d/store/useMap2dStore';
import type { Map2dTo3dPayload } from '../shared/bridge/mapTo3dBridgeTypes';
import { AboutModal } from '../shared/components/AboutModal';
import { SettingsModal } from '../shared/components/SettingsModal';
import { ToastContainer } from '../shared/components/ToastContainer';
import { UnsavedChangesModal } from '../shared/components/UnsavedChangesModal';
import { useTranslation } from '../shared/i18n';
import { getDesktopApi } from '../shared/storage/desktopBridge';
import { clearActiveFileTarget } from '../shared/storage/fileSystemAccess';
import { deleteSavedProject, getAutoSaveDraft, type AutoSaveRecord } from '../shared/storage/projectDb';
import { useAppStore } from '../shared/store/useAppStore';
import type { New2dMapPayload, ProjectType, RecentProject } from '../shared/types/app';
import { backupMap2dDraftBeforeBridge, start3dProjectFromBridge } from './bridgeCoordinator';
import { useStartupDesktopProject } from './startupFileLoader';
import {
  isActiveProjectDirty,
  openProjectFromDisk,
  openRecentProjectFromDb,
  restoreAutoSaveDraft,
  runAutoSaveTick,
  saveActiveProject,
} from './projectCoordinator';

export function App() {
  const { t } = useTranslation();
  useStartupDesktopProject(t);
  const activeView = useAppStore((state) => state.activeView);
  const map2dName = useMap2dStore((state) => state.projectName);
  const map2dDirty = useMap2dStore((state) => state.isDirty);
  const level3dName = useLevel3dStore((state) => state.projectName);
  const level3dDirty = useLevel3dStore((state) => state.isDirty);
  const autoSaveMinutes = useAppStore((state) => state.preferences.autoSaveMinutes);
  const setActiveView = useAppStore((state) => state.setActiveView);
  const openNew2dModal = useAppStore((state) => state.openNew2dModal);
  const closeNew2dModal = useAppStore((state) => state.closeNew2dModal);
  const addOrTouchRecentProject = useAppStore((state) => state.addOrTouchRecentProject);
  const removeRecentProject = useAppStore((state) => state.removeRecentProject);
  const showToast = useAppStore((state) => state.showToast);

  const pendingActionRef = useRef<(() => void) | null>(null);
  const bypassBeforeUnloadRef = useRef(false);
  const [unsavedOpen, setUnsavedOpen] = useState(false);
  const [unsavedMode, setUnsavedMode] = useState<'navigate' | 'exit'>('navigate');
  const [draft2d, setDraft2d] = useState<AutoSaveRecord | null>(null);
  const [draft3d, setDraft3d] = useState<AutoSaveRecord | null>(null);
  const [pendingBridgePayload, setPendingBridgePayload] = useState<Map2dTo3dPayload | null>(null);

  // Dynamic window/tab title
  useEffect(() => {
    if (activeView === 'map2d') {
      document.title = `${map2dName}${map2dDirty ? '*' : ''} — WorldBuilder Studio`;
    } else if (activeView === 'level3d') {
      document.title = `${level3dName}${level3dDirty ? '*' : ''} — WorldBuilder Studio`;
    } else {
      document.title = 'WorldBuilder Studio';
    }
  }, [activeView, level3dDirty, level3dName, map2dDirty, map2dName]);

  // Warn on tab close/reload if unsaved changes exist (unless explicitly exiting)
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (bypassBeforeUnloadRef.current) return;
      if (isActiveProjectDirty()) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  // Periodic background Auto-Save
  useEffect(() => {
    if (autoSaveMinutes <= 0 || activeView === 'hub') return;
    const intervalMs = autoSaveMinutes * 60 * 1000;
    const timer = window.setInterval(() => {
      void runAutoSaveTick();
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [activeView, autoSaveMinutes]);

  // Check recoverable drafts when visiting Hub
  useEffect(() => {
    if (activeView !== 'hub') return;
    let active = true;
    void Promise.all([getAutoSaveDraft('map2d'), getAutoSaveDraft('level3d')]).then(([d2, d3]) => {
      if (!active) return;
      setDraft2d(d2);
      setDraft3d(d3);
    });
    return () => {
      active = false;
    };
  }, [activeView]);

  const guardUnsaved = useCallback((action: () => void, mode: 'navigate' | 'exit' = 'navigate') => {
    if (!isActiveProjectDirty()) {
      action();
      return;
    }
    pendingActionRef.current = action;
    setUnsavedMode(mode);
    setUnsavedOpen(true);
  }, []);

  // Handle window close button (X) and native close requests cleanly
  useEffect(() => {
    const closeAppNow = () => {
      bypassBeforeUnloadRef.current = true;
      const api = getDesktopApi();
      if (api) {
        void api.forceCloseWindow();
      } else {
        window.close();
      }
    };
    const handleCloseRequest = () => {
      guardUnsaved(closeAppNow, 'exit');
    };
    window.addEventListener('wb:request-close', handleCloseRequest);
    const unsubDesktop = getDesktopApi()?.onWindowCloseRequested(handleCloseRequest);
    return () => {
      window.removeEventListener('wb:request-close', handleCloseRequest);
      unsubDesktop?.();
    };
  }, [guardUnsaved]);

  const handleSaveActive = useCallback(
    (forceSaveAs = false) => {
      void saveActiveProject(forceSaveAs, t);
    },
    [t],
  );

  const handleCreate2dMap = useCallback(
    (payload: New2dMapPayload) => {
      if (payload.width > 8192 || payload.height > 8192) {
        showToast(t('project.largeCanvasWarning'));
      }
      clearActiveFileTarget('map2d');
      useMap2dStore.getState().initNewProject(payload.name, payload.width, payload.height);
      addOrTouchRecentProject({
        id: useMap2dStore.getState().projectId,
        name: payload.name,
        projectType: 'map2d',
        width: payload.width,
        height: payload.height,
      });
      closeNew2dModal();
      setActiveView('map2d');
    },
    [addOrTouchRecentProject, closeNew2dModal, setActiveView, showToast, t],
  );

  const handleCreate3dLevelImmediate = useCallback(() => {
    const levelName = t('common.defaultLevelName');
    clearActiveFileTarget('level3d');
    useLevel3dStore.getState().initNewProject(levelName);
    addOrTouchRecentProject({
      id: useLevel3dStore.getState().projectId,
      name: levelName,
      projectType: 'level3d',
    });
    setActiveView('level3d');
  }, [addOrTouchRecentProject, setActiveView, t]);

  const handleCreate3dLevel = useCallback(() => {
    guardUnsaved(handleCreate3dLevelImmediate);
  }, [guardUnsaved, handleCreate3dLevelImmediate]);

  const handleRequestNew2d = useCallback(() => {
    guardUnsaved(openNew2dModal);
  }, [guardUnsaved, openNew2dModal]);

  const handleOpenProject = useCallback(
    (expectedType?: ProjectType) => {
      guardUnsaved(() => {
        void openProjectFromDisk(expectedType, t);
      });
    },
    [guardUnsaved, t],
  );

  const handleOpenRecentProject = useCallback(
    (project: RecentProject) => {
      void openRecentProjectFromDb(project, t);
    },
    [t],
  );

  const handleBackToHub = useCallback(() => {
    guardUnsaved(() => setActiveView('hub'));
  }, [guardUnsaved, setActiveView]);

  const handleRemoveRecent = useCallback(
    (id: string) => {
      void deleteSavedProject(id);
      removeRecentProject(id);
    },
    [removeRecentProject],
  );

  const handleRestoreDraft = useCallback(
    (type: ProjectType) => {
      void restoreAutoSaveDraft(type, t);
    },
    [t],
  );

  const handleElevateTo3d = useCallback(
    (payload: Map2dTo3dPayload) => {
      guardUnsaved(() => {
        void backupMap2dDraftBeforeBridge().finally(() => {
          start3dProjectFromBridge(payload);
          setPendingBridgePayload(payload);
          setActiveView('level3d');
        });
      });
    },
    [guardUnsaved, setActiveView],
  );

  const handleBridgeConsumed = useCallback(() => setPendingBridgePayload(null), []);

  const editorMenuProps = {
    onNew2dProject: handleRequestNew2d,
    onNew3dProject: handleCreate3dLevel,
    onSave: () => handleSaveActive(false),
    onSaveAs: () => handleSaveActive(true),
    onOpen2dProject: () => handleOpenProject('map2d'),
    onOpen3dProject: () => handleOpenProject('level3d'),
    onBackToHub: handleBackToHub,
  };

  return (
    <>
      {activeView === 'hub' && (
        <HubScreen
          onCreate3dLevel={handleCreate3dLevelImmediate}
          onOpenProject={() => handleOpenProject(undefined)}
          onOpenRecentProject={handleOpenRecentProject}
          onRemoveRecentProject={handleRemoveRecent}
          draft2d={draft2d}
          draft3d={draft3d}
          onRestoreDraft={handleRestoreDraft}
        />
      )}
      {activeView === 'map2d' && <Map2dEditorShell {...editorMenuProps} onElevateTo3d={handleElevateTo3d} />}
      {activeView === 'level3d' && (
        <Level3dEditorShell
          {...editorMenuProps}
          pendingBridgePayload={pendingBridgePayload}
          onBridgePayloadConsumed={handleBridgeConsumed}
        />
      )}

      <New2dMapModal onCreate={handleCreate2dMap} />
      <SettingsModal />
      <AboutModal />
      <UnsavedChangesModal
        isOpen={unsavedOpen}
        mode={unsavedMode}
        onCancel={() => {
          pendingActionRef.current = null;
          setUnsavedOpen(false);
        }}
        onDiscard={() => {
          const action = pendingActionRef.current;
          pendingActionRef.current = null;
          setUnsavedOpen(false);
          action?.();
        }}
        onSaveAndContinue={() => {
          const action = pendingActionRef.current;
          void saveActiveProject(false, t).then((saved) => {
            if (saved) {
              pendingActionRef.current = null;
              setUnsavedOpen(false);
              action?.();
            }
          });
        }}
      />
      <ToastContainer />
    </>
  );
}

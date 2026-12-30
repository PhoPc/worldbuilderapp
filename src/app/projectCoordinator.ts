import {
  deserializeLevel3dProject,
  serializeLevel3dProject,
} from '../features/level3d/project/level3dProjectIO';
import { useLevel3dStore } from '../features/level3d/store/useLevel3dStore';
import {
  deserializeMap2dProject,
  serializeMap2dProject,
} from '../features/map2d/project/map2dProjectIO';
import { useMap2dStore } from '../features/map2d/store/useMap2dStore';
import type { TranslationKey } from '../shared/i18n';

type TranslateFn = (key: TranslationKey, params?: Record<string, string | number>) => string;
import {
  acquireSaveFileHandle,
  pickProjectFile,
  readFromStoredHandle,
  saveProjectBlob,
  setActiveFileTarget,
} from '../shared/storage/fileSystemAccess';
import {
  openProjectZip,
  ProjectArchiveError,
  type ProjectManifestBase,
} from '../shared/storage/projectArchive';
import {
  clearAutoSaveDraft,
  getAutoSaveDraft,
  getSavedProject,
  putAutoSaveDraft,
  putSavedProject,
} from '../shared/storage/projectDb';
import { useAppStore } from '../shared/store/useAppStore';
import type { ProjectType, RecentProject } from '../shared/types/app';

function sanitizeFileName(raw: string, fallback: string): string {
  return (
    raw
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9-_]/g, '') || fallback
  );
}

function stripProjectExtension(fileName: string): string {
  return fileName.replace(/\.(wb2d|wb3d)$/i, '').trim();
}

export function isActiveProjectDirty(): boolean {
  const view = useAppStore.getState().activeView;
  if (view === 'map2d') return useMap2dStore.getState().isDirty;
  if (view === 'level3d') return useLevel3dStore.getState().isDirty;
  return false;
}

export async function saveActiveProject(
  forceSaveAs: boolean,
  translate: TranslateFn,
): Promise<boolean> {
  const appStore = useAppStore.getState();
  const view = appStore.activeView;
  if (view !== 'map2d' && view !== 'level3d') return false;

  try {
    if (view === 'map2d') {
      const state = useMap2dStore.getState();
      const base = sanitizeFileName(state.projectName, 'world-map');
      const target = await acquireSaveFileHandle({
        projectType: 'map2d', suggestedName: base, extension: 'wb2d',
        description: 'WorldBuilder 2D Map', forceSaveAs,
      });
      if (target.status === 'cancelled') return false;

      const payload = await serializeMap2dProject();
      const res = await saveProjectBlob({
        projectType: 'map2d', blob: payload.blob, suggestedName: base,
        extension: 'wb2d', description: 'WorldBuilder 2D Map', forceSaveAs,
        preacquiredHandle: target.fileHandle, preacquiredName: target.fileName,
      });
      if (res.status === 'cancelled') return false;

      const displayName = res.fileName ? stripProjectExtension(res.fileName) || payload.projectName : payload.projectName;
      useMap2dStore.getState().markClean(payload.projectId, displayName);
      await putSavedProject({
        id: payload.projectId, projectType: 'map2d', name: displayName, blob: payload.blob,
        updatedAt: new Date().toISOString(), width: payload.width, height: payload.height,
        fileName: res.fileName, fileHandle: res.fileHandle,
      });
      await clearAutoSaveDraft('map2d');
      appStore.addOrTouchRecentProject({
        id: payload.projectId, name: displayName, projectType: 'map2d',
        width: payload.width, height: payload.height,
      });
      appStore.showToast(translate('project.savedNotice', { name: res.fileName ?? `${base}.wb2d` }));
      return true;
    }

    const state = useLevel3dStore.getState();
    const base = sanitizeFileName(state.projectName, 'level-3d');
    const target = await acquireSaveFileHandle({
      projectType: 'level3d', suggestedName: base, extension: 'wb3d',
      description: 'WorldBuilder 3D Level', forceSaveAs,
    });
    if (target.status === 'cancelled') return false;

    const payload = await serializeLevel3dProject();
    const res = await saveProjectBlob({
      projectType: 'level3d', blob: payload.blob, suggestedName: base,
      extension: 'wb3d', description: 'WorldBuilder 3D Level', forceSaveAs,
      preacquiredHandle: target.fileHandle, preacquiredName: target.fileName,
    });
    if (res.status === 'cancelled') return false;

    const displayName = res.fileName ? stripProjectExtension(res.fileName) || payload.projectName : payload.projectName;
    useLevel3dStore.getState().markClean(payload.projectId, displayName);
    await putSavedProject({
      id: payload.projectId, projectType: 'level3d', name: displayName, blob: payload.blob,
      updatedAt: new Date().toISOString(), fileName: res.fileName, fileHandle: res.fileHandle,
    });
    await clearAutoSaveDraft('level3d');
    appStore.addOrTouchRecentProject({ id: payload.projectId, name: displayName, projectType: 'level3d' });
    appStore.showToast(translate('project.savedNotice', { name: res.fileName ?? `${base}.wb3d` }));
    return true;
  } catch {
    appStore.showToast(translate('project.saveError'));
    return false;
  }
}

export async function loadProjectBlob(
  blob: Blob,
  expectedType: ProjectType | undefined,
  translate: TranslateFn,
  fileTarget?: { fileHandle?: FileSystemFileHandle; electronPath?: string; fileName?: string },
): Promise<boolean> {
  const appStore = useAppStore.getState();
  try {
    const { manifest } = await openProjectZip<ProjectManifestBase>(blob, expectedType);
    if (manifest.projectType === 'map2d') {
      const info = await deserializeMap2dProject(blob);
      if (fileTarget) setActiveFileTarget('map2d', fileTarget);
      await putSavedProject({
        id: info.projectId,
        projectType: 'map2d',
        name: info.projectName,
        blob,
        updatedAt: new Date().toISOString(),
        width: info.width,
        height: info.height,
        fileName: fileTarget?.fileName,
        fileHandle: fileTarget?.fileHandle,
      });
      appStore.addOrTouchRecentProject({
        id: info.projectId,
        name: info.projectName,
        projectType: 'map2d',
        width: info.width,
        height: info.height,
      });
      appStore.setActiveView('map2d');
      appStore.showToast(translate('project.openedNotice', { name: info.projectName }));
      return true;
    }

    const info = await deserializeLevel3dProject(blob);
    if (fileTarget) setActiveFileTarget('level3d', fileTarget);
    await putSavedProject({
      id: info.projectId,
      projectType: 'level3d',
      name: info.projectName,
      blob,
      updatedAt: new Date().toISOString(),
      fileName: fileTarget?.fileName,
      fileHandle: fileTarget?.fileHandle,
    });
    appStore.addOrTouchRecentProject({
      id: info.projectId,
      name: info.projectName,
      projectType: 'level3d',
    });
    appStore.setActiveView('level3d');
    appStore.showToast(translate('project.openedNotice', { name: info.projectName }));
    return true;
  } catch (error) {
    if (error instanceof ProjectArchiveError) {
      if (error.code === 'unsupported-version') {
        appStore.showToast(translate('project.errorUnsupportedVersion'));
      } else if (error.code === 'wrong-type') {
        appStore.showToast(translate('project.errorWrongType'));
      } else {
        appStore.showToast(translate('project.errorCorruptArchive'));
      }
    } else {
      appStore.showToast(translate('project.errorCorruptArchive'));
    }
    return false;
  }
}

export async function openProjectFromDisk(
  expectedType: ProjectType | undefined,
  translate: TranslateFn,
): Promise<boolean> {
  const extensions = expectedType === 'map2d' ? ['wb2d'] : expectedType === 'level3d' ? ['wb3d'] : ['wb2d', 'wb3d'];
  const picked = await pickProjectFile({ acceptExtensions: extensions, description: 'WorldBuilder Project' });
  if (picked.status === 'cancelled' || !picked.blob) return false;
  return loadProjectBlob(picked.blob, expectedType, translate, {
    fileHandle: picked.fileHandle,
    electronPath: picked.electronPath,
    fileName: picked.fileName,
  });
}

export async function openRecentProjectFromDb(
  recent: RecentProject,
  translate: TranslateFn,
): Promise<boolean> {
  const record = await getSavedProject(recent.id);
  if (record) {
    let blobToOpen = record.blob;
    let fileName = record.fileName;
    if (record.fileHandle) {
      const fresh = await readFromStoredHandle(record.fileHandle);
      if (fresh) {
        blobToOpen = fresh.blob;
        fileName = fresh.fileName;
      }
    }
    return loadProjectBlob(blobToOpen, recent.projectType, translate, {
      fileHandle: record.fileHandle,
      fileName,
    });
  }

  // Fallback for legacy unsaved Recent entries created before first save
  const appStore = useAppStore.getState();
  if (recent.projectType === 'map2d') {
    useMap2dStore.getState().initNewProject(recent.name, recent.width ?? 1920, recent.height ?? 1080, recent.id);
    appStore.setActiveView('map2d');
  } else {
    useLevel3dStore.getState().initNewProject(recent.name, recent.id);
    appStore.setActiveView('level3d');
  }
  return true;
}

export async function runAutoSaveTick(): Promise<void> {
  const view = useAppStore.getState().activeView;
  if (view === 'map2d' && useMap2dStore.getState().isDirty) {
    const p = await serializeMap2dProject();
    await putAutoSaveDraft({
      projectType: 'map2d',
      projectId: p.projectId,
      name: p.projectName,
      blob: p.blob,
      savedAt: new Date().toISOString(),
      width: p.width,
      height: p.height,
    });
  } else if (view === 'level3d' && useLevel3dStore.getState().isDirty) {
    const p = await serializeLevel3dProject();
    await putAutoSaveDraft({
      projectType: 'level3d',
      projectId: p.projectId,
      name: p.projectName,
      blob: p.blob,
      savedAt: new Date().toISOString(),
    });
  }
}

export async function restoreAutoSaveDraft(
  projectType: ProjectType,
  translate: TranslateFn,
): Promise<boolean> {
  const draft = await getAutoSaveDraft(projectType);
  if (!draft) return false;
  const ok = await loadProjectBlob(draft.blob, projectType, translate);
  if (ok) await clearAutoSaveDraft(projectType);
  return ok;
}

import { serializeMap2dProject } from '../features/map2d/project/map2dProjectIO';
import { useMap2dStore } from '../features/map2d/store/useMap2dStore';
import { useLevel3dStore } from '../features/level3d/store/useLevel3dStore';
import type { Map2dTo3dPayload } from '../shared/bridge/mapTo3dBridgeTypes';
import { clearActiveFileTarget } from '../shared/storage/fileSystemAccess';
import { putAutoSaveDraft } from '../shared/storage/projectDb';
import { useAppStore } from '../shared/store/useAppStore';

export async function backupMap2dDraftBeforeBridge(): Promise<void> {
  if (!useMap2dStore.getState().isDirty) return;
  try {
    const serialized = await serializeMap2dProject();
    await putAutoSaveDraft({
      projectType: 'map2d',
      projectId: serialized.projectId,
      name: serialized.projectName,
      blob: serialized.blob,
      savedAt: new Date().toISOString(),
      width: serialized.width,
      height: serialized.height,
    });
  } catch {
    // Preserve navigation flow even if IndexedDB quota is exceeded
  }
}

export function start3dProjectFromBridge(payload: Map2dTo3dPayload): string {
  const baseName = payload.sourceProjectName.trim() || 'Untitled Map';
  const projectName = `${baseName} (3D)`;
  clearActiveFileTarget('level3d');
  useLevel3dStore.getState().initNewProject(projectName);
  useAppStore.getState().addOrTouchRecentProject({
    id: useLevel3dStore.getState().projectId,
    name: projectName,
    projectType: 'level3d',
  });
  return projectName;
}

import type { ProjectType } from '../types/app';
import { getElectronApi } from './electronBridge';

interface FileHandleExtended extends FileSystemFileHandle {
  queryPermission?: (descriptor?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (descriptor?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>;
}

type WindowWithPickers = Window & {
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: Array<{ description: string; accept: Record<string, string[]> }>;
  }) => Promise<FileHandleExtended>;
  showOpenFilePicker?: (options?: {
    multiple?: boolean;
    types?: Array<{ description: string; accept: Record<string, string[]> }>;
  }) => Promise<FileHandleExtended[]>;
};

export interface ActiveFileTarget {
  fileHandle?: FileSystemFileHandle;
  electronPath?: string;
  fileName?: string;
}

const activeTargets = new Map<ProjectType, ActiveFileTarget>();

export function setActiveFileTarget(projectType: ProjectType, target: ActiveFileTarget | null): void {
  if (!target) activeTargets.delete(projectType);
  else activeTargets.set(projectType, target);
}

export function getActiveFileTarget(projectType: ProjectType): ActiveFileTarget | null {
  return activeTargets.get(projectType) ?? null;
}

export function clearActiveFileTarget(projectType: ProjectType): void {
  activeTargets.delete(projectType);
}

function downloadBlobFallback(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface SaveProjectResult {
  status: 'saved' | 'cancelled';
  fileName?: string;
  fileHandle?: FileSystemFileHandle;
  electronPath?: string;
}

export async function acquireSaveFileHandle(options: {
  projectType: ProjectType;
  suggestedName: string;
  extension: string;
  description: string;
  forceSaveAs: boolean;
}): Promise<{ status: 'ready'; fileHandle?: FileSystemFileHandle; fileName?: string; useFallback?: boolean } | { status: 'cancelled' }> {
  const { projectType, suggestedName, extension, description, forceSaveAs } = options;
  const fullName = suggestedName.toLowerCase().endsWith(`.${extension}`)
    ? suggestedName
    : `${suggestedName}.${extension}`;
  const current = activeTargets.get(projectType);

  if (getElectronApi()) {
    return { status: 'ready', fileName: fullName };
  }

  if (!forceSaveAs && current?.fileHandle) {
    return { status: 'ready', fileHandle: current.fileHandle, fileName: current.fileName ?? fullName };
  }

  const savePicker = (window as WindowWithPickers).showSaveFilePicker;
  if (typeof savePicker === 'function') {
    const startedAt = performance.now();
    try {
      const handle = await savePicker({
        suggestedName: fullName,
        types: [{ description, accept: { 'application/octet-stream': [`.${extension}`] } }],
      });
      setActiveFileTarget(projectType, { fileHandle: handle, fileName: handle.name });
      return { status: 'ready', fileHandle: handle, fileName: handle.name };
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError' && performance.now() - startedAt > 120) {
        return { status: 'cancelled' };
      }
      return { status: 'ready', fileName: fullName, useFallback: true };
    }
  }

  return { status: 'ready', fileName: fullName, useFallback: true };
}

export async function saveProjectBlob(options: {
  projectType: ProjectType;
  blob: Blob;
  suggestedName: string;
  extension: string;
  description: string;
  forceSaveAs: boolean;
  preacquiredHandle?: FileSystemFileHandle;
  preacquiredName?: string;
}): Promise<SaveProjectResult> {
  const { projectType, blob, suggestedName, extension, description, forceSaveAs, preacquiredHandle, preacquiredName } = options;
  const fullName = preacquiredName ?? (suggestedName.toLowerCase().endsWith(`.${extension}`)
    ? suggestedName
    : `${suggestedName}.${extension}`);
  const current = activeTargets.get(projectType);

  const electronApi = getElectronApi();
  if (electronApi) {
    const buffer = await blob.arrayBuffer();
    const res = await electronApi.saveFile({
      data: buffer,
      suggestedName: fullName,
      extension,
      description,
      existingPath: forceSaveAs ? null : current?.electronPath,
      forceSaveAs,
    });
    if (!res) return { status: 'cancelled' };
    setActiveFileTarget(projectType, { electronPath: res.filePath, fileName: res.fileName });
    return { status: 'saved', fileName: res.fileName, electronPath: res.filePath };
  }

  const targetHandle = preacquiredHandle ?? (!forceSaveAs ? current?.fileHandle : undefined);
  if (targetHandle) {
    try {
      const handle = targetHandle as FileHandleExtended;
      let granted = true;
      if (handle.queryPermission) {
        const perm = await handle.queryPermission({ mode: 'readwrite' });
        if (perm !== 'granted' && handle.requestPermission) {
          granted = (await handle.requestPermission({ mode: 'readwrite' })) === 'granted';
        }
      }
      if (granted) {
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        setActiveFileTarget(projectType, { fileHandle: handle, fileName: handle.name });
        return { status: 'saved', fileName: handle.name, fileHandle: handle };
      }
    } catch {
      // Fall through to download fallback
    }
  }

  downloadBlobFallback(blob, fullName);
  setActiveFileTarget(projectType, { fileName: fullName });
  return { status: 'saved', fileName: fullName };
}

export interface PickProjectFileResult {
  status: 'picked' | 'cancelled';
  fileName?: string;
  blob?: Blob;
  fileHandle?: FileSystemFileHandle;
  electronPath?: string;
}

function pickWithFileInput(acceptExtensions: readonly string[]): Promise<PickProjectFileResult> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = acceptExtensions.map((ext) => `.${ext}`).join(',');
    input.style.position = 'fixed';
    input.style.left = '-9999px';
    input.style.width = '1px';
    input.style.height = '1px';
    input.style.opacity = '0';
    document.body.appendChild(input);
    let settled = false;
    const finish = (result: PickProjectFileResult) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(result);
    };
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) finish({ status: 'cancelled' });
      else finish({ status: 'picked', fileName: file.name, blob: file });
    });
    input.addEventListener('cancel', () => finish({ status: 'cancelled' }));
    input.click();
  });
}

export async function pickProjectFile(options: {
  acceptExtensions: readonly string[];
  description: string;
}): Promise<PickProjectFileResult> {
  const { acceptExtensions, description } = options;

  const electronApi = getElectronApi();
  if (electronApi) {
    const res = await electronApi.openFile({
      extensions: [...acceptExtensions],
      description,
    });
    if (!res) return { status: 'cancelled' };
    return {
      status: 'picked',
      fileName: res.fileName,
      blob: new Blob([res.data]),
      electronPath: res.filePath,
    };
  }

  const openPicker = (window as WindowWithPickers).showOpenFilePicker;
  if (typeof openPicker === 'function') {
    const startedAt = performance.now();
    try {
      const [handle] = await openPicker({
        multiple: false,
        types: [
          {
            description,
            accept: { 'application/octet-stream': acceptExtensions.map((ext) => `.${ext}`) },
          },
        ],
      });
      if (!handle) return { status: 'cancelled' };
      const file = await handle.getFile();
      return { status: 'picked', fileName: file.name, blob: file, fileHandle: handle };
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError' && performance.now() - startedAt > 120) {
        return { status: 'cancelled' };
      }
      // Fall through to input fallback when picker is blocked/auto-aborted without a dialog
    }
  }

  return pickWithFileInput(acceptExtensions);
}

export async function readFromStoredHandle(
  handle: FileSystemFileHandle,
): Promise<{ blob: Blob; fileName: string } | null> {
  try {
    const ext = handle as FileHandleExtended;
    if (ext.queryPermission) {
      const perm = await ext.queryPermission({ mode: 'read' });
      if (perm !== 'granted') return null;
    }
    const file = await handle.getFile();
    return { blob: file, fileName: file.name };
  } catch {
    return null;
  }
}

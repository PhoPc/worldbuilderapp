import { invoke } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { open, save } from '@tauri-apps/plugin-dialog';

export interface DesktopOpenFileResult {
  filePath: string;
  fileName: string;
  data: ArrayBuffer;
}

export interface DesktopSaveFileResult {
  filePath: string;
  fileName: string;
}

export interface DesktopAPI {
  isDesktop: true;
  minimizeWindow: () => Promise<void>;
  toggleMaximizeWindow: () => Promise<boolean>;
  closeWindow: () => Promise<void>;
  forceCloseWindow: () => Promise<void>;
  onWindowCloseRequested: (callback: () => void) => () => void;
  isWindowMaximized: () => Promise<boolean>;
  pickDirectory: () => Promise<string | null>;
  takeStartupProjectPath: () => Promise<string | null>;
  readFileAtPath: (filePath: string) => Promise<DesktopOpenFileResult>;
  openFile: (options: {
    extensions: string[];
    description: string;
  }) => Promise<DesktopOpenFileResult | null>;
  saveFile: (options: {
    data: ArrayBuffer;
    suggestedName: string;
    extension: string;
    description: string;
    existingPath?: string | null;
    forceSaveAs?: boolean;
  }) => Promise<DesktopSaveFileResult | null>;
  writeFileAtPath: (filePath: string, data: ArrayBuffer | Uint8Array) => Promise<void>;
}

function extractFileName(filePath: string, fallback = ''): string {
  const parts = filePath.split(/[\\/]/);
  return parts[parts.length - 1] || fallback || filePath;
}

function ensureExtension(filePath: string, extension: string): string {
  const cleanExt = extension.replace(/^\./, '').toLowerCase();
  if (!cleanExt || filePath.toLowerCase().endsWith(`.${cleanExt}`)) return filePath;
  return `${filePath}.${cleanExt}`;
}

export function isTauriDesktop(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

const tauriDesktopApi: DesktopAPI = {
  isDesktop: true,
  async minimizeWindow() {
    await getCurrentWindow().minimize();
  },
  async toggleMaximizeWindow() {
    const win = getCurrentWindow();
    await win.toggleMaximize();
    return win.isMaximized();
  },
  async closeWindow() {
    await getCurrentWindow().close();
  },
  async forceCloseWindow() {
    await getCurrentWindow().destroy();
  },
  onWindowCloseRequested(callback) {
    let unlisten: (() => void) | null = null;
    let disposed = false;
    void getCurrentWindow()
      .onCloseRequested((event) => {
        event.preventDefault();
        callback();
      })
      .then((fn) => {
        if (disposed) fn();
        else unlisten = fn;
      });
    return () => {
      disposed = true;
      unlisten?.();
    };
  },
  async isWindowMaximized() {
    return getCurrentWindow().isMaximized();
  },
  async pickDirectory() {
    const picked = await open({ directory: true, multiple: false });
    return typeof picked === 'string' && picked.length > 0 ? picked : null;
  },
  async takeStartupProjectPath() {
    try {
      const result = await invoke<string | null>('take_startup_project_path');
      return typeof result === 'string' && result.trim().length > 0 ? result : null;
    } catch {
      return null;
    }
  },
  async readFileAtPath(filePath) {
    const data = await invoke<ArrayBuffer>('read_validated_file', { path: filePath });
    return {
      filePath,
      fileName: extractFileName(filePath),
      data,
    };
  },
  async openFile({ extensions, description }) {
    const selected = await open({
      multiple: false,
      directory: false,
      filters: [{ name: description, extensions }],
    });
    if (typeof selected !== 'string' || !selected) return null;
    const data = await invoke<ArrayBuffer>('read_validated_file', { path: selected });
    return {
      filePath: selected,
      fileName: extractFileName(selected),
      data,
    };
  },
  async saveFile({ data, suggestedName, extension, description, existingPath, forceSaveAs }) {
    let targetPath: string | null = !forceSaveAs && existingPath ? existingPath : null;
    if (!targetPath) {
      const chosen = await save({
        defaultPath: suggestedName,
        filters: [{ name: description, extensions: [extension] }],
      });
      if (!chosen) return null;
      targetPath = ensureExtension(chosen, extension);
    }
    await invoke<number>('write_validated_file', new Uint8Array(data), {
      headers: {
        'x-file-path': encodeURIComponent(targetPath),
      },
    });
    return {
      filePath: targetPath,
      fileName: extractFileName(targetPath, suggestedName),
    };
  },
  async writeFileAtPath(filePath, data) {
    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
    await invoke<number>('write_validated_file', bytes, {
      headers: {
        'x-file-path': encodeURIComponent(filePath),
      },
    });
  },
};

export function getDesktopApi(): DesktopAPI | null {
  return isTauriDesktop() ? tauriDesktopApi : null;
}

export function isDesktopApp(): boolean {
  return isTauriDesktop();
}

export interface ElectronOpenFileResult {
  filePath: string;
  fileName: string;
  data: ArrayBuffer;
}

export interface ElectronSaveFileResult {
  filePath: string;
  fileName: string;
}

export interface ElectronAPI {
  isDesktop: true;
  minimizeWindow: () => Promise<void>;
  toggleMaximizeWindow: () => Promise<boolean>;
  closeWindow: () => Promise<void>;
  forceCloseWindow: () => Promise<void>;
  onWindowCloseRequested: (callback: () => void) => () => void;
  isWindowMaximized: () => Promise<boolean>;
  pickDirectory: () => Promise<string | null>;
  openFile: (options: {
    extensions: string[];
    description: string;
  }) => Promise<ElectronOpenFileResult | null>;
  saveFile: (options: {
    data: ArrayBuffer;
    suggestedName: string;
    extension: string;
    description: string;
    existingPath?: string | null;
    forceSaveAs?: boolean;
  }) => Promise<ElectronSaveFileResult | null>;
}

type WindowWithElectron = Window & {
  electronAPI?: ElectronAPI;
};

export function getElectronApi(): ElectronAPI | null {
  const api = (window as WindowWithElectron).electronAPI;
  return api?.isDesktop ? api : null;
}

export function isElectronDesktop(): boolean {
  return getElectronApi() !== null;
}

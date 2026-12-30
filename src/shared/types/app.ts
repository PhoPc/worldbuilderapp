export type WorkspaceView = 'hub' | 'map2d' | 'level3d';

export type ThemeMode = 'light' | 'dark';

export type LanguageCode = 'en' | 'tr';

export type ProjectType = 'map2d' | 'level3d';

export type AutoSaveInterval = 0 | 1 | 5 | 10 | 15;

export interface RecentProject {
  id: string;
  name: string;
  projectType: ProjectType;
  updatedAt: string;
  width?: number;
  height?: number;
}

export interface ResolutionPreset {
  id: string;
  width: number;
  height: number;
  ratioLabel: string;
  isCustom: boolean;
}

export interface AppPreferences {
  theme: ThemeMode;
  language: LanguageCode;
  default2dFolder: string;
  default3dFolder: string;
  autoSaveMinutes: AutoSaveInterval;
  undoLimit: number;
}

export interface ToastMessage {
  id: string;
  text: string;
}

export interface New2dMapPayload {
  name: string;
  width: number;
  height: number;
}

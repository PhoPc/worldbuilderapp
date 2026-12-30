import type {
  AppPreferences,
  AutoSaveInterval,
  LanguageCode,
  ProjectType,
  RecentProject,
  ResolutionPreset,
  ThemeMode,
} from '../types/app';

const STORAGE_KEYS = {
  preferences: 'wb.preferences.v1',
  recentProjects: 'wb.recentProjects.v1',
  customPresets: 'wb.customPresets.v1',
} as const;

const VALID_AUTO_SAVE: readonly AutoSaveInterval[] = [0, 1, 5, 10, 15];

export const DEFAULT_PREFERENCES: AppPreferences = {
  theme: 'light',
  language: 'en',
  default2dFolder: 'Documents/WorldBuilder/2D',
  default3dFolder: 'Documents/WorldBuilder/3D',
  autoSaveMinutes: 5,
  undoLimit: 50,
};

export function computeAspectRatioLabel(width: number, height: number): string {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  let a = w;
  let b = h;
  while (b !== 0) {
    const temp = b;
    b = a % b;
    a = temp;
  }
  const divisor = a || 1;
  const rw = w / divisor;
  const rh = h / divisor;
  if (rw <= 32 && rh <= 32) {
    return `${rw}:${rh}`;
  }
  return `${(w / h).toFixed(2)}:1`;
}

export const BUILT_IN_PRESETS: readonly ResolutionPreset[] = [
  { id: 'preset-1920x1080', width: 1920, height: 1080, ratioLabel: '16:9', isCustom: false },
  { id: 'preset-2048x2048', width: 2048, height: 2048, ratioLabel: '1:1', isCustom: false },
  { id: 'preset-4096x2048', width: 4096, height: 2048, ratioLabel: '2:1', isCustom: false },
  { id: 'preset-2560x1440', width: 2560, height: 1440, ratioLabel: '16:9', isCustom: false },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'light' || value === 'dark';
}

function isLanguageCode(value: unknown): value is LanguageCode {
  return value === 'en' || value === 'tr';
}

function isProjectType(value: unknown): value is ProjectType {
  return value === 'map2d' || value === 'level3d';
}

function isAutoSaveInterval(value: unknown): value is AutoSaveInterval {
  return typeof value === 'number' && VALID_AUTO_SAVE.includes(value as AutoSaveInterval);
}

function readJson(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage quota or privacy mode; ignore safely
  }
}

export function loadPreferences(): AppPreferences {
  const raw = readJson(STORAGE_KEYS.preferences);
  if (!isRecord(raw)) return { ...DEFAULT_PREFERENCES };

  return {
    theme: isThemeMode(raw.theme) ? raw.theme : DEFAULT_PREFERENCES.theme,
    language: isLanguageCode(raw.language) ? raw.language : DEFAULT_PREFERENCES.language,
    default2dFolder:
      typeof raw.default2dFolder === 'string' && raw.default2dFolder.trim()
        ? raw.default2dFolder
        : DEFAULT_PREFERENCES.default2dFolder,
    default3dFolder:
      typeof raw.default3dFolder === 'string' && raw.default3dFolder.trim()
        ? raw.default3dFolder
        : DEFAULT_PREFERENCES.default3dFolder,
    autoSaveMinutes: isAutoSaveInterval(raw.autoSaveMinutes)
      ? raw.autoSaveMinutes
      : DEFAULT_PREFERENCES.autoSaveMinutes,
    undoLimit:
      typeof raw.undoLimit === 'number' && Number.isFinite(raw.undoLimit)
        ? Math.min(500, Math.max(50, Math.round(raw.undoLimit)))
        : DEFAULT_PREFERENCES.undoLimit,
  };
}

export function savePreferences(preferences: AppPreferences): void {
  writeJson(STORAGE_KEYS.preferences, preferences);
}

export function loadCustomPresets(): ResolutionPreset[] {
  const raw = readJson(STORAGE_KEYS.customPresets);
  if (!Array.isArray(raw)) return [];

  const result: ResolutionPreset[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const width = item.width;
    const height = item.height;
    const id = item.id;
    if (
      typeof id === 'string' &&
      typeof width === 'number' &&
      typeof height === 'number' &&
      Number.isFinite(width) &&
      Number.isFinite(height) &&
      width >= 64 &&
      height >= 64
    ) {
      result.push({
        id,
        width: Math.round(width),
        height: Math.round(height),
        ratioLabel:
          typeof item.ratioLabel === 'string' && item.ratioLabel
            ? item.ratioLabel
            : computeAspectRatioLabel(width, height),
        isCustom: true,
      });
    }
  }
  return result;
}

export function saveCustomPresets(presets: ResolutionPreset[]): void {
  writeJson(
    STORAGE_KEYS.customPresets,
    presets.filter((preset) => preset.isCustom),
  );
}

export function loadRecentProjects(): RecentProject[] {
  const raw = readJson(STORAGE_KEYS.recentProjects);
  if (!Array.isArray(raw)) return [];

  const result: RecentProject[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    if (
      typeof item.id === 'string' &&
      typeof item.name === 'string' &&
      isProjectType(item.projectType) &&
      typeof item.updatedAt === 'string'
    ) {
      const entry: RecentProject = {
        id: item.id,
        name: item.name,
        projectType: item.projectType,
        updatedAt: item.updatedAt,
      };
      if (typeof item.width === 'number' && Number.isFinite(item.width)) {
        entry.width = Math.round(item.width);
      }
      if (typeof item.height === 'number' && Number.isFinite(item.height)) {
        entry.height = Math.round(item.height);
      }
      result.push(entry);
    }
  }
  return result;
}

export function saveRecentProjects(projects: RecentProject[]): void {
  writeJson(STORAGE_KEYS.recentProjects, projects);
}

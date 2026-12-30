import { create } from 'zustand';
import {
  DEFAULT_KEYBINDINGS,
  loadKeybindings,
  saveKeybindings,
  type KeybindingActionId,
  type KeybindingMap,
} from '../storage/keybindingsStorage';
import {
  BUILT_IN_PRESETS,
  computeAspectRatioLabel,
  loadCustomPresets,
  loadPreferences,
  loadRecentProjects,
  saveCustomPresets,
  savePreferences,
  saveRecentProjects,
} from '../storage/preferencesStorage';
import type {
  AppPreferences,
  AutoSaveInterval,
  LanguageCode,
  ProjectType,
  RecentProject,
  ResolutionPreset,
  ThemeMode,
  ToastMessage,
  WorkspaceView,
} from '../types/app';

const MAX_RECENT_PROJECTS = 15;
const MAX_TOASTS = 3;
const TOAST_DURATION_MS = 2800;

interface AppState {
  activeView: WorkspaceView;
  preferences: AppPreferences;
  keybindings: KeybindingMap;
  isCapturingKeybinding: boolean;
  leftPanelOpen: boolean;
  rightPanelOpen: boolean;
  recentProjects: RecentProject[];
  presets: ResolutionPreset[];
  isNew2dModalOpen: boolean;
  isSettingsModalOpen: boolean;
  settingsInitialTab: 'general' | 'keybindings';
  isAboutModalOpen: boolean;
  toasts: ToastMessage[];

  setActiveView: (view: WorkspaceView) => void;
  setTheme: (theme: ThemeMode) => void;
  setLanguage: (language: LanguageCode) => void;
  setDefault2dFolder: (folder: string) => void;
  setDefault3dFolder: (folder: string) => void;
  setAutoSaveMinutes: (minutes: AutoSaveInterval) => void;
  setUndoLimit: (limit: number) => void;

  setKeybinding: (action: KeybindingActionId, combo: string) => void;
  resetKeybindings: () => void;
  setIsCapturingKeybinding: (capturing: boolean) => void;

  toggleLeftPanel: () => void;
  toggleRightPanel: () => void;
  toggleAllPanels: () => void;

  addCustomPreset: (width: number, height: number) => {
    ok: boolean;
    reason?: 'exists';
    preset?: ResolutionPreset;
  };
  removeCustomPreset: (id: string) => void;

  addOrTouchRecentProject: (input: {
    id?: string;
    name: string;
    projectType: ProjectType;
    width?: number;
    height?: number;
  }) => RecentProject;
  removeRecentProject: (id: string) => void;

  openNew2dModal: () => void;
  closeNew2dModal: () => void;
  openSettingsModal: (tab?: 'general' | 'keybindings') => void;
  closeSettingsModal: () => void;
  openAboutModal: () => void;
  closeAboutModal: () => void;

  showToast: (text: string) => void;
  dismissToast: (id: string) => void;
}

const toastTimers = new Map<string, number>();

function updatePreferences(
  current: AppPreferences,
  patch: Partial<AppPreferences>,
): AppPreferences {
  const next: AppPreferences = { ...current, ...patch };
  savePreferences(next);
  return next;
}

function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export const useAppStore = create<AppState>((set, get) => ({
  activeView: 'hub',
  preferences: loadPreferences(),
  keybindings: loadKeybindings(),
  isCapturingKeybinding: false,
  leftPanelOpen: true,
  rightPanelOpen: true,
  recentProjects: loadRecentProjects(),
  presets: [...BUILT_IN_PRESETS, ...loadCustomPresets()],
  isNew2dModalOpen: false,
  isSettingsModalOpen: false,
  settingsInitialTab: 'general',
  isAboutModalOpen: false,
  toasts: [],

  setActiveView: (view) => set({ activeView: view }),
  setTheme: (theme) => set((s) => ({ preferences: updatePreferences(s.preferences, { theme }) })),
  setLanguage: (language) => set((s) => ({ preferences: updatePreferences(s.preferences, { language }) })),
  setDefault2dFolder: (default2dFolder) => set((s) => ({ preferences: updatePreferences(s.preferences, { default2dFolder }) })),
  setDefault3dFolder: (default3dFolder) => set((s) => ({ preferences: updatePreferences(s.preferences, { default3dFolder }) })),
  setAutoSaveMinutes: (autoSaveMinutes) => set((s) => ({ preferences: updatePreferences(s.preferences, { autoSaveMinutes }) })),
  setUndoLimit: (limit) =>
    set((s) => ({
      preferences: updatePreferences(s.preferences, { undoLimit: Math.min(500, Math.max(50, Math.round(limit))) }),
    })),

  setKeybinding: (action, combo) =>
    set((s) => {
      const next = { ...s.keybindings, [action]: combo };
      saveKeybindings(next);
      return { keybindings: next };
    }),

  resetKeybindings: () => {
    const next = { ...DEFAULT_KEYBINDINGS };
    saveKeybindings(next);
    set({ keybindings: next });
  },

  setIsCapturingKeybinding: (isCapturingKeybinding) => set({ isCapturingKeybinding }),

  toggleLeftPanel: () => set((s) => ({ leftPanelOpen: !s.leftPanelOpen })),
  toggleRightPanel: () => set((s) => ({ rightPanelOpen: !s.rightPanelOpen })),
  toggleAllPanels: () =>
    set((s) => {
      const next = !(s.leftPanelOpen || s.rightPanelOpen);
      return { leftPanelOpen: next, rightPanelOpen: next };
    }),

  addCustomPreset: (rawWidth, rawHeight) => {
    const width = Math.round(rawWidth);
    const height = Math.round(rawHeight);
    if (get().presets.some((p) => p.width === width && p.height === height)) {
      return { ok: false, reason: 'exists' };
    }
    const preset: ResolutionPreset = {
      id: createId('custom-preset'),
      width,
      height,
      ratioLabel: computeAspectRatioLabel(width, height),
      isCustom: true,
    };
    const next = [...get().presets, preset];
    saveCustomPresets(next);
    set({ presets: next });
    return { ok: true, preset };
  },

  removeCustomPreset: (id) =>
    set((s) => {
      const next = s.presets.filter((p) => !(p.isCustom && p.id === id));
      saveCustomPresets(next);
      return { presets: next };
    }),

  addOrTouchRecentProject: (input) => {
    const entry: RecentProject = {
      id: input.id ?? createId(input.projectType),
      name: input.name.trim() || input.projectType.toUpperCase(),
      projectType: input.projectType,
      updatedAt: new Date().toISOString(),
    };
    if (input.width !== undefined) entry.width = input.width;
    if (input.height !== undefined) entry.height = input.height;

    const current = get().recentProjects.filter(
      (i) => i.id !== entry.id && !(i.projectType === entry.projectType && i.name === entry.name),
    );
    const next = [entry, ...current].slice(0, MAX_RECENT_PROJECTS);
    saveRecentProjects(next);
    set({ recentProjects: next });
    return entry;
  },

  removeRecentProject: (id) =>
    set((s) => {
      const next = s.recentProjects.filter((i) => i.id !== id);
      saveRecentProjects(next);
      return { recentProjects: next };
    }),

  openNew2dModal: () => set({ isNew2dModalOpen: true }),
  closeNew2dModal: () => set({ isNew2dModalOpen: false }),
  openSettingsModal: (tab = 'general') => set({ isSettingsModalOpen: true, settingsInitialTab: tab }),
  closeSettingsModal: () => set({ isSettingsModalOpen: false }),
  openAboutModal: () => set({ isAboutModalOpen: true }),
  closeAboutModal: () => set({ isAboutModalOpen: false }),

  showToast: (text) => {
    const existing = get().toasts.find((item) => item.text === text);
    if (existing) {
      const oldTimer = toastTimers.get(existing.id);
      if (oldTimer !== undefined) window.clearTimeout(oldTimer);
      toastTimers.set(existing.id, window.setTimeout(() => get().dismissToast(existing.id), TOAST_DURATION_MS));
      return;
    }
    const id = createId('toast');
    set({ toasts: [...get().toasts, { id, text }].slice(-MAX_TOASTS) });
    toastTimers.set(id, window.setTimeout(() => get().dismissToast(id), TOAST_DURATION_MS));
  },

  dismissToast: (id) => {
    const timer = toastTimers.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      toastTimers.delete(id);
    }
    set((s) => ({ toasts: s.toasts.filter((i) => i.id !== id) }));
  },
}));

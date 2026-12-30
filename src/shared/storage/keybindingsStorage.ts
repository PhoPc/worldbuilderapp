export type KeybindingScope = 'common' | 'map2d' | 'level3d';

export type KeybindingActionId =
  | 'undo'
  | 'redo'
  | 'save'
  | 'saveAs'
  | 'toggleLeftPanel'
  | 'toggleRightPanel'
  | 'toggleAllPanels'
  | 'map2dBrush'
  | 'map2dMorph'
  | 'map2dEraser'
  | 'map2dFill'
  | 'map2dStamp'
  | 'map2dWrite'
  | 'map2dFit'
  | 'level3dSelect'
  | 'level3dMove'
  | 'level3dRotate'
  | 'level3dScale'
  | 'level3dMorph'
  | 'level3dDuplicate'
  | 'level3dDelete'
  | 'level3dFocus';

export type KeybindingMap = Record<KeybindingActionId, string>;

export interface KeybindingMeta {
  id: KeybindingActionId;
  scope: KeybindingScope;
  labelKey: string;
}

export const KEYBINDING_META: ReadonlyArray<KeybindingMeta> = [
  { id: 'undo', scope: 'common', labelKey: 'keybindings.undo' },
  { id: 'redo', scope: 'common', labelKey: 'keybindings.redo' },
  { id: 'save', scope: 'common', labelKey: 'keybindings.save' },
  { id: 'saveAs', scope: 'common', labelKey: 'keybindings.saveAs' },
  { id: 'toggleLeftPanel', scope: 'common', labelKey: 'keybindings.toggleLeftPanel' },
  { id: 'toggleRightPanel', scope: 'common', labelKey: 'keybindings.toggleRightPanel' },
  { id: 'toggleAllPanels', scope: 'common', labelKey: 'keybindings.toggleAllPanels' },
  { id: 'map2dBrush', scope: 'map2d', labelKey: 'keybindings.map2dBrush' },
  { id: 'map2dMorph', scope: 'map2d', labelKey: 'keybindings.map2dMorph' },
  { id: 'map2dEraser', scope: 'map2d', labelKey: 'keybindings.map2dEraser' },
  { id: 'map2dFill', scope: 'map2d', labelKey: 'keybindings.map2dFill' },
  { id: 'map2dStamp', scope: 'map2d', labelKey: 'keybindings.map2dStamp' },
  { id: 'map2dWrite', scope: 'map2d', labelKey: 'keybindings.map2dWrite' },
  { id: 'map2dFit', scope: 'map2d', labelKey: 'keybindings.map2dFit' },
  { id: 'level3dSelect', scope: 'level3d', labelKey: 'keybindings.level3dSelect' },
  { id: 'level3dMove', scope: 'level3d', labelKey: 'keybindings.level3dMove' },
  { id: 'level3dRotate', scope: 'level3d', labelKey: 'keybindings.level3dRotate' },
  { id: 'level3dScale', scope: 'level3d', labelKey: 'keybindings.level3dScale' },
  { id: 'level3dMorph', scope: 'level3d', labelKey: 'keybindings.level3dMorph' },
  { id: 'level3dDuplicate', scope: 'level3d', labelKey: 'keybindings.level3dDuplicate' },
  { id: 'level3dDelete', scope: 'level3d', labelKey: 'keybindings.level3dDelete' },
  { id: 'level3dFocus', scope: 'level3d', labelKey: 'keybindings.level3dFocus' },
];

export const DEFAULT_KEYBINDINGS: KeybindingMap = {
  undo: 'Ctrl+Z',
  redo: 'Ctrl+Y',
  save: 'Ctrl+S',
  saveAs: 'Ctrl+Shift+S',
  toggleLeftPanel: '[',
  toggleRightPanel: ']',
  toggleAllPanels: '\\',
  map2dBrush: 'B',
  map2dMorph: 'M',
  map2dEraser: 'E',
  map2dFill: 'G',
  map2dStamp: 'S',
  map2dWrite: 'T',
  map2dFit: 'Ctrl+0',
  level3dSelect: 'Q',
  level3dMove: 'W',
  level3dRotate: 'E',
  level3dScale: 'R',
  level3dMorph: 'M',
  level3dDuplicate: 'Ctrl+D',
  level3dDelete: 'Delete',
  level3dFocus: 'F',
};

const STORAGE_KEY = 'wb.keybindings.v1';

export function loadKeybindings(): KeybindingMap {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_KEYBINDINGS };
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null) return { ...DEFAULT_KEYBINDINGS };
    const record = parsed as Record<string, unknown>;
    const next: KeybindingMap = { ...DEFAULT_KEYBINDINGS };
    for (const meta of KEYBINDING_META) {
      const value = record[meta.id];
      if (typeof value === 'string' && value.trim()) {
        next[meta.id] = value.trim();
      }
    }
    return next;
  } catch {
    return { ...DEFAULT_KEYBINDINGS };
  }
}

export function saveKeybindings(bindings: KeybindingMap): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(bindings));
  } catch {
    // Ignore storage quota errors
  }
}

function normalizeKeyLabel(key: string): string | null {
  if (key === 'Control' || key === 'Shift' || key === 'Alt' || key === 'Meta') return null;
  if (key === ' ') return 'Space';
  if (key.length === 1) return key.toUpperCase();
  if (key === 'Esc') return 'Escape';
  return key;
}

export function formatKeyboardEvent(event: KeyboardEvent): string | null {
  const key = normalizeKeyLabel(event.key);
  if (!key) return null;
  const parts: string[] = [];
  if (event.ctrlKey || event.metaKey) parts.push('Ctrl');
  if (event.shiftKey) parts.push('Shift');
  if (event.altKey) parts.push('Alt');
  parts.push(key);
  return parts.join('+');
}

export function eventMatchesBinding(event: KeyboardEvent, binding: string): boolean {
  const normalized = binding.trim();
  if (!normalized) return false;
  const combo = formatKeyboardEvent(event);
  if (!combo) return false;
  return combo.toLowerCase() === normalized.toLowerCase();
}

export function findKeybindingConflicts(bindings: KeybindingMap): Set<KeybindingActionId> {
  const conflicts = new Set<KeybindingActionId>();
  for (let i = 0; i < KEYBINDING_META.length; i += 1) {
    const a = KEYBINDING_META[i];
    if (!a) continue;
    const valA = bindings[a.id].trim().toLowerCase();
    if (!valA) continue;
    for (let j = i + 1; j < KEYBINDING_META.length; j += 1) {
      const b = KEYBINDING_META[j];
      if (!b) continue;
      const valB = bindings[b.id].trim().toLowerCase();
      if (valA !== valB) continue;
      const overlapsScope =
        a.scope === 'common' || b.scope === 'common' || a.scope === b.scope;
      if (overlapsScope) {
        conflicts.add(a.id);
        conflicts.add(b.id);
      }
    }
  }
  return conflicts;
}

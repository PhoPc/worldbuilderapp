import { useEffect, useState } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { useTranslation, type TranslationKey } from '../i18n';
import {
  findKeybindingConflicts,
  formatKeyboardEvent,
  KEYBINDING_META,
  type KeybindingActionId,
  type KeybindingScope,
} from '../storage/keybindingsStorage';
import { useAppStore } from '../store/useAppStore';

export function KeybindingsSection() {
  const { t } = useTranslation();
  const keybindings = useAppStore((state) => state.keybindings);
  const setKeybinding = useAppStore((state) => state.setKeybinding);
  const resetKeybindings = useAppStore((state) => state.resetKeybindings);
  const setIsCapturingKeybinding = useAppStore((state) => state.setIsCapturingKeybinding);

  const [capturingId, setCapturingId] = useState<KeybindingActionId | null>(null);
  const conflicts = findKeybindingConflicts(keybindings);

  useEffect(() => {
    setIsCapturingKeybinding(capturingId !== null);
    return () => setIsCapturingKeybinding(false);
  }, [capturingId, setIsCapturingKeybinding]);

  useEffect(() => {
    if (!capturingId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === 'Escape') {
        setCapturingId(null);
        return;
      }
      const combo = formatKeyboardEvent(event);
      if (!combo) return;
      setKeybinding(capturingId, combo);
      setCapturingId(null);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [capturingId, setKeybinding]);

  const groups: ReadonlyArray<{ scope: KeybindingScope; title: string }> = [
    { scope: 'common', title: t('keybindings.groupCommon') },
    { scope: 'map2d', title: t('keybindings.group2d') },
    { scope: 'level3d', title: t('keybindings.group3d') },
  ];

  return (
    <div className="space-y-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] text-muted">{t('keybindings.hint')}</p>
        <button
          type="button"
          onClick={() => {
            setCapturingId(null);
            resetKeybindings();
          }}
          className="inline-flex h-7 shrink-0 items-center gap-1 rounded border border-border-strong bg-surface px-2 text-[11px] font-medium text-foreground hover:bg-hover"
        >
          <RotateCcw className="h-3 w-3" />
          <span>{t('keybindings.resetDefaults')}</span>
        </button>
      </div>

      {conflicts.size > 0 && (
        <div className="flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-600 dark:text-amber-300">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>{t('keybindings.conflictWarning')}</span>
        </div>
      )}

      <div className="wb-scroll max-h-[340px] space-y-3 overflow-y-auto pr-1">
        {groups.map((group) => (
          <div key={group.scope} className="space-y-1.5">
            <h4 className="text-[10px] font-semibold tracking-wider text-muted uppercase">
              {group.title}
            </h4>
            <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
              {KEYBINDING_META.filter((m) => m.scope === group.scope).map((meta) => {
                const isCapturing = capturingId === meta.id;
                const hasConflict = conflicts.has(meta.id);
                return (
                  <div
                    key={meta.id}
                    className={`flex items-center justify-between gap-2 rounded-md border px-2 py-1.5 ${
                      hasConflict
                        ? 'border-amber-500/60 bg-amber-500/10'
                        : 'border-border bg-surface'
                    }`}
                  >
                    <span className="truncate text-[11px] text-foreground">
                      {t(meta.labelKey as TranslationKey)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCapturingId(isCapturing ? null : meta.id)}
                      className={`h-6 min-w-[74px] shrink-0 rounded border px-2 font-mono text-[10px] font-semibold whitespace-nowrap ${
                        isCapturing
                          ? 'border-accent bg-accent text-accent-foreground'
                          : 'border-border-strong bg-panel text-foreground hover:border-accent'
                      }`}
                    >
                      {isCapturing ? t('keybindings.pressKey') : keybindings[meta.id]}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

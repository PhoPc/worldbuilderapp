import { memo, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, Eye, EyeOff, Lock, Unlock } from 'lucide-react';
import { useTranslation } from '../../../shared/i18n';

interface OutlinerRowProps {
  label: string;
  icon: React.ReactNode;
  isSelected: boolean;
  isGroup?: boolean;
  collapsed?: boolean;
  indented?: boolean;
  isHidden: boolean;
  isEffectivelyHidden: boolean;
  isLocked: boolean;
  isEffectivelyLocked: boolean;
  badge?: string;
  onSelect: (additive: boolean) => void;
  onToggleCollapse?: () => void;
  onToggleHidden: () => void;
  onToggleLocked: () => void;
  onRename: (nextName: string) => void;
}

export const OutlinerRow = memo(function OutlinerRow({
  label,
  icon,
  isSelected,
  isGroup = false,
  collapsed = false,
  indented = false,
  isHidden,
  isEffectivelyHidden,
  isLocked,
  isEffectivelyLocked,
  badge,
  onSelect,
  onToggleCollapse,
  onToggleHidden,
  onToggleLocked,
  onRename,
}: OutlinerRowProps) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(label);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const skipBlurRef = useRef(false);

  useEffect(() => {
    if (!editing) return;
    setDraft(label);
    skipBlurRef.current = false;
    const raf = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [editing, label]);

  const commit = () => {
    if (skipBlurRef.current) {
      skipBlurRef.current = false;
      return;
    }
    const clean = draft.trim();
    if (clean && clean !== label) onRename(clean);
    setEditing(false);
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={(event) => {
        if (editing) return;
        onSelect(event.shiftKey || event.ctrlKey || event.metaKey);
      }}
      onKeyDown={(event) => {
        if (editing) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect(event.shiftKey || event.ctrlKey || event.metaKey);
        }
      }}
      className={`group flex h-6.5 cursor-pointer items-center gap-1 rounded-[4px] border px-1 text-[11px] transition-colors ${
        indented ? 'ml-3.5' : ''
      } ${
        isSelected
          ? 'border-accent bg-accent-soft text-foreground'
          : isGroup
            ? 'border-border bg-surface/90 text-foreground hover:border-border-strong hover:bg-hover'
            : 'border-transparent bg-transparent text-muted hover:border-border hover:bg-hover hover:text-foreground'
      } ${isEffectivelyHidden ? 'opacity-50' : ''}`}
    >
      {isGroup && onToggleCollapse ? (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onToggleCollapse();
          }}
          aria-label={collapsed ? t('outliner.expandGroup') : t('outliner.collapseGroup')}
          className="flex h-4 w-4 shrink-0 items-center justify-center rounded text-subtle hover:text-foreground"
        >
          {collapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        </button>
      ) : null}

      <span className={`flex h-4 w-4 shrink-0 items-center justify-center ${isSelected ? 'text-accent' : 'text-muted'}`}>
        {icon}
      </span>

      {editing ? (
        <input
          ref={inputRef}
          type="text"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onClick={(event) => event.stopPropagation()}
          onDoubleClick={(event) => event.stopPropagation()}
          onBlur={commit}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key === 'Enter') {
              event.preventDefault();
              commit();
            } else if (event.key === 'Escape') {
              event.preventDefault();
              skipBlurRef.current = true;
              setEditing(false);
            }
          }}
          className="h-5 min-w-0 flex-1 rounded-[3px] border border-accent bg-input px-1 text-[11px] text-foreground outline-none"
        />
      ) : (
        <span
          onDoubleClick={(event) => {
            event.stopPropagation();
            setEditing(true);
          }}
          title={`${label} — ${t('outliner.renameHint')}`}
          className={`min-w-0 flex-1 truncate ${isGroup ? 'font-semibold text-foreground' : ''} ${
            isEffectivelyHidden ? 'line-through' : ''
          }`}
        >
          {label}
        </span>
      )}

      {badge && !editing && (
        <span className="shrink-0 rounded-[3px] border border-border bg-input px-1 font-mono text-[9px] text-subtle">
          {badge}
        </span>
      )}

      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onToggleHidden();
        }}
        title={isHidden ? t('outliner.show') : t('outliner.hide')}
        aria-label={isHidden ? t('outliner.show') : t('outliner.hide')}
        className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-[3px] transition-colors ${
          isHidden
            ? 'text-accent hover:bg-hover'
            : isEffectivelyHidden
              ? 'text-subtle/70 hover:bg-hover hover:text-foreground'
              : 'text-subtle hover:bg-hover hover:text-foreground'
        }`}
      >
        {isEffectivelyHidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
      </button>

      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onToggleLocked();
        }}
        title={isLocked ? t('outliner.unlock') : t('outliner.lock')}
        aria-label={isLocked ? t('outliner.unlock') : t('outliner.lock')}
        className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-[3px] transition-colors ${
          isLocked
            ? 'text-accent hover:bg-hover'
            : isEffectivelyLocked
              ? 'text-subtle/80 hover:bg-hover hover:text-foreground'
              : 'text-subtle hover:bg-hover hover:text-foreground'
        }`}
      >
        {isEffectivelyLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
      </button>
    </div>
  );
});

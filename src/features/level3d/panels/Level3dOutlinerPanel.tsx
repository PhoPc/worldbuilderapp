import { memo, useMemo, useState } from 'react';
import {
  Box,
  ChevronDown,
  ChevronRight,
  Circle,
  Cylinder,
  Flashlight,
  Folder,
  FolderMinus,
  FolderOpen,
  FolderPlus,
  Layers,
  Lightbulb,
  Mountain,
  Search,
  Triangle,
  Type,
  X,
} from 'lucide-react';
import { useTranslation } from '../../../shared/i18n';
import { isItemEffectivelyHidden, isItemEffectivelyLocked } from '../store/level3dGroupHelpers';
import { useLevel3dStore } from '../store/useLevel3dStore';
import type { SceneItemKind, SceneLight3d, SceneObject3d, SceneText3d } from '../types';
import { OutlinerRow } from './OutlinerRow';

type OutlinerFilter = 'all' | 'object' | 'light' | 'text';

interface OutlinerItemEntry {
  kind: SceneItemKind;
  id: string;
  name: string;
  groupId: string | null;
  hidden: boolean;
  locked: boolean;
  icon: React.ReactNode;
}

function getObjectIcon(obj: SceneObject3d): React.ReactNode {
  switch (obj.kind) {
    case 'cylinder':
      return <Cylinder className="h-3 w-3" />;
    case 'sphere':
      return <Circle className="h-3 w-3" />;
    case 'prism':
      return <Triangle className="h-3 w-3" />;
    case 'floor':
      return <Layers className="h-3 w-3" />;
    case 'terrain':
      return <Mountain className="h-3 w-3" />;
    default:
      return <Box className="h-3 w-3" />;
  }
}

function getLightIcon(light: SceneLight3d): React.ReactNode {
  return light.kind === 'spot' ? <Flashlight className="h-3 w-3" /> : <Lightbulb className="h-3 w-3" />;
}

function getTextIcon(_item: SceneText3d): React.ReactNode {
  return <Type className="h-3 w-3" />;
}

export const Level3dOutlinerPanel = memo(function Level3dOutlinerPanel() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(true);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<OutlinerFilter>('all');

  const objects = useLevel3dStore((s) => s.objects);
  const lights = useLevel3dStore((s) => s.lights);
  const texts = useLevel3dStore((s) => s.texts);
  const groups = useLevel3dStore((s) => s.groups);
  const selectedIds = useLevel3dStore((s) => s.selectedIds);
  const toggleSelectItem = useLevel3dStore((s) => s.toggleSelectItem);
  const selectGroup = useLevel3dStore((s) => s.selectGroup);
  const toggleItemHidden = useLevel3dStore((s) => s.toggleItemHidden);
  const toggleItemLocked = useLevel3dStore((s) => s.toggleItemLocked);
  const toggleGroupHidden = useLevel3dStore((s) => s.toggleGroupHidden);
  const toggleGroupLocked = useLevel3dStore((s) => s.toggleGroupLocked);
  const toggleGroupCollapsed = useLevel3dStore((s) => s.toggleGroupCollapsed);
  const createGroupFromSelection = useLevel3dStore((s) => s.createGroupFromSelection);
  const ungroupSelection = useLevel3dStore((s) => s.ungroupSelection);
  const renameGroup = useLevel3dStore((s) => s.renameGroup);
  const renameItem = useLevel3dStore((s) => s.renameItem);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const totalCount = objects.length + lights.length + texts.length;

  const allEntries = useMemo<OutlinerItemEntry[]>(() => {
    const entries: OutlinerItemEntry[] = [];
    for (const obj of objects) {
      entries.push({
        kind: 'object', id: obj.id, name: obj.name, groupId: obj.groupId ?? null,
        hidden: Boolean(obj.hidden), locked: Boolean(obj.locked), icon: getObjectIcon(obj),
      });
    }
    for (const light of lights) {
      entries.push({
        kind: 'light', id: light.id, name: light.name, groupId: light.groupId ?? null,
        hidden: Boolean(light.hidden), locked: Boolean(light.locked), icon: getLightIcon(light),
      });
    }
    for (const tx of texts) {
      entries.push({
        kind: 'text', id: tx.id, name: tx.name, groupId: tx.groupId ?? null,
        hidden: Boolean(tx.hidden), locked: Boolean(tx.locked), icon: getTextIcon(tx),
      });
    }
    return entries;
  }, [lights, objects, texts]);

  const normalizedQuery = query.trim().toLowerCase();
  const matchesFilter = (entry: OutlinerItemEntry): boolean => {
    if (filter !== 'all' && entry.kind !== filter) return false;
    if (!normalizedQuery) return true;
    return entry.name.toLowerCase().includes(normalizedQuery);
  };

  const canGroup = selectedIds.length > 0;
  const canUngroup = useMemo(
    () => allEntries.some((e) => selectedSet.has(e.id) && e.groupId !== null),
    [allEntries, selectedSet],
  );

  const groupIds = useMemo(() => new Set(groups.map((g) => g.id)), [groups]);
  const ungrouped = useMemo(
    () => allEntries.filter((e) => (!e.groupId || !groupIds.has(e.groupId)) && matchesFilter(e)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allEntries, filter, groupIds, normalizedQuery],
  );

  const filterTabs: ReadonlyArray<{ id: OutlinerFilter; label: string }> = [
    { id: 'all', label: t('outliner.filterAll') },
    { id: 'object', label: t('outliner.filterObjects') },
    { id: 'light', label: t('outliner.filterLights') },
    { id: 'text', label: t('outliner.filterTexts') },
  ];

  const renderEntryRow = (entry: OutlinerItemEntry, indented: boolean) => (
    <OutlinerRow
      key={entry.id}
      label={entry.name}
      icon={entry.icon}
      indented={indented}
      isSelected={selectedSet.has(entry.id)}
      isHidden={entry.hidden}
      isEffectivelyHidden={isItemEffectivelyHidden(entry, groups)}
      isLocked={entry.locked}
      isEffectivelyLocked={isItemEffectivelyLocked(entry, groups)}
      onSelect={(additive) => toggleSelectItem(entry.id, additive)}
      onToggleHidden={() => toggleItemHidden(entry.id)}
      onToggleLocked={() => toggleItemLocked(entry.id)}
      onRename={(nextName) => renameItem(entry.id, nextName)}
    />
  );

  return (
    <section className="space-y-2 border-b border-border pb-2.5">
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex min-w-0 flex-1 items-center gap-1 text-left"
        >
          {open ? <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted" /> : <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted" />}
          <h3 className="wb-section-title truncate">{t('outliner.title')}</h3>
          <span className="ml-1 rounded-[3px] border border-border bg-input px-1 font-mono text-[9px] text-subtle">{totalCount}</span>
        </button>

        <button
          type="button"
          disabled={!canGroup}
          onClick={() => createGroupFromSelection(t('outliner.defaultGroupName'))}
          title={`${t('outliner.groupSelection')} (Ctrl+G)`}
          aria-label={t('outliner.groupSelection')}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] border border-border bg-surface text-muted hover:border-accent hover:bg-accent-soft hover:text-foreground disabled:opacity-40"
        >
          <FolderPlus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          disabled={!canUngroup}
          onClick={ungroupSelection}
          title={`${t('outliner.ungroupSelection')} (Ctrl+Shift+G)`}
          aria-label={t('outliner.ungroupSelection')}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] border border-border bg-surface text-muted hover:border-accent hover:bg-accent-soft hover:text-foreground disabled:opacity-40"
        >
          <FolderMinus className="h-3.5 w-3.5" />
        </button>
      </div>

      {open && (
        <div className="space-y-1.5">
          <div className="flex h-7 items-center gap-1.5 rounded-[4px] border border-border-strong bg-input px-2 focus-within:border-accent">
            <Search className="h-3 w-3 shrink-0 text-subtle" />
            <input
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') setQuery('');
                event.stopPropagation();
              }}
              placeholder={t('outliner.searchPlaceholder')}
              aria-label={t('outliner.searchPlaceholder')}
              className="h-full min-w-0 flex-1 bg-transparent text-[11px] text-foreground placeholder:text-subtle outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label={t('common.close')}
                className="text-subtle hover:text-foreground"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-4 gap-1">
            {filterTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`h-6 rounded-[4px] border px-1 text-[10px] font-medium ${
                  filter === tab.id
                    ? 'border-accent bg-accent-soft text-foreground'
                    : 'border-border bg-surface text-muted hover:bg-hover hover:text-foreground'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="wb-scroll max-h-52 space-y-0.5 overflow-y-auto rounded-[4px] border border-border bg-panel/60 p-1">
            {totalCount === 0 ? (
              <p className="py-3 text-center text-[10px] text-subtle">{t('outliner.emptyScene')}</p>
            ) : (
              <>
                {groups.map((group) => {
                  const allMembers = allEntries.filter((e) => e.groupId === group.id);
                  const visibleMembers = allMembers.filter(matchesFilter);
                  const groupMatchesQuery = !normalizedQuery || group.name.toLowerCase().includes(normalizedQuery);
                  if (normalizedQuery && !groupMatchesQuery && visibleMembers.length === 0) return null;
                  if (filter !== 'all' && visibleMembers.length === 0) return null;
                  const allSelected = allMembers.length > 0 && allMembers.every((m) => selectedSet.has(m.id));
                  const rowsToShow = normalizedQuery && groupMatchesQuery && visibleMembers.length === 0 ? allMembers : visibleMembers;
                  return (
                    <div key={group.id} className="space-y-0.5">
                      <OutlinerRow
                        label={group.name}
                        icon={group.collapsed ? <Folder className="h-3 w-3" /> : <FolderOpen className="h-3 w-3" />}
                        isGroup
                        collapsed={Boolean(group.collapsed)}
                        isSelected={allSelected}
                        isHidden={Boolean(group.hidden)}
                        isEffectivelyHidden={Boolean(group.hidden)}
                        isLocked={Boolean(group.locked)}
                        isEffectivelyLocked={Boolean(group.locked)}
                        badge={String(allMembers.length)}
                        onSelect={(additive) => selectGroup(group.id, additive)}
                        onToggleCollapse={() => toggleGroupCollapsed(group.id)}
                        onToggleHidden={() => toggleGroupHidden(group.id)}
                        onToggleLocked={() => toggleGroupLocked(group.id)}
                        onRename={(nextName) => renameGroup(group.id, nextName)}
                      />
                      {!group.collapsed && rowsToShow.map((entry) => renderEntryRow(entry, true))}
                    </div>
                  );
                })}
                {ungrouped.map((entry) => renderEntryRow(entry, false))}
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
});

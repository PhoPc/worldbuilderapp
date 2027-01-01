import { useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Copy,
  Eye,
  EyeOff,
  FolderMinus,
  FolderPlus,
  Lock,
  Trash2,
  Unlock,
} from 'lucide-react';
import { useTranslation } from '../../../shared/i18n';
import { useAppStore } from '../../../shared/store/useAppStore';
import { buildAndSavePrefabFromSelection } from '../prefabs/prefabStorage';
import { isItemEffectivelyHidden, isItemEffectivelyLocked } from '../store/level3dGroupHelpers';
import { useLevel3dStore } from '../store/useLevel3dStore';

export function Level3dMultiSelectInspector() {
  const { t } = useTranslation();
  const showToast = useAppStore((s) => s.showToast);

  const objects = useLevel3dStore((s) => s.objects);
  const lights = useLevel3dStore((s) => s.lights);
  const texts = useLevel3dStore((s) => s.texts);
  const splines = useLevel3dStore((s) => s.splines);
  const scatters = useLevel3dStore((s) => s.scatters);
  const markers = useLevel3dStore((s) => s.markers);
  const groups = useLevel3dStore((s) => s.groups);
  const customAssets = useLevel3dStore((s) => s.customAssets);
  const selectedIds = useLevel3dStore((s) => s.selectedIds);
  const createGroupFromSelection = useLevel3dStore((s) => s.createGroupFromSelection);
  const ungroupSelection = useLevel3dStore((s) => s.ungroupSelection);
  const setSelectionHidden = useLevel3dStore((s) => s.setSelectionHidden);
  const setSelectionLocked = useLevel3dStore((s) => s.setSelectionLocked);
  const duplicateSelected = useLevel3dStore((s) => s.duplicateSelected);
  const deleteSelected = useLevel3dStore((s) => s.deleteSelected);

  const [prefabName, setPrefabName] = useState('');

  const stats = useMemo(() => {
    const idSet = new Set(selectedIds);
    let objCount = 0;
    let lightCount = 0;
    let textCount = 0;
    let splineCount = 0;
    let scatterCount = 0;
    let markerCount = 0;
    let anyGrouped = false;
    let allHidden = true;
    let allLocked = true;
    const allSel = [
      ...objects.filter((o) => idSet.has(o.id)).map((o) => { objCount += 1; return o; }),
      ...lights.filter((l) => idSet.has(l.id)).map((l) => { lightCount += 1; return l; }),
      ...texts.filter((tx) => idSet.has(tx.id)).map((tx) => { textCount += 1; return tx; }),
      ...splines.filter((sp) => idSet.has(sp.id)).map((sp) => { splineCount += 1; return sp; }),
      ...scatters.filter((sc) => idSet.has(sc.id)).map((sc) => { scatterCount += 1; return sc; }),
      ...markers.filter((m) => idSet.has(m.id)).map((m) => { markerCount += 1; return m; }),
    ];
    for (const item of allSel) {
      if (item.groupId) anyGrouped = true;
      if (!isItemEffectivelyHidden(item, groups)) allHidden = false;
      if (!isItemEffectivelyLocked(item, groups)) allLocked = false;
    }
    return { objCount, lightCount, textCount, splineCount, scatterCount, markerCount, anyGrouped, allHidden, allLocked };
  }, [groups, lights, markers, objects, scatters, selectedIds, splines, texts]);

  const handleSavePrefab = () => {
    const fallback = t('prefabs.defaultName', { count: selectedIds.length });
    const res = buildAndSavePrefabFromSelection(
      prefabName.trim() || fallback,
      selectedIds,
      objects,
      lights,
      texts,
      customAssets,
    );
    if (!res.ok) {
      showToast(res.reason === 'quota' ? t('prefabs.quotaError') : t('prefabs.saveError'));
      return;
    }
    setPrefabName('');
    showToast(t('prefabs.savedNotice', { name: res.prefab.name }));
  };

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="wb-section-title">{t('level3d.inspector')}</h3>
        <span className="rounded-[3px] border border-accent/50 bg-accent-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold text-foreground">
          {t('level3d.selectedCount', { count: selectedIds.length })}
        </span>
      </div>

      <div className="rounded-[5px] border border-border bg-surface p-2 text-[10px] text-muted">
        <div className="grid grid-cols-2 gap-y-0.5 font-mono">
          <span>{t('outliner.filterObjects')}: {stats.objCount}</span>
          <span>{t('outliner.filterSplines')}: {stats.splineCount}</span>
          <span>{t('outliner.filterScatters')}: {stats.scatterCount}</span>
          <span>{t('outliner.filterLights')}: {stats.lightCount}</span>
          <span>{t('outliner.filterTexts')}: {stats.textCount}</span>
          <span>{t('outliner.filterMarkers')}: {stats.markerCount}</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => createGroupFromSelection(t('outliner.defaultGroupName'))}
          className="flex h-7 items-center justify-center gap-1 rounded-[4px] border border-border-strong bg-surface px-2 text-[11px] font-medium text-foreground hover:border-accent hover:bg-accent-soft"
        >
          <FolderPlus className="h-3.5 w-3.5 text-accent" />
          <span>{t('outliner.groupBtn')}</span>
        </button>
        <button
          type="button"
          disabled={!stats.anyGrouped}
          onClick={ungroupSelection}
          className="flex h-7 items-center justify-center gap-1 rounded-[4px] border border-border-strong bg-surface px-2 text-[11px] font-medium text-foreground hover:border-accent hover:bg-accent-soft disabled:opacity-45"
        >
          <FolderMinus className="h-3.5 w-3.5 text-muted" />
          <span>{t('outliner.ungroupBtn')}</span>
        </button>

        <button
          type="button"
          onClick={() => setSelectionHidden(!stats.allHidden)}
          className="flex h-7 items-center justify-center gap-1 rounded-[4px] border border-border bg-surface px-2 text-[11px] font-medium text-foreground hover:bg-hover"
        >
          {stats.allHidden ? <Eye className="h-3.5 w-3.5 text-accent" /> : <EyeOff className="h-3.5 w-3.5 text-muted" />}
          <span>{stats.allHidden ? t('outliner.showAll') : t('outliner.hideAll')}</span>
        </button>
        <button
          type="button"
          onClick={() => setSelectionLocked(!stats.allLocked)}
          className="flex h-7 items-center justify-center gap-1 rounded-[4px] border border-border bg-surface px-2 text-[11px] font-medium text-foreground hover:bg-hover"
        >
          {stats.allLocked ? <Unlock className="h-3.5 w-3.5 text-accent" /> : <Lock className="h-3.5 w-3.5 text-muted" />}
          <span>{stats.allLocked ? t('outliner.unlockAll') : t('outliner.lockAll')}</span>
        </button>

        <button
          type="button"
          onClick={duplicateSelected}
          className="flex h-7 items-center justify-center gap-1 rounded-[4px] border border-border bg-surface px-2 text-[11px] font-medium text-foreground hover:bg-hover"
        >
          <Copy className="h-3.5 w-3.5 text-muted" />
          <span>{t('level3d.duplicate')}</span>
        </button>
        <button
          type="button"
          onClick={deleteSelected}
          className="flex h-7 items-center justify-center gap-1 rounded-[4px] border border-border bg-surface px-2 text-[11px] font-medium text-foreground hover:bg-danger-soft hover:text-danger"
        >
          <Trash2 className="h-3.5 w-3.5 text-muted" />
          <span>{t('common.delete')}</span>
        </button>
      </div>

      <div className="space-y-1 border-t border-border pt-2">
        <span className="block text-[10px] font-medium text-muted">{t('prefabs.saveAsPrefab')}</span>
        <div className="flex gap-1">
          <input
            type="text"
            value={prefabName}
            onChange={(event) => setPrefabName(event.target.value)}
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.key === 'Enter') handleSavePrefab();
            }}
            placeholder={t('prefabs.namePlaceholder')}
            className="h-7 min-w-0 flex-1 rounded-[4px] border border-border-strong bg-input px-2 text-[11px] text-foreground placeholder:text-subtle outline-none focus:border-accent"
          />
          <button
            type="button"
            onClick={handleSavePrefab}
            aria-label={t('prefabs.saveAsPrefab')}
            className="flex h-7 shrink-0 items-center gap-1 rounded-[4px] bg-accent px-2.5 text-[11px] font-semibold text-accent-foreground hover:bg-accent-hover"
          >
            <BookmarkPlus className="h-3.5 w-3.5" />
            <span>{t('common.save')}</span>
          </button>
        </div>
      </div>
    </section>
  );
}

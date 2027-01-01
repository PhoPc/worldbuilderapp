import { memo, useEffect, useState } from 'react';
import {
  BookmarkPlus,
  Box,
  ChevronDown,
  ChevronRight,
  Cylinder,
  DoorOpen,
  LampFloor,
  Package,
  Shield,
  Square,
  Trash2,
  Triangle,
} from 'lucide-react';
import { useTranslation } from '../../../shared/i18n';
import { useAppStore } from '../../../shared/store/useAppStore';
import {
  buildAndSavePrefabFromSelection,
  deletePrefabById,
  loadPrefabs,
  PREFABS_CHANGED_EVENT,
  type Prefab3d,
} from '../prefabs/prefabStorage';
import { STARTER_KIT_ITEMS, type StarterKitIconKind } from '../prefabs/starterKitPrefabs';
import { LEVEL3D_PREFAB_MIME } from '../scene/viewportDropHelper';
import { useLevel3dStore } from '../store/useLevel3dStore';

function renderKitIcon(kind: StarterKitIconKind) {
  const cls = 'h-3.5 w-3.5 shrink-0 text-accent';
  switch (kind) {
    case 'stairs': return <Package className={cls} />;
    case 'ramp': return <Triangle className={cls} />;
    case 'arch': return <DoorOpen className={cls} />;
    case 'barricade': return <Shield className={cls} />;
    case 'crate': return <Box className={cls} />;
    case 'barrel': return <Cylinder className={cls} />;
    case 'table': return <Square className={cls} />;
    case 'lamp': return <LampFloor className={cls} />;
  }
}

export const Level3dPrefabsPanel = memo(function Level3dPrefabsPanel() {
  const { t } = useTranslation();
  const showToast = useAppStore((s) => s.showToast);

  const [open, setOpen] = useState(true);
  const [tab, setTab] = useState<'starter' | 'custom'>('starter');
  const [nameInput, setNameInput] = useState('');
  const [prefabs, setPrefabs] = useState<Prefab3d[]>(() => loadPrefabs());

  const objects = useLevel3dStore((s) => s.objects);
  const lights = useLevel3dStore((s) => s.lights);
  const texts = useLevel3dStore((s) => s.texts);
  const customAssets = useLevel3dStore((s) => s.customAssets);
  const selectedIds = useLevel3dStore((s) => s.selectedIds);
  const spawnPrefab = useLevel3dStore((s) => s.spawnPrefab);

  useEffect(() => {
    const sync = () => setPrefabs(loadPrefabs());
    window.addEventListener(PREFABS_CHANGED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(PREFABS_CHANGED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const handleSave = () => {
    if (selectedIds.length === 0) return;
    const fallback = t('prefabs.defaultName', { count: prefabs.length + 1 });
    const res = buildAndSavePrefabFromSelection(
      nameInput.trim() || fallback,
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
    setNameInput('');
    setPrefabs(res.prefabs);
    setTab('custom');
    showToast(t('prefabs.savedNotice', { name: res.prefab.name }));
  };

  const handleSpawn = (prefab: Prefab3d) => {
    const { missingAssets } = spawnPrefab(prefab);
    if (missingAssets.length > 0) {
      showToast(t('prefabs.missingAssetsWarning', { names: missingAssets.join(', ') }));
    }
  };

  const handleDelete = (prefab: Prefab3d) => {
    setPrefabs(deletePrefabById(prefab.id));
    showToast(t('prefabs.deletedNotice', { name: prefab.name }));
  };

  return (
    <section className="space-y-2 border-t border-border pt-2.5">
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-1 text-left">
        {open ? <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted" /> : <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted" />}
        <h3 className="wb-section-title flex-1">{t('prefabs.title')}</h3>
        <span className="rounded-[3px] border border-border bg-input px-1 font-mono text-[9px] text-subtle">
          {STARTER_KIT_ITEMS.length + prefabs.length}
        </span>
      </button>

      {open && (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-1 rounded-[4px] border border-border bg-input p-0.5">
            <button
              type="button"
              data-testid="prefab-tab-starter"
              onClick={() => setTab('starter')}
              className={`h-6 rounded-[3px] px-1.5 text-[10px] font-medium transition-colors ${
                tab === 'starter' ? 'bg-accent text-accent-foreground' : 'text-muted hover:bg-hover hover:text-foreground'
              }`}
            >
              {t('starterKit.tabTitle')} ({STARTER_KIT_ITEMS.length})
            </button>
            <button
              type="button"
              data-testid="prefab-tab-custom"
              onClick={() => setTab('custom')}
              className={`h-6 rounded-[3px] px-1.5 text-[10px] font-medium transition-colors ${
                tab === 'custom' ? 'bg-accent text-accent-foreground' : 'text-muted hover:bg-hover hover:text-foreground'
              }`}
            >
              {t('starterKit.myPrefabsTab')} ({prefabs.length})
            </button>
          </div>

          {tab === 'starter' ? (
            <div className="grid grid-cols-2 gap-1">
              {STARTER_KIT_ITEMS.map((item) => {
                const label = t(item.nameKey);
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`starter-prefab-${item.id}`}
                    draggable
                    onDragStart={(event) => {
                      event.dataTransfer.setData(LEVEL3D_PREFAB_MIME, item.id);
                      event.dataTransfer.setData('text/plain', `wb3d-prefab:${item.id}`);
                      event.dataTransfer.effectAllowed = 'copy';
                    }}
                    onClick={() => handleSpawn(item.buildPrefab(label))}
                    title={`${label} — ${t('prefabs.dragHint')}`}
                    className="flex min-w-0 items-center gap-1.5 rounded-[4px] border border-border bg-surface px-2 py-1.5 text-left text-[10px] font-medium text-foreground transition-colors hover:border-accent hover:bg-accent-soft"
                  >
                    {renderKitIcon(item.iconKind)}
                    <div className="min-w-0 flex-1">
                      <div className="truncate">{label}</div>
                      <div className="font-mono text-[8px] text-subtle">{t('prefabs.itemCount', { count: item.itemCount })}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex gap-1">
                <input
                  type="text"
                  value={nameInput}
                  onChange={(event) => setNameInput(event.target.value)}
                  onKeyDown={(event) => {
                    event.stopPropagation();
                    if (event.key === 'Enter') handleSave();
                  }}
                  placeholder={t('prefabs.namePlaceholder')}
                  aria-label={t('prefabs.namePlaceholder')}
                  className="h-7 min-w-0 flex-1 rounded-[4px] border border-border-strong bg-input px-2 text-[11px] text-foreground placeholder:text-subtle outline-none focus:border-accent"
                />
                <button
                  type="button"
                  disabled={selectedIds.length === 0}
                  onClick={handleSave}
                  title={t('prefabs.saveAsPrefab')}
                  aria-label={t('prefabs.saveAsPrefab')}
                  className="flex h-7 shrink-0 items-center gap-1 rounded-[4px] border border-border-strong bg-surface px-2 text-[10px] font-medium text-foreground hover:border-accent hover:bg-accent-soft disabled:opacity-45"
                >
                  <BookmarkPlus className="h-3.5 w-3.5 text-accent" />
                  <span>{t('common.save')}</span>
                </button>
              </div>

              {prefabs.length === 0 ? (
                <div className="rounded-[5px] border border-dashed border-border-strong bg-surface p-2.5 text-center text-[10px] text-subtle">
                  {t('prefabs.emptyHint')}
                </div>
              ) : (
                <div className="wb-scroll max-h-40 space-y-1 overflow-y-auto">
                  {prefabs.map((prefab) => (
                    <div
                      key={prefab.id}
                      draggable
                      onDragStart={(event) => {
                        event.dataTransfer.setData(LEVEL3D_PREFAB_MIME, prefab.id);
                        event.dataTransfer.setData('text/plain', `wb3d-prefab:${prefab.id}`);
                        event.dataTransfer.effectAllowed = 'copy';
                      }}
                      onClick={() => handleSpawn(prefab)}
                      title={`${prefab.name} — ${t('prefabs.dragHint')}`}
                      className="group flex cursor-pointer items-center gap-1.5 rounded-[4px] border border-border bg-surface px-2 py-1.5 text-[11px] transition-colors hover:border-accent hover:bg-accent-soft"
                    >
                      <Package className="h-3.5 w-3.5 shrink-0 text-accent" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium text-foreground">{prefab.name}</div>
                        <div className="font-mono text-[9px] text-subtle">
                          {t('prefabs.itemCount', { count: prefab.itemCount })}
                          {prefab.customAssetRefs.length > 0 ? ` • ${prefab.customAssetRefs.length} GLB/OBJ` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          handleDelete(prefab);
                        }}
                        title={t('common.delete')}
                        aria-label={t('common.delete')}
                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-subtle hover:bg-danger-soft hover:text-danger"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
});

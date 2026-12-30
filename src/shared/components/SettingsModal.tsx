import { useEffect, useState } from 'react';
import { FolderOpen, Info, Keyboard, SlidersHorizontal } from 'lucide-react';
import { Modal } from './Modal';
import { KeybindingsSection } from './KeybindingsSection';
import { SelectField } from './SelectField';
import { useAppStore } from '../store/useAppStore';
import { useTranslation } from '../i18n';
import { pickDirectoryName } from '../storage/directoryPicker';
import type { AutoSaveInterval, LanguageCode, ThemeMode } from '../types/app';

const AUTO_SAVE_OPTIONS: readonly AutoSaveInterval[] = [0, 1, 5, 10, 15];

export function SettingsModal() {
  const { t } = useTranslation();
  const isOpen = useAppStore((state) => state.isSettingsModalOpen);
  const initialTab = useAppStore((state) => state.settingsInitialTab);
  const close = useAppStore((state) => state.closeSettingsModal);
  const openAboutModal = useAppStore((state) => state.openAboutModal);
  const preferences = useAppStore((state) => state.preferences);
  const setTheme = useAppStore((state) => state.setTheme);
  const setLanguage = useAppStore((state) => state.setLanguage);
  const setDefault2dFolder = useAppStore((state) => state.setDefault2dFolder);
  const setDefault3dFolder = useAppStore((state) => state.setDefault3dFolder);
  const setAutoSaveMinutes = useAppStore((state) => state.setAutoSaveMinutes);
  const setUndoLimit = useAppStore((state) => state.setUndoLimit);
  const showToast = useAppStore((state) => state.showToast);

  const [tab, setTab] = useState<'general' | 'keybindings'>('general');

  useEffect(() => {
    if (isOpen) setTab(initialTab);
  }, [initialTab, isOpen]);

  const handleBrowseFolder = async (target: 'map2d' | 'level3d') => {
    const result = await pickDirectoryName();
    if (result.status === 'selected') {
      if (target === 'map2d') setDefault2dFolder(result.name);
      else setDefault3dFolder(result.name);
      showToast(t('common.folderSelected', { folder: result.name }));
    } else if (result.status === 'unsupported') {
      showToast(t('common.folderPickerUnavailable'));
    }
  };

  return (
    <Modal isOpen={isOpen} title={t('settings.title')} onClose={close} maxWidthClass="max-w-2xl">
      <div className="space-y-4 text-xs">
        <div className="flex items-center justify-between gap-2 border-b border-border pb-2.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTab('general')}
              className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium whitespace-nowrap ${
                tab === 'general'
                  ? 'border-accent bg-accent-soft text-foreground'
                  : 'border-border bg-surface text-muted hover:bg-hover'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>{t('settings.tabGeneral')}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('keybindings')}
              className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium whitespace-nowrap ${
                tab === 'keybindings'
                  ? 'border-accent bg-accent-soft text-foreground'
                  : 'border-border bg-surface text-muted hover:bg-hover'
              }`}
            >
              <Keyboard className="h-3.5 w-3.5" />
              <span>{t('settings.tabKeybindings')}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              close();
              openAboutModal();
            }}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-border-strong bg-surface px-2.5 text-[11px] font-medium whitespace-nowrap text-foreground hover:bg-hover"
          >
            <Info className="h-3.5 w-3.5 text-accent" />
            <span>{t('about.title')}</span>
          </button>
        </div>

        {tab === 'general' ? (
          <div className="space-y-4">
            <section className="space-y-2.5">
              <h3 className="text-[11px] font-semibold tracking-wider text-muted uppercase">
                {t('settings.appearance')}
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <span className="block text-muted">{t('hub.theme')}</span>
                  <SelectField
                    size="md"
                    ariaLabel={t('hub.theme')}
                    value={preferences.theme}
                    onChange={(val) => setTheme(val as ThemeMode)}
                    options={[
                      { value: 'light', label: t('common.light') },
                      { value: 'dark', label: t('common.dark') },
                    ]}
                  />
                </div>
                <div className="space-y-1">
                  <span className="block text-muted">{t('hub.language')}</span>
                  <SelectField
                    size="md"
                    ariaLabel={t('hub.language')}
                    value={preferences.language}
                    onChange={(val) => setLanguage(val as LanguageCode)}
                    options={[
                      { value: 'en', label: t('common.english') },
                      { value: 'tr', label: t('common.turkish') },
                    ]}
                  />
                </div>
              </div>
            </section>

            <section className="space-y-2.5 border-t border-border pt-3">
              <h3 className="text-[11px] font-semibold tracking-wider text-muted uppercase">
                {t('settings.folders')}
              </h3>
              <div className="space-y-2">
                <label className="block space-y-1">
                  <span className="block text-muted">{t('settings.folder2d')}</span>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={preferences.default2dFolder}
                      onChange={(event) => setDefault2dFolder(event.target.value)}
                      className="h-8 min-w-0 flex-1 rounded-md border border-border-strong bg-surface px-2.5 text-xs text-foreground outline-none focus:border-accent"
                    />
                    <button
                      type="button"
                      onClick={() => void handleBrowseFolder('map2d')}
                      aria-label={t('hub.choose2dFolder')}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border-strong bg-surface text-muted hover:bg-hover hover:text-foreground"
                    >
                      <FolderOpen className="h-4 w-4" />
                    </button>
                  </div>
                </label>
                <label className="block space-y-1">
                  <span className="block text-muted">{t('settings.folder3d')}</span>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={preferences.default3dFolder}
                      onChange={(event) => setDefault3dFolder(event.target.value)}
                      className="h-8 min-w-0 flex-1 rounded-md border border-border-strong bg-surface px-2.5 text-xs text-foreground outline-none focus:border-accent"
                    />
                    <button
                      type="button"
                      onClick={() => void handleBrowseFolder('level3d')}
                      aria-label={t('hub.choose3dFolder')}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border-strong bg-surface text-muted hover:bg-hover hover:text-foreground"
                    >
                      <FolderOpen className="h-4 w-4" />
                    </button>
                  </div>
                </label>
              </div>
            </section>

            <section className="space-y-2.5 border-t border-border pt-3">
              <h3 className="text-[11px] font-semibold tracking-wider text-muted uppercase">
                {t('settings.editor')}
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <span className="block text-muted">{t('settings.autoSave')}</span>
                  <SelectField
                    size="md"
                    ariaLabel={t('settings.autoSave')}
                    value={String(preferences.autoSaveMinutes)}
                    onChange={(val) => setAutoSaveMinutes(Number(val) as AutoSaveInterval)}
                    options={AUTO_SAVE_OPTIONS.map((minutes) => ({
                      value: String(minutes),
                      label: minutes === 0 ? t('common.off') : t('common.minutes', { count: minutes }),
                    }))}
                  />
                </div>
                <label className="space-y-1">
                  <span className="block text-muted">{t('settings.undoLimit')}</span>
                  <input
                    type="number"
                    min={50}
                    max={500}
                    step={10}
                    value={preferences.undoLimit}
                    onChange={(event) => setUndoLimit(Number(event.target.value) || 50)}
                    className="h-8 w-full rounded-md border border-border-strong bg-surface px-2.5 text-xs text-foreground outline-none focus:border-accent"
                  />
                </label>
              </div>
            </section>
          </div>
        ) : (
          <KeybindingsSection />
        )}

        <div className="flex justify-end border-t border-border pt-3">
          <button
            type="button"
            onClick={close}
            className="inline-flex h-8 items-center justify-center rounded-md bg-accent px-4 text-xs font-medium text-accent-foreground hover:bg-accent-hover"
          >
            {t('common.close')}
          </button>
        </div>
      </div>
    </Modal>
  );
}

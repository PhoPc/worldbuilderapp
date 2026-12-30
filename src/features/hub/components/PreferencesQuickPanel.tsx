import { FolderOpen, Info, Keyboard } from 'lucide-react';
import { SelectField } from '../../../shared/components/SelectField';
import { useAppStore } from '../../../shared/store/useAppStore';
import { useTranslation } from '../../../shared/i18n';
import { pickDirectoryName } from '../../../shared/storage/directoryPicker';
import type { LanguageCode, ThemeMode } from '../../../shared/types/app';

export function PreferencesQuickPanel() {
  const { t } = useTranslation();
  const preferences = useAppStore((state) => state.preferences);
  const setTheme = useAppStore((state) => state.setTheme);
  const setLanguage = useAppStore((state) => state.setLanguage);
  const setDefault2dFolder = useAppStore((state) => state.setDefault2dFolder);
  const setDefault3dFolder = useAppStore((state) => state.setDefault3dFolder);
  const openSettingsModal = useAppStore((state) => state.openSettingsModal);
  const openAboutModal = useAppStore((state) => state.openAboutModal);
  const showToast = useAppStore((state) => state.showToast);

  const handleBrowse = async (target: 'map2d' | 'level3d') => {
    const result = await pickDirectoryName();
    if (result.status === 'selected') {
      if (target === 'map2d') {
        setDefault2dFolder(result.name);
      } else {
        setDefault3dFolder(result.name);
      }
      showToast(t('common.folderSelected', { folder: result.name }));
    } else if (result.status === 'unsupported') {
      showToast(t('common.folderPickerUnavailable'));
    }
  };

  return (
    <div className="space-y-3 border-t border-border pt-4">
      <h2 className="wb-section-title">{t('hub.preferences')}</h2>

      <div className="space-y-2.5 text-xs">
        <div className="flex items-center justify-between gap-3">
          <span className="text-muted">{t('hub.theme')}</span>
          <SelectField
            size="md"
            className="w-36"
            ariaLabel={t('hub.theme')}
            value={preferences.theme}
            onChange={(val) => setTheme(val as ThemeMode)}
            options={[
              { value: 'light', label: t('common.light') },
              { value: 'dark', label: t('common.dark') },
            ]}
          />
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="text-muted">{t('hub.language')}</span>
          <SelectField
            size="md"
            className="w-36"
            ariaLabel={t('hub.language')}
            value={preferences.language}
            onChange={(val) => setLanguage(val as LanguageCode)}
            options={[
              { value: 'en', label: t('common.english') },
              { value: 'tr', label: t('common.turkish') },
            ]}
          />
        </div>

        <div className="space-y-2 pt-1">
          <span className="block text-muted">{t('hub.defaultFolders')}</span>
          <div className="space-y-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="inline-flex h-6 w-7 shrink-0 items-center justify-center rounded-[3px] bg-badge-2d-bg font-mono text-[10px] font-semibold text-badge-2d">
                {t('hub.badge2d')}
              </span>
              <input
                type="text"
                value={preferences.default2dFolder}
                onChange={(event) => setDefault2dFolder(event.target.value)}
                placeholder={t('hub.folder2dPlaceholder')}
                aria-label={t('settings.folder2d')}
                title={preferences.default2dFolder || t('hub.folder2dPlaceholder')}
                className="h-8 min-w-0 flex-1 rounded-[4px] border border-border-strong bg-input px-2.5 text-[11px] text-foreground outline-none focus:border-accent"
              />
              <button
                type="button"
                onClick={() => void handleBrowse('map2d')}
                aria-label={t('hub.choose2dFolder')}
                title={t('hub.choose2dFolder')}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] border border-border-strong bg-surface text-muted transition-colors hover:bg-hover hover:text-foreground"
              >
                <FolderOpen className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex min-w-0 items-center gap-1.5">
              <span className="inline-flex h-6 w-7 shrink-0 items-center justify-center rounded-[3px] bg-badge-3d-bg font-mono text-[10px] font-semibold text-badge-3d">
                {t('hub.badge3d')}
              </span>
              <input
                type="text"
                value={preferences.default3dFolder}
                onChange={(event) => setDefault3dFolder(event.target.value)}
                placeholder={t('hub.folder3dPlaceholder')}
                aria-label={t('settings.folder3d')}
                title={preferences.default3dFolder || t('hub.folder3dPlaceholder')}
                className="h-8 min-w-0 flex-1 rounded-[4px] border border-border-strong bg-input px-2.5 text-[11px] text-foreground outline-none focus:border-accent"
              />
              <button
                type="button"
                onClick={() => void handleBrowse('level3d')}
                aria-label={t('hub.choose3dFolder')}
                title={t('hub.choose3dFolder')}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] border border-border-strong bg-surface text-muted transition-colors hover:bg-hover hover:text-foreground"
              >
                <FolderOpen className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => openSettingsModal('keybindings')}
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-[4px] border border-border-strong bg-surface px-2 text-[11px] font-medium whitespace-nowrap text-foreground hover:border-accent hover:bg-accent-soft"
          >
            <Keyboard className="h-3.5 w-3.5 shrink-0 text-accent" />
            <span>{t('settings.tabKeybindings')}</span>
          </button>
          <button
            type="button"
            onClick={openAboutModal}
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-[4px] border border-border-strong bg-surface px-2 text-[11px] font-medium whitespace-nowrap text-foreground hover:border-accent hover:bg-accent-soft"
          >
            <Info className="h-3.5 w-3.5 shrink-0 text-accent" />
            <span>{t('about.title')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

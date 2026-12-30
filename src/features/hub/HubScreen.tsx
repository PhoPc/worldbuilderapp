import { Box, FolderOpen, History, Map as MapIcon } from 'lucide-react';
import { WindowControls } from '../../shared/components/WindowControls';
import { getElectronApi } from '../../shared/storage/electronBridge';
import { useAppStore } from '../../shared/store/useAppStore';
import { useTranslation } from '../../shared/i18n';
import type { AutoSaveRecord } from '../../shared/storage/projectDb';
import type { ProjectType, RecentProject } from '../../shared/types/app';
import { PreferencesQuickPanel } from './components/PreferencesQuickPanel';
import { RecentProjectsPanel } from './components/RecentProjectsPanel';

interface HubScreenProps {
  onCreate3dLevel: () => void;
  onOpenProject: () => void;
  onOpenRecentProject: (project: RecentProject) => void;
  onRemoveRecentProject: (id: string) => void;
  draft2d: AutoSaveRecord | null;
  draft3d: AutoSaveRecord | null;
  onRestoreDraft: (projectType: ProjectType) => void;
}

export function HubScreen({
  onCreate3dLevel,
  onOpenProject,
  onOpenRecentProject,
  onRemoveRecentProject,
  draft2d,
  draft3d,
  onRestoreDraft,
}: HubScreenProps) {
  const { t } = useTranslation();
  const openNew2dModal = useAppStore((state) => state.openNew2dModal);
  const isDesktop = getElectronApi() !== null;

  return (
    <div className="wb-scroll relative flex h-screen w-screen flex-col items-center justify-center overflow-y-auto bg-app px-6 py-8 text-foreground">
      {isDesktop && (
        <div className="wb-drag absolute top-0 right-0 left-0 flex h-9 items-center justify-end px-2">
          <WindowControls />
        </div>
      )}
      <div className="mb-6 flex items-center gap-3">
        <img src="./applogo.svg" alt={t('app.title')} className="h-10 w-10 shrink-0 object-contain" />
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">{t('app.title')}</h1>
          <p className="text-xs text-muted">{t('app.subtitle')}</p>
        </div>
      </div>

      <main className="grid w-full max-w-4xl grid-cols-1 gap-6 rounded-2xl border border-border-strong bg-panel p-6 shadow-xl md:grid-cols-[310px_1fr]">
        <section className="flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="space-y-2.5">
              <h2 className="text-base font-semibold tracking-tight text-foreground">
                {t('hub.newProject')}
              </h2>

              <button
                type="button"
                onClick={openNew2dModal}
                className="flex h-10 w-full items-center gap-2.5 rounded-lg bg-accent px-4 text-sm font-semibold text-accent-foreground shadow-sm transition-colors hover:bg-accent-hover"
              >
                <MapIcon className="h-4 w-4 shrink-0" />
                <span>{t('hub.new2dMap')}</span>
              </button>

              <button
                type="button"
                onClick={onCreate3dLevel}
                className="flex h-10 w-full items-center gap-2.5 rounded-lg border border-border-strong bg-surface px-4 text-sm font-semibold text-foreground transition-colors hover:border-accent hover:bg-accent-soft"
              >
                <Box className="h-4 w-4 shrink-0 text-accent" />
                <span>{t('hub.new3dLevel')}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenProject}
              className="flex h-10 w-full items-center gap-2.5 rounded-lg border border-border-strong bg-surface px-4 text-sm font-medium text-foreground transition-colors hover:bg-hover"
            >
              <FolderOpen className="h-4 w-4 shrink-0 text-muted" />
              <span>{t('hub.openProject')}</span>
            </button>

            {(draft2d || draft3d) && (
              <div className="space-y-1.5 rounded-lg border border-border bg-surface p-2.5">
                <span className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-muted uppercase">
                  <History className="h-3 w-3 text-accent" />
                  <span>{t('project.recoverDrafts')}</span>
                </span>
                {draft2d && (
                  <button
                    type="button"
                    onClick={() => onRestoreDraft('map2d')}
                    className="flex w-full items-center justify-between rounded bg-panel px-2 py-1 text-[11px] text-foreground hover:bg-hover"
                  >
                    <span className="truncate">2D: {draft2d.name}</span>
                    <span className="text-[10px] text-accent">{t('project.restore')}</span>
                  </button>
                )}
                {draft3d && (
                  <button
                    type="button"
                    onClick={() => onRestoreDraft('level3d')}
                    className="flex w-full items-center justify-between rounded bg-panel px-2 py-1 text-[11px] text-foreground hover:bg-hover"
                  >
                    <span className="truncate">3D: {draft3d.name}</span>
                    <span className="text-[10px] text-accent">{t('project.restore')}</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <PreferencesQuickPanel />
        </section>

        <section className="border-t border-border pt-5 md:border-t-0 md:border-l md:pt-0 md:pl-6">
          <RecentProjectsPanel
            onOpenProject={onOpenRecentProject}
            onRemoveProject={onRemoveRecentProject}
          />
        </section>
      </main>
    </div>
  );
}

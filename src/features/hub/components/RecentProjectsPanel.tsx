import { FolderOpen, Trash2 } from 'lucide-react';
import { useAppStore } from '../../../shared/store/useAppStore';
import { useTranslation } from '../../../shared/i18n';
import type { RecentProject } from '../../../shared/types/app';

interface RecentProjectsPanelProps {
  onOpenProject: (project: RecentProject) => void;
  onRemoveProject?: (id: string) => void;
}

export function RecentProjectsPanel({ onOpenProject, onRemoveProject }: RecentProjectsPanelProps) {
  const { t } = useTranslation();
  const recentProjects = useAppStore((state) => state.recentProjects);
  const removeRecentProject = useAppStore((state) => state.removeRecentProject);

  return (
    <div className="flex h-full min-h-[260px] flex-col">
      <h2 className="mb-3 text-base font-semibold tracking-tight text-foreground">
        {t('hub.recentProjects')}
      </h2>

      <div className="wb-scroll flex-1 overflow-y-auto rounded-lg border border-border-strong bg-surface p-2">
        {recentProjects.length === 0 ? (
          <div className="flex h-full min-h-[200px] items-center justify-center px-6 text-center text-xs leading-relaxed text-subtle">
            {t('hub.noRecentProjects')}
          </div>
        ) : (
          <ul className="space-y-1.5">
            {recentProjects.map((project) => (
              <li
                key={project.id}
                className="flex items-center gap-2 rounded-md border border-border bg-panel px-2.5 py-2 transition-colors hover:border-border-strong hover:bg-hover"
              >
                <span
                  className={`inline-flex h-6 w-9 shrink-0 items-center justify-center rounded text-[11px] font-bold tracking-wide ${
                    project.projectType === 'map2d'
                      ? 'bg-badge-2d-bg text-badge-2d'
                      : 'bg-badge-3d-bg text-badge-3d'
                  }`}
                >
                  {project.projectType === 'map2d' ? t('hub.badge2d') : t('hub.badge3d')}
                </span>

                <button
                  type="button"
                  onClick={() => onOpenProject(project)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="truncate text-xs font-medium text-foreground">
                    {project.name}
                  </div>
                  {project.projectType === 'map2d' &&
                    project.width !== undefined &&
                    project.height !== undefined && (
                      <div className="text-[10px] text-subtle">
                        {project.width} × {project.height} {t('common.pixels')}
                      </div>
                    )}
                </button>

                <button
                  type="button"
                  onClick={() => onOpenProject(project)}
                  aria-label={t('hub.openRecent')}
                  title={t('hub.openRecent')}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-muted transition-colors hover:bg-surface hover:text-foreground"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => (onRemoveProject ?? removeRecentProject)(project.id)}
                  aria-label={t('hub.removeRecent')}
                  title={t('hub.removeRecent')}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-subtle transition-colors hover:bg-danger-soft hover:text-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

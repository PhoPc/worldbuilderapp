import { useEffect, useState } from 'react';
import {
  Box,
  CheckCircle2,
  Download,
  ExternalLink,
  Layers,
  Loader2,
  Map as MapIcon,
  RefreshCw,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import { useTranslation } from '../i18n';
import { useAppStore } from '../store/useAppStore';
import {
  checkForUpdates,
  CURRENT_APP_VERSION,
  GITHUB_RELEASES_URL,
  type UpdateCheckResult,
} from '../updates/updateChecker';
import { Modal } from './Modal';

export function AboutModal() {
  const { t } = useTranslation();
  const isOpen = useAppStore((state) => state.isAboutModalOpen);
  const close = useAppStore((state) => state.closeAboutModal);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<UpdateCheckResult | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setChecking(false);
      setResult(null);
    }
  }, [isOpen]);

  const handleCheckUpdates = async () => {
    if (checking) return;
    setChecking(true);
    setResult(null);
    const next = await checkForUpdates();
    setResult(next);
    setChecking(false);
  };

  return (
    <Modal isOpen={isOpen} title={t('about.title')} onClose={close} maxWidthClass="max-w-md">
      <div className="relative space-y-4 pb-2 text-xs">
        <div className="flex items-center gap-3 rounded-[5px] border border-border bg-surface p-3">
          <img
            src="./applogo.png"
            alt={t('app.title')}
            className="h-12 w-12 shrink-0 object-contain"
          />
          <div className="min-w-0">
            <h3 className="text-base font-bold text-foreground">{t('app.title')}</h3>
            <p className="text-[11px] text-muted">{t('app.subtitle')}</p>
            <span className="mt-1 inline-block rounded-[3px] border border-accent/40 bg-accent-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold text-accent">
              v{CURRENT_APP_VERSION}
            </span>
          </div>
        </div>

        <p className="leading-relaxed text-muted">{t('about.description')}</p>

        <ul className="space-y-1.5 text-[11px] text-foreground">
          <li className="flex items-center gap-2">
            <MapIcon className="h-3.5 w-3.5 shrink-0 text-accent" />
            <span>{t('about.feature2d')}</span>
          </li>
          <li className="flex items-center gap-2">
            <Box className="h-3.5 w-3.5 shrink-0 text-accent" />
            <span>{t('about.feature3d')}</span>
          </li>
          <li className="flex items-center gap-2">
            <Layers className="h-3.5 w-3.5 shrink-0 text-accent" />
            <span>{t('about.featureMorph')}</span>
          </li>
          <li className="flex items-center gap-2">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-accent" />
            <span>{t('about.featureSave')}</span>
          </li>
        </ul>

        <div className="space-y-2 rounded-[5px] border border-border bg-surface p-2.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              data-testid="btn-check-updates"
              disabled={checking}
              onClick={() => void handleCheckUpdates()}
              className="inline-flex h-7 items-center gap-1.5 rounded-[4px] border border-border-strong bg-input px-2.5 text-[11px] font-medium text-foreground transition-colors hover:border-accent hover:bg-hover disabled:opacity-60"
            >
              {checking ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5 text-accent" />
              )}
              <span>{checking ? t('updates.checking') : t('updates.checkButton')}</span>
            </button>

            <a
              href={GITHUB_RELEASES_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[10px] font-medium text-muted hover:text-accent"
            >
              <span>{t('updates.releasesPage')}</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          {result?.status === 'up-to-date' && (
            <div data-testid="update-status-uptodate" className="flex items-center gap-1.5 text-[11px] text-emerald-500">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>{t('updates.upToDate', { version: result.currentVersion })}</span>
            </div>
          )}

          {result?.status === 'update-available' && (
            <div data-testid="update-status-available" className="flex items-center justify-between gap-2 rounded-[4px] border border-accent/40 bg-accent-soft px-2 py-1.5 text-[11px] text-foreground">
              <div className="flex items-center gap-1.5">
                <Download className="h-3.5 w-3.5 shrink-0 text-accent" />
                <span>{t('updates.available', { version: result.latestVersion })}</span>
              </div>
              <a
                href={result.releaseUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center gap-1 rounded-[3px] bg-accent px-2 py-0.5 text-[10px] font-semibold text-accent-foreground hover:bg-accent-hover"
              >
                <span>{t('updates.openDownload')}</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          )}

          {result?.status === 'error' && (
            <div data-testid="update-status-error" className="flex items-center gap-1.5 text-[11px] text-muted">
              <WifiOff className="h-3.5 w-3.5 shrink-0" />
              <span>{t('updates.unavailable')}</span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border pt-3">
          <button
            type="button"
            onClick={close}
            className="inline-flex h-8 items-center justify-center rounded-[4px] bg-accent px-4 text-xs font-semibold text-accent-foreground hover:bg-accent-hover"
          >
            {t('common.close')}
          </button>

          <span className="font-mono text-sm font-bold tracking-[0.22em] text-muted select-text">
            HFO
          </span>
        </div>
      </div>
    </Modal>
  );
}

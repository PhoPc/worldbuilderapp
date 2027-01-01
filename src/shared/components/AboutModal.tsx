import { Box, Layers, Map as MapIcon, ShieldCheck } from 'lucide-react';
import { useTranslation } from '../i18n';
import { useAppStore } from '../store/useAppStore';
import { Modal } from './Modal';

export function AboutModal() {
  const { t } = useTranslation();
  const isOpen = useAppStore((state) => state.isAboutModalOpen);
  const close = useAppStore((state) => state.closeAboutModal);

  return (
    <Modal isOpen={isOpen} title={t('about.title')} onClose={close} maxWidthClass="max-w-md">
      <div className="relative space-y-4 pb-5 text-xs">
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
              v1.2.0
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

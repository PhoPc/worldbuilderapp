import { AlertTriangle } from 'lucide-react';
import { Modal } from './Modal';
import { useTranslation } from '../i18n';

interface UnsavedChangesModalProps {
  isOpen: boolean;
  onSaveAndContinue: () => void;
  onDiscard: () => void;
  onCancel: () => void;
}

export function UnsavedChangesModal({
  isOpen,
  onSaveAndContinue,
  onDiscard,
  onCancel,
}: UnsavedChangesModalProps) {
  const { t } = useTranslation();

  return (
    <Modal
      isOpen={isOpen}
      title={t('project.unsavedTitle')}
      onClose={onCancel}
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 text-xs text-muted">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
          <p className="leading-relaxed text-foreground">{t('project.unsavedBody')}</p>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
          <button
            type="button"
            onClick={onCancel}
            className="h-8 rounded-md border border-border-strong bg-surface px-3 text-xs font-medium text-foreground hover:bg-hover"
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            onClick={onDiscard}
            className="h-8 rounded-md border border-danger/40 bg-danger-soft px-3 text-xs font-medium text-danger hover:bg-danger hover:text-white"
          >
            {t('project.discardChanges')}
          </button>
          <button
            type="button"
            onClick={onSaveAndContinue}
            className="h-8 rounded-md bg-accent px-3.5 text-xs font-semibold text-accent-foreground hover:bg-accent-hover"
          >
            {t('project.saveAndContinue')}
          </button>
        </div>
      </div>
    </Modal>
  );
}

import { memo, useRef } from 'react';
import { Plus } from 'lucide-react';
import { useAppStore } from '../../../shared/store/useAppStore';
import { useTranslation } from '../../../shared/i18n';
import { registerCustomStampsFromFiles } from '../canvas/stampRegistry';
import { useMap2dStore } from '../store/useMap2dStore';

export const StampLibPanel = memo(function StampLibPanel() {
  const { t } = useTranslation();
  const showToast = useAppStore((state) => state.showToast);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stamps = useMap2dStore((state) => state.stamps);
  const selectedStampId = useMap2dStore((state) => state.selectedStampId);
  const activeTool = useMap2dStore((state) => state.activeTool);
  const setSelectedStampId = useMap2dStore((state) => state.setSelectedStampId);
  const setActiveTool = useMap2dStore((state) => state.setActiveTool);
  const addCustomStamps = useMap2dStore((state) => state.addCustomStamps);

  const openPicker = () => fileInputRef.current?.click();

  const handleFilesChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    event.target.value = '';
    try {
      const added = await registerCustomStampsFromFiles(files);
      addCustomStamps(added);
      showToast(t('map2d.stampsAdded', { count: added.length }));
    } catch {
      showToast(t('map2d.stampLoadError'));
    }
  };

  const handleSelectStamp = (id: string) => {
    setSelectedStampId(id);
    setActiveTool('stamp');
  };

  return (
    <section className="space-y-2 border-t border-border pt-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="wb-section-title">
          {t('map2d.stampLib')}
        </h3>
        <button
          type="button"
          onClick={openPicker}
          className="flex h-6 items-center gap-1 rounded border border-border-strong bg-surface px-2 text-[10px] font-medium text-foreground transition-colors hover:bg-hover"
        >
          <Plus className="h-3 w-3" />
          <span>{t('map2d.addStamps')}</span>
        </button>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/webp,image/jpeg"
        multiple
        onChange={(event) => void handleFilesChange(event)}
        className="hidden"
      />

      <div className="grid grid-cols-3 gap-1.5">
        {stamps.map((stamp) => {
          const isSelected = selectedStampId === stamp.id && activeTool === 'stamp';
          return (
            <button
              key={stamp.id}
              type="button"
              draggable
              onDragStart={(event) => {
                event.dataTransfer.setData('application/x-wb-stamp-id', stamp.id);
                event.dataTransfer.setData('text/plain', `wb2d-stamp:${stamp.id}`);
                event.dataTransfer.effectAllowed = 'copy';
                setSelectedStampId(stamp.id);
              }}
              onClick={() => handleSelectStamp(stamp.id)}
              title={`${stamp.name} — ${t('map2d.dragStampHint')}`}
              className={`flex flex-col items-center gap-1 rounded-[4px] border p-1 transition-colors ${
                isSelected
                  ? 'border-accent bg-accent-soft text-foreground'
                  : 'border-border bg-surface text-muted hover:border-border-strong hover:bg-hover hover:text-foreground'
              }`}
            >
              <span className="wb-canvas-checker flex h-9 w-full items-center justify-center rounded border border-border/60">
                <img
                  src={stamp.previewUrl}
                  alt={stamp.name}
                  draggable={false}
                  className="max-h-8 max-w-full object-contain"
                />
              </span>
              <span className="w-full truncate text-center text-[10px]">{stamp.name}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={openPicker}
          aria-label={t('map2d.addStamps')}
          title={t('map2d.addStamps')}
          className="flex min-h-[58px] flex-col items-center justify-center rounded-[4px] border border-dashed border-border-strong bg-surface p-1 text-muted transition-colors hover:border-accent hover:bg-accent-soft hover:text-foreground"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
});

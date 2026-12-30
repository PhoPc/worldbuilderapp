import { useRef } from 'react';
import { Plus, Trash2, Type } from 'lucide-react';
import { SelectField } from '../../../shared/components/SelectField';
import { useAppStore } from '../../../shared/store/useAppStore';
import { useTranslation } from '../../../shared/i18n';
import { loadCustomFontFromFile } from '../canvas/fontRegistry';
import { useMap2dStore } from '../store/useMap2dStore';

export function Map2dWriteSection() {
  const { t } = useTranslation();
  const showToast = useAppStore((state) => state.showToast);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeTool = useMap2dStore((state) => state.activeTool);
  const fonts = useMap2dStore((state) => state.fonts);
  const writeFont = useMap2dStore((state) => state.writeFont);
  const writeOpacity = useMap2dStore((state) => state.writeOpacity);
  const writeSize = useMap2dStore((state) => state.writeSize);
  const selectedTextNodeId = useMap2dStore((state) => {
    if (state.selectedNodeIds.length !== 1) return null;
    const only = state.objectNodes.find((item) => item.id === state.selectedNodeIds[0]);
    return only?.type === 'text' ? only.id : null;
  });

  const setActiveTool = useMap2dStore((state) => state.setActiveTool);
  const setWriteFont = useMap2dStore((state) => state.setWriteFont);
  const setWriteOpacity = useMap2dStore((state) => state.setWriteOpacity);
  const setWriteSize = useMap2dStore((state) => state.setWriteSize);
  const addCustomFont = useMap2dStore((state) => state.addCustomFont);
  const updateTextNode = useMap2dStore((state) => state.updateTextNode);
  const deleteSelectedNodes = useMap2dStore((state) => state.deleteSelectedNodes);

  const handleFontFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const font = await loadCustomFontFromFile(file);
      addCustomFont(font);
      if (selectedTextNodeId) {
        updateTextNode(selectedTextNodeId, { fontFamily: font.family }, true);
      }
      showToast(t('map2d.fontAdded', { name: font.label }));
    } catch {
      showToast(t('map2d.fontLoadError'));
    }
  };

  const handleFontSelect = (fontFamily: string) => {
    setWriteFont(fontFamily);
    if (selectedTextNodeId) {
      updateTextNode(selectedTextNodeId, { fontFamily }, true);
    }
  };

  const handleOpacityChange = (value: number) => {
    const clamped = Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value))) : 0;
    setWriteOpacity(clamped);
    if (selectedTextNodeId) {
      updateTextNode(selectedTextNodeId, { opacity: clamped }, true);
    }
  };

  const handleSizeChange = (value: number) => {
    const clamped = Number.isFinite(value) ? Math.min(256, Math.max(6, Math.round(value))) : 12;
    setWriteSize(clamped);
    if (selectedTextNodeId) {
      updateTextNode(selectedTextNodeId, { fontSize: clamped }, true);
    }
  };

  return (
    <section className="space-y-2 border-t border-border pt-2.5">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setActiveTool('write')}
          className={`flex h-8 min-w-0 flex-1 items-center gap-2 rounded-[4px] border px-2.5 text-xs font-semibold transition-colors ${
            activeTool === 'write'
              ? 'border-accent bg-accent-soft text-foreground'
              : 'border-border bg-surface text-foreground hover:bg-hover'
          }`}
        >
          <Type className="h-3.5 w-3.5 shrink-0 text-accent" />
          <span className="truncate">{t('map2d.writeTool')}</span>
        </button>

        {selectedTextNodeId && (
          <button
            type="button"
            onClick={deleteSelectedNodes}
            title={t('map2d.selectedTextDeleteHint')}
            aria-label={t('map2d.selectedTextDeleteHint')}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] border border-border-strong bg-surface text-muted transition-colors hover:border-danger hover:bg-danger-soft hover:text-danger"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".ttf,.otf,.woff2"
        onChange={(event) => void handleFontFileChange(event)}
        className="hidden"
      />

      <div className="flex items-center gap-1.5">
        <SelectField
          size="sm"
          className="flex-1"
          ariaLabel={t('map2d.font')}
          value={writeFont}
          onChange={handleFontSelect}
          options={fonts.map((font) => ({
            value: font.family,
            label: font.label,
            style: { fontFamily: font.family },
          }))}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="flex h-7 shrink-0 items-center gap-1 rounded border border-border-strong bg-surface px-2 text-[10px] font-medium text-foreground transition-colors hover:bg-hover"
        >
          <Plus className="h-3 w-3" />
          <span>{t('map2d.addFont')}</span>
        </button>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <label className="space-y-1">
          <span className="block text-[10px] text-muted">{t('map2d.opacity')}</span>
          <input
            type="number"
            min={0}
            max={100}
            value={writeOpacity}
            onChange={(event) => handleOpacityChange(Number(event.target.value))}
            className="h-7 w-full rounded border border-border-strong bg-surface px-2 text-[11px] text-foreground outline-none focus:border-accent"
          />
        </label>
        <label className="space-y-1">
          <span className="block text-[10px] text-muted">
            {t('map2d.textSize')} ({t('common.pixels')})
          </span>
          <input
            type="number"
            min={6}
            max={256}
            value={writeSize}
            onChange={(event) => handleSizeChange(Number(event.target.value))}
            className="h-7 w-full rounded border border-border-strong bg-surface px-2 text-[11px] text-foreground outline-none focus:border-accent"
          />
        </label>
      </div>
    </section>
  );
}

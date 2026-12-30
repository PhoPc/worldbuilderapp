import { memo, useRef } from 'react';
import { Plus } from 'lucide-react';
import { useAppStore } from '../../../shared/store/useAppStore';
import { useTranslation } from '../../../shared/i18n';
import { registerCustomTextureFromFile } from '../canvas/textureRegistry';
import { useMap2dStore } from '../store/useMap2dStore';

export const BrushTexturePanel = memo(function BrushTexturePanel() {
  const { t } = useTranslation();
  const showToast = useAppStore((state) => state.showToast);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const textures = useMap2dStore((state) => state.textures);
  const selectedTextureId = useMap2dStore((state) => state.selectedTextureId);
  const activeTool = useMap2dStore((state) => state.activeTool);
  const brushTip = useMap2dStore((state) => state.brushTip);
  const fillMode = useMap2dStore((state) => state.fillMode);
  const setSelectedTextureId = useMap2dStore((state) => state.setSelectedTextureId);
  const setBrushTip = useMap2dStore((state) => state.setBrushTip);
  const setFillMode = useMap2dStore((state) => state.setFillMode);
  const setActiveTool = useMap2dStore((state) => state.setActiveTool);
  const addCustomTexture = useMap2dStore((state) => state.addCustomTexture);

  const openFilePicker = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const item = await registerCustomTextureFromFile(file);
      addCustomTexture(item);
      showToast(t('map2d.textureAdded', { name: item.name }));
    } catch {
      showToast(t('map2d.textureLoadError'));
    }
  };

  const handleSelectTexture = (id: string) => {
    setSelectedTextureId(id);
    if (activeTool === 'lassoFill' || activeTool === 'bucketFill') {
      setFillMode('textured');
    } else {
      setBrushTip('textured');
      setActiveTool('brush');
    }
  };

  return (
    <section className="space-y-2 border-t border-border pt-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[11px] font-semibold tracking-wider text-muted uppercase">
          {t('map2d.brushTexture')}
        </h3>
        <button
          type="button"
          onClick={openFilePicker}
          className="flex h-6 items-center gap-1 rounded border border-border-strong bg-surface px-2 text-[10px] font-medium text-foreground transition-colors hover:bg-hover"
        >
          <Plus className="h-3 w-3" />
          <span>{t('map2d.addTexture')}</span>
        </button>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={(event) => void handleFileChange(event)}
        className="hidden"
      />

      <div className="grid grid-cols-3 gap-1.5">
        {textures.map((texture) => {
          const isFillTextured =
            (activeTool === 'lassoFill' || activeTool === 'bucketFill') && fillMode === 'textured';
          const isSelected =
            selectedTextureId === texture.id && (brushTip === 'textured' || isFillTextured);
          return (
            <button
              key={texture.id}
              type="button"
              onClick={() => handleSelectTexture(texture.id)}
              title={texture.name}
              className={`flex flex-col items-center gap-1 rounded-md border p-1 transition-colors ${
                isSelected
                  ? 'border-accent bg-accent-soft'
                  : 'border-border bg-surface hover:border-border-strong hover:bg-hover'
              }`}
            >
              <img
                src={texture.previewUrl}
                alt={texture.name}
                className="h-9 w-full rounded object-cover"
              />
              <span className="w-full truncate text-center text-[10px] text-muted">
                {texture.name}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={openFilePicker}
          aria-label={t('map2d.addTexture')}
          title={t('map2d.addTexture')}
          className="flex min-h-[58px] flex-col items-center justify-center rounded-md border border-dashed border-border-strong bg-surface p-1 text-muted transition-colors hover:border-accent hover:bg-accent-soft hover:text-foreground"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
});

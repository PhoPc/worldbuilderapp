import { memo, useRef } from 'react';
import { Plus } from 'lucide-react';
import { useAppStore } from '../../../shared/store/useAppStore';
import { useTranslation } from '../../../shared/i18n';
import { registerCustom3dTextureFromFile } from '../textures/texture3dRegistry';
import { useLevel3dStore } from '../store/useLevel3dStore';

export const Level3dTexturesPanel = memo(function Level3dTexturesPanel() {
  const { t } = useTranslation();
  const showToast = useAppStore((state) => state.showToast);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const textures = useLevel3dStore((state) => state.textures);
  const activeTextureId = useLevel3dStore((state) => {
    const obj = state.objects.find((item) => item.id === state.selectedObjectId);
    return obj?.textureId ?? null;
  });
  const applyTextureToSelected = useLevel3dStore((state) => state.applyTextureToSelected);
  const addCustomTexture = useLevel3dStore((state) => state.addCustomTexture);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const asset = await registerCustom3dTextureFromFile(file);
      addCustomTexture(asset);
      showToast(t('level3d.textureAdded', { name: asset.name }));
    } catch {
      showToast(t('level3d.textureLoadError'));
    }
  };

  const getLabel = (id: string, fallback: string) => {
    if (id === 'grass') return t('level3d.texGrass');
    if (id === 'sand') return t('level3d.texSand');
    if (id === 'brick') return t('level3d.texBrick');
    return fallback;
  };

  return (
    <section className="space-y-2 border-t border-border pt-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[11px] font-semibold tracking-wider text-muted uppercase">
          {t('level3d.textures')}
        </h3>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          aria-label={t('level3d.addTexture')}
          className="flex h-6 items-center gap-1 rounded border border-border-strong bg-surface px-2 text-[10px] font-medium text-foreground transition-colors hover:bg-hover"
        >
          <Plus className="h-3 w-3" />
          <span>{t('level3d.addTexture')}</span>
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
          const isSelected = activeTextureId === texture.id;
          return (
            <button
              key={texture.id}
              type="button"
              onClick={() => applyTextureToSelected(texture.id)}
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
                className="h-10 w-full rounded object-cover"
              />
              <span className="w-full truncate text-center text-[10px] text-muted">
                {getLabel(texture.id, texture.name)}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
});

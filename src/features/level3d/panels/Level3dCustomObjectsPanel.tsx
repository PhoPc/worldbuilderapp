import { memo, useRef, useState } from 'react';
import { Box, Loader2, Plus } from 'lucide-react';
import { useAppStore } from '../../../shared/store/useAppStore';
import { useTranslation } from '../../../shared/i18n';
import { registerCustomAssetFromFile } from '../customAssets/customAssetRegistry';
import { useLevel3dStore } from '../store/useLevel3dStore';

export const Level3dCustomObjectsPanel = memo(function Level3dCustomObjectsPanel() {
  const { t } = useTranslation();
  const showToast = useAppStore((state) => state.showToast);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const customAssets = useLevel3dStore((state) => state.customAssets);
  const addCustomAsset = useLevel3dStore((state) => state.addCustomAsset);
  const addCustomObjectInstance = useLevel3dStore((state) => state.addCustomObjectInstance);

  const handleFilesChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    event.target.value = '';

    setIsLoading(true);
    let loaded = 0;
    try {
      for (const file of files) {
        if (file.size > 25 * 1024 * 1024) {
          showToast(t('project.largeModelWarning', { name: file.name }));
        }
        try {
          const asset = await registerCustomAssetFromFile(file);
          addCustomAsset(asset);
          loaded += 1;
        } catch {
          showToast(t('level3d.customObjectLoadError', { name: file.name }));
        }
      }
      if (loaded > 0) {
        showToast(t('level3d.customObjectsAdded', { count: loaded }));
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <section className="space-y-2 border-t border-border pt-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="wb-section-title">
          {t('level3d.customObjects')}
        </h3>
        {customAssets.length > 0 && (
          <span className="font-mono text-[10px] text-subtle">{customAssets.length}</span>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".glb,.gltf,.obj"
        multiple
        onChange={(event) => void handleFilesChange(event)}
        className="hidden"
      />

      {customAssets.length === 0 ? (
        <div className="flex min-h-[86px] flex-col items-center justify-center gap-1.5 rounded-[5px] border border-dashed border-border-strong bg-surface p-3 text-center">
          <Box className="h-5 w-5 text-subtle" />
          <p className="text-[10px] leading-snug text-subtle">
            {t('level3d.customObjectsEmpty')}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-1.5">
          {customAssets.map((asset) => (
            <button
              key={asset.id}
              type="button"
              draggable
              onDragStart={(event) => {
                event.dataTransfer.setData('application/x-wb-custom-asset-id', asset.id);
                event.dataTransfer.setData('text/plain', `wb3d-asset:${asset.id}`);
                event.dataTransfer.effectAllowed = 'copy';
              }}
              onClick={() => addCustomObjectInstance(asset.id)}
              title={`${asset.name} (.${asset.format}) — ${t('level3d.dragCustomObjectHint')}`}
              className="flex flex-col items-center gap-1 rounded-[4px] border border-border bg-surface p-1.5 text-muted transition-colors hover:border-accent hover:bg-accent-soft hover:text-foreground"
            >
              <span className="wb-canvas-checker flex h-12 w-full items-center justify-center rounded border border-border/60">
                {asset.previewUrl ? (
                  <img
                    src={asset.previewUrl}
                    alt={asset.name}
                    draggable={false}
                    className="max-h-11 max-w-full object-contain"
                  />
                ) : (
                  <Box className="h-5 w-5 text-muted" />
                )}
              </span>
              <span className="w-full truncate text-center text-[10px] font-medium text-foreground">
                {asset.name}
              </span>
              <span className="font-mono text-[9px] text-subtle">
                .{asset.format} • {asset.baseSize.x.toFixed(1)}×{asset.baseSize.y.toFixed(1)}m
              </span>
            </button>
          ))}
        </div>
      )}

      <button
        type="button"
        disabled={isLoading}
        onClick={() => fileInputRef.current?.click()}
        className="flex h-8 w-full items-center justify-center gap-1.5 rounded-[4px] border border-border-strong bg-surface px-3 text-xs font-medium text-foreground transition-colors hover:border-accent hover:bg-accent-soft disabled:opacity-60"
      >
        {isLoading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
        ) : (
          <Plus className="h-3.5 w-3.5 text-accent" />
        )}
        <span>{isLoading ? t('level3d.loadingObject') : t('level3d.addObject')}</span>
      </button>
    </section>
  );
});

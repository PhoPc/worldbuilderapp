import { memo, useCallback, useRef, useState } from 'react';
import { Paintbrush, Type } from 'lucide-react';
import { useTranslation } from '../../../shared/i18n';
import { useMap2dStore } from '../store/useMap2dStore';
import { LayerCard } from './LayerCard';

export const LayersPanel = memo(function LayersPanel() {
  const { t } = useTranslation();

  const layers = useMap2dStore((state) => state.layers);
  const activeLayerId = useMap2dStore((state) => state.activeLayerId);

  const setActiveLayerId = useMap2dStore((state) => state.setActiveLayerId);
  const toggleLayerVisibility = useMap2dStore((state) => state.toggleLayerVisibility);
  const toggleLayerLock = useMap2dStore((state) => state.toggleLayerLock);
  const renameLayer = useMap2dStore((state) => state.renameLayer);
  const setLayerOpacity = useMap2dStore((state) => state.setLayerOpacity);
  const commitLayerOpacity = useMap2dStore((state) => state.commitLayerOpacity);
  const addLayer = useMap2dStore((state) => state.addLayer);
  const deleteLayer = useMap2dStore((state) => state.deleteLayer);
  const moveLayer = useMap2dStore((state) => state.moveLayer);

  const [editingLayerId, setEditingLayerId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const opacityStartRef = useRef<{ layerId: string; value: number } | null>(null);

  const displayLayers = [...layers].reverse();

  const startRename = useCallback((layerId: string, currentName: string) => {
    setEditingLayerId(layerId);
    setEditingName(currentName);
  }, []);

  const commitRename = useCallback(() => {
    setEditingLayerId((prevId) => {
      if (prevId) {
        setEditingName((name) => {
          renameLayer(prevId, name);
          return name;
        });
      }
      return null;
    });
  }, [renameLayer]);

  const cancelRename = useCallback(() => {
    setEditingLayerId(null);
  }, []);

  const handleOpacityStart = useCallback((layerId: string, value: number) => {
    if (!opacityStartRef.current || opacityStartRef.current.layerId !== layerId) {
      opacityStartRef.current = { layerId, value };
    }
  }, []);

  const handleOpacityCommit = useCallback(
    (layerId: string, currentValue: number) => {
      const start = opacityStartRef.current;
      if (start && start.layerId === layerId) {
        commitLayerOpacity(layerId, start.value, currentValue);
        opacityStartRef.current = null;
      }
    },
    [commitLayerOpacity],
  );

  return (
    <section className="space-y-2 border-t border-border pt-2.5">
      <div className="flex items-center justify-between gap-1.5">
        <h3 className="text-[11px] font-semibold tracking-wider text-muted uppercase">
          {t('map2d.layers')}
        </h3>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() =>
              addLayer('raster', t('map2d.rasterLayerPrefix', { index: layers.length + 1 }))
            }
            title={t('map2d.addRasterLayer')}
            aria-label={t('map2d.addRasterLayer')}
            className="flex h-6 items-center gap-1 rounded border border-border-strong bg-surface px-1.5 text-[10px] font-medium text-foreground hover:bg-hover"
          >
            <Paintbrush className="h-3 w-3 text-accent" />
            <span>+</span>
          </button>
          <button
            type="button"
            onClick={() =>
              addLayer('object', t('map2d.objectLayerPrefix', { index: layers.length + 1 }))
            }
            title={t('map2d.addObjectLayer')}
            aria-label={t('map2d.addObjectLayer')}
            className="flex h-6 items-center gap-1 rounded border border-border-strong bg-surface px-1.5 text-[10px] font-medium text-foreground hover:bg-hover"
          >
            <Type className="h-3 w-3 text-accent" />
            <span>+</span>
          </button>
        </div>
      </div>

      <ul className="space-y-1.5">
        {displayLayers.map((layer, visualIndex) => (
          <LayerCard
            key={layer.id}
            layer={layer}
            isActive={layer.id === activeLayerId}
            isTop={visualIndex === 0}
            isBottom={visualIndex === displayLayers.length - 1}
            canDelete={layers.length > 1}
            isEditing={editingLayerId === layer.id}
            editingName={editingName}
            onSelect={setActiveLayerId}
            onToggleVisibility={toggleLayerVisibility}
            onToggleLock={toggleLayerLock}
            onMove={moveLayer}
            onDelete={deleteLayer}
            onStartRename={startRename}
            onEditingNameChange={setEditingName}
            onCommitRename={commitRename}
            onCancelRename={cancelRename}
            onOpacityStart={handleOpacityStart}
            onOpacityChange={setLayerOpacity}
            onOpacityCommit={handleOpacityCommit}
          />
        ))}
      </ul>
    </section>
  );
});

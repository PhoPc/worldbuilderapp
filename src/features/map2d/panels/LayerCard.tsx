import { memo } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Lock,
  Trash2,
  Unlock,
} from 'lucide-react';
import { useTranslation } from '../../../shared/i18n';
import type { Map2dLayerItem } from '../types';

interface LayerCardProps {
  layer: Map2dLayerItem;
  isActive: boolean;
  isTop: boolean;
  isBottom: boolean;
  canDelete: boolean;
  isEditing: boolean;
  editingName: string;
  onSelect: (layerId: string) => void;
  onToggleVisibility: (layerId: string) => void;
  onToggleLock: (layerId: string) => void;
  onMove: (layerId: string, direction: 'up' | 'down') => void;
  onDelete: (layerId: string) => void;
  onStartRename: (layerId: string, currentName: string) => void;
  onEditingNameChange: (value: string) => void;
  onCommitRename: () => void;
  onCancelRename: () => void;
  onOpacityStart: (layerId: string, value: number) => void;
  onOpacityChange: (layerId: string, value: number) => void;
  onOpacityCommit: (layerId: string, value: number) => void;
}

export const LayerCard = memo(function LayerCard({
  layer,
  isActive,
  isTop,
  isBottom,
  canDelete,
  isEditing,
  editingName,
  onSelect,
  onToggleVisibility,
  onToggleLock,
  onMove,
  onDelete,
  onStartRename,
  onEditingNameChange,
  onCommitRename,
  onCancelRename,
  onOpacityStart,
  onOpacityChange,
  onOpacityCommit,
}: LayerCardProps) {
  const { t } = useTranslation();

  const stop = (event: React.SyntheticEvent) => {
    event.stopPropagation();
  };

  return (
    <li
      onPointerDown={() => {
        if (!isActive) onSelect(layer.id);
      }}
      data-layer-id={layer.id}
      data-active={isActive ? 'true' : 'false'}
      className={`cursor-pointer rounded-[4px] border p-1.5 ${
        isActive
          ? 'border-accent bg-accent-soft'
          : 'border-border bg-surface hover:border-border-strong'
      }`}
    >
      <div className="flex items-center gap-1">
        <button
          type="button"
          onPointerDown={stop}
          onClick={(event) => {
            event.stopPropagation();
            onToggleVisibility(layer.id);
          }}
          aria-label={t('map2d.toggleLayerVisibility')}
          title={t('map2d.toggleLayerVisibility')}
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-muted hover:bg-hover hover:text-foreground"
        >
          {layer.visible ? (
            <Eye className="h-3.5 w-3.5" />
          ) : (
            <EyeOff className="h-3.5 w-3.5 text-subtle" />
          )}
        </button>

        {isEditing ? (
          <input
            type="text"
            value={editingName}
            autoFocus
            onPointerDown={stop}
            onClick={stop}
            onChange={(event) => onEditingNameChange(event.target.value)}
            onBlur={onCommitRename}
            onKeyDown={(event) => {
              if (event.key === 'Enter') onCommitRename();
              if (event.key === 'Escape') onCancelRename();
            }}
            className="h-5 min-w-0 flex-1 rounded border border-accent bg-panel px-1 text-[11px] text-foreground outline-none"
          />
        ) : (
          <div
            onDoubleClick={() => onStartRename(layer.id, layer.name)}
            title={t('map2d.renameLayerHint')}
            className="flex min-w-0 flex-1 items-center justify-between gap-1 text-left"
          >
            <span className="truncate text-[11px] font-medium text-foreground">
              {layer.name}
            </span>
            <span className="shrink-0 rounded bg-panel px-1 py-0.5 text-[9px] font-medium text-muted uppercase">
              {layer.kind === 'raster' ? t('map2d.layerRaster') : t('map2d.layerObject')}
            </span>
          </div>
        )}
      </div>

      <div className="mt-1 flex items-center gap-1 pl-6">
        <input
          type="range"
          min={0}
          max={100}
          value={layer.opacity}
          onPointerDown={() => {
            if (!isActive) onSelect(layer.id);
            onOpacityStart(layer.id, layer.opacity);
          }}
          onFocus={() => onOpacityStart(layer.id, layer.opacity)}
          onChange={(event) => onOpacityChange(layer.id, Number(event.target.value))}
          onPointerUp={(event) => onOpacityCommit(layer.id, Number(event.currentTarget.value))}
          onBlur={(event) => onOpacityCommit(layer.id, Number(event.currentTarget.value))}
          onKeyUp={(event) => onOpacityCommit(layer.id, Number(event.currentTarget.value))}
          aria-label={`${layer.name} ${t('map2d.opacity')}`}
          className="h-1 min-w-0 flex-1 cursor-pointer accent-accent"
        />
        <span className="w-7 shrink-0 text-right font-mono text-[10px] text-muted">
          {layer.opacity}%
        </span>
      </div>

      <div className="mt-1 flex items-center justify-end gap-0.5">
        <button
          type="button"
          disabled={isTop}
          onPointerDown={stop}
          onClick={(event) => {
            event.stopPropagation();
            onMove(layer.id, 'up');
          }}
          title={t('map2d.moveLayerUp')}
          aria-label={t('map2d.moveLayerUp')}
          className="flex h-5 w-5 items-center justify-center rounded text-muted hover:bg-hover hover:text-foreground disabled:opacity-35 disabled:hover:bg-transparent"
        >
          <ChevronUp className="h-3 w-3" />
        </button>
        <button
          type="button"
          disabled={isBottom}
          onPointerDown={stop}
          onClick={(event) => {
            event.stopPropagation();
            onMove(layer.id, 'down');
          }}
          title={t('map2d.moveLayerDown')}
          aria-label={t('map2d.moveLayerDown')}
          className="flex h-5 w-5 items-center justify-center rounded text-muted hover:bg-hover hover:text-foreground disabled:opacity-35 disabled:hover:bg-transparent"
        >
          <ChevronDown className="h-3 w-3" />
        </button>
        <button
          type="button"
          onPointerDown={stop}
          onClick={(event) => {
            event.stopPropagation();
            onToggleLock(layer.id);
          }}
          title={layer.locked ? t('map2d.unlockLayer') : t('map2d.lockLayer')}
          aria-label={layer.locked ? t('map2d.unlockLayer') : t('map2d.lockLayer')}
          className={`flex h-5 w-5 items-center justify-center rounded hover:bg-hover ${
            layer.locked ? 'text-accent' : 'text-muted hover:text-foreground'
          }`}
        >
          {layer.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
        </button>
        <button
          type="button"
          disabled={!canDelete}
          onPointerDown={stop}
          onClick={(event) => {
            event.stopPropagation();
            onDelete(layer.id);
          }}
          title={t('map2d.deleteLayer')}
          aria-label={t('map2d.deleteLayer')}
          className="flex h-5 w-5 items-center justify-center rounded text-muted hover:bg-danger-soft hover:text-danger disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-muted"
        >
          <Trash2 className="h-3 w-3" />
        </button>
      </div>
    </li>
  );
});

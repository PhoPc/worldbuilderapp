import { Lock, RotateCcw, Trash2, Unlock } from 'lucide-react';
import { SelectField } from '../../../shared/components/SelectField';
import { useTranslation } from '../../../shared/i18n';
import { Level3dMarkerInspector } from '../markers/Level3dMarkerInspector';
import { isGroupLocked, isItemEffectivelyLocked } from '../store/level3dGroupHelpers';
import { useLevel3dStore } from '../store/useLevel3dStore';
import type { MinimapTag } from '../types';
import { UvTileInput, Vec3InspectorGroup } from './InspectorNumericInputs';
import { Level3dLightInspector } from './Level3dLightInspector';
import { Level3dMorphInspector } from './Level3dMorphInspector';
import { Level3dMultiSelectInspector } from './Level3dMultiSelectInspector';
import { Level3dScatterPanel } from './Level3dScatterPanel';
import { Level3dSplineInspector } from './Level3dSplineInspector';
import { Level3dTextInspector } from './Level3dTextInspector';

export function Level3dInspectorPanel() {
  const { t } = useTranslation();

  const selectedIds = useLevel3dStore((state) => state.selectedIds);
  const groups = useLevel3dStore((state) => state.groups);
  const selectedObject = useLevel3dStore((state) =>
    state.objects.find((item) => item.id === state.selectedObjectId) ?? null,
  );
  const selectedLight = useLevel3dStore((state) =>
    state.lights.find((item) => item.id === state.selectedLightId) ?? null,
  );
  const selectedText = useLevel3dStore((state) =>
    state.texts.find((item) => item.id === state.selectedTextId) ?? null,
  );
  const selectedSpline = useLevel3dStore((state) =>
    state.splines.find((item) => item.id === state.selectedSplineId) ?? null,
  );
  const selectedScatter = useLevel3dStore((state) =>
    state.scatters.find((item) => item.id === state.selectedScatterId) ?? null,
  );
  const selectedMarker = useLevel3dStore((state) =>
    state.markers.find((item) => item.id === state.selectedMarkerId) ?? null,
  );
  const activeTool = useLevel3dStore((state) => state.activeTool);
  const textures = useLevel3dStore((state) => state.textures);

  const toggleItemLocked = useLevel3dStore((state) => state.toggleItemLocked);
  const toggleGroupLocked = useLevel3dStore((state) => state.toggleGroupLocked);
  const setObjectCsgOperation = useLevel3dStore((state) => state.setObjectCsgOperation);
  const updateObjectLive = useLevel3dStore((state) => state.updateObjectLive);
  const commitObjectChange = useLevel3dStore((state) => state.commitObjectChange);
  const removeTextureFromSelected = useLevel3dStore((state) => state.removeTextureFromSelected);
  const setSelectedTint = useLevel3dStore((state) => state.setSelectedTint);
  const setSelectedUvTileScale = useLevel3dStore((state) => state.setSelectedUvTileScale);
  const setSelectedMinimapTag = useLevel3dStore((state) => state.setSelectedMinimapTag);

  if (selectedIds.length > 1) {
    return <Level3dMultiSelectInspector />;
  }

  const activeItem = selectedLight ?? selectedText ?? selectedSpline ?? selectedScatter ?? selectedMarker ?? selectedObject;
  if (!activeItem) {
    if (activeTool === 'scatter') {
      return <Level3dScatterPanel />;
    }
    return (
      <section className="space-y-2">
        <h3 className="wb-section-title">{t('level3d.inspector')}</h3>
        <div className="rounded-[5px] border border-dashed border-border-strong bg-surface p-3 text-center text-[11px] leading-relaxed text-subtle">
          {t('level3d.noSelectionHint')}
        </div>
      </section>
    );
  }

  const locked = isItemEffectivelyLocked(activeItem, groups);
  const groupLocked = isGroupLocked(activeItem.groupId, groups);

  const lockedBanner = locked ? (
    <div className="flex items-center justify-between gap-2 rounded-[4px] border border-accent/40 bg-accent-soft px-2 py-1.5 text-[10px] text-foreground">
      <div className="flex min-w-0 items-center gap-1.5">
        <Lock className="h-3 w-3 shrink-0 text-accent" />
        <span className="truncate">{groupLocked ? t('outliner.groupLockedNotice') : t('outliner.itemLockedNotice')}</span>
      </div>
      <button
        type="button"
        onClick={() => {
          if (groupLocked && activeItem.groupId) toggleGroupLocked(activeItem.groupId);
          else toggleItemLocked(activeItem.id);
        }}
        className="flex h-5 shrink-0 items-center gap-1 rounded-[3px] border border-border-strong bg-surface px-1.5 text-[10px] font-medium hover:bg-hover"
      >
        <Unlock className="h-2.5 w-2.5" />
        <span>{t('outliner.unlock')}</span>
      </button>
    </div>
  ) : null;

  if (selectedLight) {
    return (
      <div className="space-y-2">
        {lockedBanner}
        <div className={locked ? 'pointer-events-none opacity-65' : ''}>
          <Level3dLightInspector light={selectedLight} />
        </div>
      </div>
    );
  }

  if (selectedText) {
    return (
      <div className="space-y-2">
        {lockedBanner}
        <div className={locked ? 'pointer-events-none opacity-65' : ''}>
          <Level3dTextInspector item={selectedText} />
        </div>
      </div>
    );
  }

  if (selectedSpline) {
    return (
      <div className="space-y-2">
        {lockedBanner}
        <div className={locked ? 'pointer-events-none opacity-65' : ''}>
          <Level3dSplineInspector spline={selectedSpline} />
        </div>
      </div>
    );
  }

  if (selectedScatter) {
    return (
      <div className="space-y-2">
        {lockedBanner}
        <div className={locked ? 'pointer-events-none opacity-65' : ''}>
          <Level3dScatterPanel />
        </div>
      </div>
    );
  }

  if (selectedMarker) {
    return (
      <div className="space-y-2">
        {lockedBanner}
        <div className={locked ? 'pointer-events-none opacity-65' : ''}>
          <Level3dMarkerInspector marker={selectedMarker} />
        </div>
      </div>
    );
  }

  if (activeTool === 'scatter') {
    return <Level3dScatterPanel />;
  }

  if (!selectedObject) return null;

  const minimapTags: ReadonlyArray<{ id: MinimapTag; label: string }> = [
    { id: 'wall', label: t('level3d.tagWall') },
    { id: 'cover', label: t('level3d.tagCover') },
    { id: 'floor', label: t('level3d.tagFloor') },
    { id: 'door', label: t('level3d.tagDoor') },
    { id: 'ceiling', label: t('level3d.tagCeiling') },
    { id: 'custom', label: t('level3d.tagCustom') },
  ];

  const assignedTexture = selectedObject.textureId
    ? textures.find((tex) => tex.id === selectedObject.textureId) ?? null
    : null;

  return (
    <div className="space-y-2">
      {lockedBanner}
      <section className={`space-y-2.5 ${locked ? 'pointer-events-none opacity-65' : ''}`}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="wb-section-title">{t('level3d.inspector')}</h3>
          <span className="truncate rounded-[3px] border border-border bg-input px-1.5 py-0.5 text-[10px] font-medium text-foreground">
            {selectedObject.name}
          </span>
        </div>

        <Vec3InspectorGroup
          object={selectedObject}
          field="position"
          label={t('level3d.objectLocation')}
          unit={t('common.meters')}
          step={0.1}
          onLiveChange={updateObjectLive}
          onCommit={commitObjectChange}
        />

        <Vec3InspectorGroup
          object={selectedObject}
          field="scale"
          label={t('level3d.scale')}
          unit={t('common.meters')}
          step={0.1}
          clampMin={0.05}
          onLiveChange={updateObjectLive}
          onCommit={commitObjectChange}
        />

        <Vec3InspectorGroup
          object={selectedObject}
          field="rotation"
          label={t('level3d.rotationDeg')}
          unit={t('common.degrees')}
          step={5}
          onLiveChange={updateObjectLive}
          onCommit={commitObjectChange}
        />

        <div className="space-y-2 border-t border-border pt-2">
          <span className="block text-[11px] font-medium text-muted">{t('level3d.selectedObjectTexture')}</span>
          <div className="flex items-center gap-2 rounded-[4px] border border-border bg-surface p-2">
            {assignedTexture ? (
              <img src={assignedTexture.previewUrl} alt={assignedTexture.name} className="h-9 w-9 shrink-0 rounded border border-border-strong object-cover" />
            ) : (
              <span
                className="h-9 w-9 shrink-0 rounded border border-border-strong"
                style={{ backgroundColor: selectedObject.colorTint.toLowerCase() === '#ffffff' ? '#9aa5b4' : selectedObject.colorTint }}
              />
            )}
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-medium text-foreground">{assignedTexture ? assignedTexture.name : t('level3d.noTexture')}</div>
              <div className="text-[10px] text-subtle">{t('level3d.uvTileHint')}</div>
            </div>
            {assignedTexture && (
              <button
                type="button"
                onClick={removeTextureFromSelected}
                title={t('level3d.removeTexture')}
                aria-label={t('level3d.removeTexture')}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-border text-muted hover:bg-danger-soft hover:text-danger"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <div className="space-y-1">
              <span className="block text-[10px] text-muted">{t('level3d.colorTint')}</span>
              <div className="flex h-7 items-center gap-1 rounded-[4px] border border-border-strong bg-input px-1">
                <input
                  type="color"
                  value={selectedObject.colorTint}
                  onChange={(event) => setSelectedTint(event.target.value)}
                  aria-label={t('level3d.colorTint')}
                  className="h-5 w-7 cursor-pointer border-0 bg-transparent p-0"
                />
                <span className="min-w-0 flex-1 truncate font-mono text-[10px] text-foreground uppercase">{selectedObject.colorTint}</span>
                {selectedObject.colorTint.toLowerCase() !== '#ffffff' && (
                  <button type="button" onClick={() => setSelectedTint('#ffffff')} title={t('level3d.resetTint')} aria-label={t('level3d.resetTint')} className="text-muted hover:text-foreground">
                    <RotateCcw className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
            <UvTileInput object={selectedObject} label={t('level3d.uvTileScale')} onLiveChange={(val) => updateObjectLive(selectedObject.id, { uvTileScale: val })} onCommit={setSelectedUvTileScale} />
          </div>
        </div>

        <div className="block space-y-1">
          <span className="block text-[11px] font-medium text-muted">{t('level3d.minimapTag')}</span>
          <SelectField
            size="sm"
            ariaLabel={t('level3d.minimapTag')}
            value={selectedObject.minimapTag}
            onChange={(val) => setSelectedMinimapTag(val as MinimapTag)}
            options={minimapTags.map((tag) => ({ value: tag.id, label: tag.label }))}
          />
        </div>

        {(selectedObject.kind === 'cube' || selectedObject.kind === 'cylinder') && (
          <label className="flex cursor-pointer items-center justify-between rounded-[4px] border border-dashed border-accent/60 bg-accent-soft/40 px-2 py-1.5 text-[11px] font-medium text-foreground">
            <span>{t('csg.cutoutToggle')}</span>
            <input
              type="checkbox"
              checked={selectedObject.csgOperation === 'subtract'}
              onChange={(event) => setObjectCsgOperation(selectedObject.id, event.target.checked ? 'subtract' : 'none')}
            />
          </label>
        )}

        <Level3dMorphInspector object={selectedObject} />
      </section>
    </div>
  );
}

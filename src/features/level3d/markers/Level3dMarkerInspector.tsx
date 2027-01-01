import { useRef } from 'react';
import { Play, Square } from 'lucide-react';
import { SelectField } from '../../../shared/components/SelectField';
import { useTranslation } from '../../../shared/i18n';
import { useLevel3dStore } from '../store/useLevel3dStore';
import { MarkerPointsEditor, MarkerVec3Row } from './MarkerPointsEditor';
import { SPAWN_ROLE_COLORS, type CoverHeight, type CoverSide, type SceneMarker3d, type SpawnRole } from './markerTypes';

export function Level3dMarkerInspector({ marker }: { marker: SceneMarker3d }) {
  const { t } = useTranslation();
  const updateMarkerLive = useLevel3dStore((s) => s.updateMarkerLive);
  const commitMarkerChange = useLevel3dStore((s) => s.commitMarkerChange);
  const patrolPreviewMarkerId = useLevel3dStore((s) => s.patrolPreviewMarkerId);
  const setPatrolPreviewMarkerId = useLevel3dStore((s) => s.setPatrolPreviewMarkerId);

  const tagBeforeRef = useRef<string | null>(null);
  const eventBeforeRef = useRef<string | null>(null);
  const notesBeforeRef = useRef<string | null>(null);
  const colorBeforeRef = useRef<string | null>(null);

  const isPreviewing = marker.kind === 'patrol' && patrolPreviewMarkerId === marker.id;

  const roles: ReadonlyArray<{ value: SpawnRole; label: string }> = [
    { value: 'player', label: t('markers.rolePlayer') },
    { value: 'enemy', label: t('markers.roleEnemy') },
    { value: 'npc', label: t('markers.roleNpc') },
    { value: 'objective', label: t('markers.roleObjective') },
  ];

  const coverSides: ReadonlyArray<{ value: CoverSide; label: string }> = [
    { value: 'both', label: t('markers.sideBoth') },
    { value: 'left', label: t('markers.sideLeft') },
    { value: 'right', label: t('markers.sideRight') },
  ];

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="wb-section-title">{t('markers.inspectorTitle')}</h3>
        <span className="truncate rounded-[3px] border border-accent/40 bg-accent-soft px-1.5 py-0.5 text-[10px] font-medium text-foreground">
          {marker.name}
        </span>
      </div>

      {/* Common Tag + Color */}
      <div className="grid grid-cols-3 gap-1.5">
        <label className="col-span-2 space-y-1">
          <span className="block text-[10px] text-muted">{t('markers.tag')}</span>
          <input
            type="text" value={marker.tag}
            onKeyDown={(e) => e.stopPropagation()}
            onFocus={() => { tagBeforeRef.current = marker.tag; }}
            onChange={(e) => updateMarkerLive(marker.id, { tag: e.target.value })}
            onBlur={() => {
              if (tagBeforeRef.current !== null && tagBeforeRef.current !== marker.tag) {
                commitMarkerChange(marker.id, { tag: tagBeforeRef.current }, { tag: marker.tag });
              }
              tagBeforeRef.current = null;
            }}
            className="h-7 w-full rounded-[4px] border border-border-strong bg-input px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent"
          />
        </label>
        <div className="space-y-1">
          <span className="block text-[10px] text-muted">{t('level3d.lightColor')}</span>
          <div className="flex h-7 items-center gap-1 rounded-[4px] border border-border-strong bg-input px-1">
            <input
              type="color" value={marker.color}
              aria-label={t('level3d.lightColor')}
              onFocus={() => { colorBeforeRef.current = marker.color; }}
              onChange={(e) => updateMarkerLive(marker.id, { color: e.target.value })}
              onBlur={() => {
                if (colorBeforeRef.current && colorBeforeRef.current !== marker.color) {
                  commitMarkerChange(marker.id, { color: colorBeforeRef.current }, { color: marker.color });
                }
                colorBeforeRef.current = null;
              }}
              className="h-5 w-7 cursor-pointer border-0 bg-transparent p-0"
            />
            <span className="truncate font-mono text-[9px] uppercase text-foreground">{marker.color}</span>
          </div>
        </div>
      </div>

      {/* Spawn */}
      {marker.kind === 'spawn' && (
        <div className="space-y-2 border-t border-border pt-2">
          <div className="space-y-1">
            <span className="block text-[10px] text-muted">{t('markers.role')}</span>
            <SelectField
              size="sm" ariaLabel={t('markers.role')} value={marker.role}
              onChange={(val) => {
                const nextRole = val as SpawnRole;
                const autoColor = SPAWN_ROLE_COLORS[marker.role] === marker.color ? SPAWN_ROLE_COLORS[nextRole] : marker.color;
                commitMarkerChange(marker.id, { role: marker.role, color: marker.color }, { role: nextRole, color: autoColor });
              }}
              options={roles}
            />
          </div>
          <MarkerVec3Row
            label={t('level3d.objectLocation')} value={marker.position} step={0.25}
            onLive={(next) => updateMarkerLive(marker.id, { position: next })}
            onCommit={(before, after) => commitMarkerChange(marker.id, { position: before }, { position: after })}
          />
          <label className="block space-y-1">
            <span className="block text-[10px] text-muted">{t('markers.rotationY')} (°)</span>
            <input
              type="number" step={15} value={marker.rotationY}
              onKeyDown={(e) => e.stopPropagation()}
              onChange={(e) => updateMarkerLive(marker.id, { rotationY: Number(e.target.value) || 0 })}
              onBlur={(e) => commitMarkerChange(marker.id, { rotationY: marker.rotationY }, { rotationY: Number(e.target.value) || 0 })}
              className="h-7 w-full rounded-[4px] border border-border-strong bg-input px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent"
            />
          </label>
        </div>
      )}

      {/* Trigger */}
      {marker.kind === 'trigger' && (
        <div className="space-y-2 border-t border-border pt-2">
          <label className="block space-y-1">
            <span className="block text-[10px] text-muted">{t('markers.eventTag')}</span>
            <input
              type="text" value={marker.eventTag}
              onKeyDown={(e) => e.stopPropagation()}
              onFocus={() => { eventBeforeRef.current = marker.eventTag; }}
              onChange={(e) => updateMarkerLive(marker.id, { eventTag: e.target.value })}
              onBlur={() => {
                if (eventBeforeRef.current !== null && eventBeforeRef.current !== marker.eventTag) {
                  commitMarkerChange(marker.id, { eventTag: eventBeforeRef.current }, { eventTag: marker.eventTag });
                }
                eventBeforeRef.current = null;
              }}
              className="h-7 w-full rounded-[4px] border border-border-strong bg-input px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent"
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between rounded-[4px] border border-border bg-surface px-2 py-1.5 text-[11px] text-foreground">
            <span>{t('markers.triggerOnce')}</span>
            <input
              type="checkbox" checked={marker.triggerOnce}
              onChange={(e) => commitMarkerChange(marker.id, { triggerOnce: marker.triggerOnce }, { triggerOnce: e.target.checked })}
              className="accent-accent"
            />
          </label>
          <MarkerVec3Row label={t('level3d.objectLocation')} value={marker.position} step={0.25} onLive={(next) => updateMarkerLive(marker.id, { position: next })} onCommit={(b, a) => commitMarkerChange(marker.id, { position: b }, { position: a })} />
          <MarkerVec3Row label={t('level3d.scale')} value={marker.scale} step={0.25} min={0.1} onLive={(next) => updateMarkerLive(marker.id, { scale: next })} onCommit={(b, a) => commitMarkerChange(marker.id, { scale: b }, { scale: a })} />
          <MarkerVec3Row label={t('level3d.rotationDeg')} value={marker.rotation} step={5} onLive={(next) => updateMarkerLive(marker.id, { rotation: next })} onCommit={(b, a) => commitMarkerChange(marker.id, { rotation: b }, { rotation: a })} />
        </div>
      )}

      {/* Cover */}
      {marker.kind === 'cover' && (
        <div className="space-y-2 border-t border-border pt-2">
          <div className="space-y-1">
            <span className="block text-[10px] text-muted">{t('markers.coverHeight')}</span>
            <div className="grid grid-cols-2 gap-1">
              {(['low', 'high'] as CoverHeight[]).map((h) => (
                <button
                  key={h} type="button"
                  onClick={() => commitMarkerChange(marker.id, { coverHeight: marker.coverHeight }, { coverHeight: h })}
                  className={`h-7 rounded-[4px] border text-[10px] font-medium ${
                    marker.coverHeight === h ? 'border-accent bg-accent-soft text-foreground' : 'border-border bg-surface text-muted hover:bg-hover'
                  }`}
                >
                  {h === 'low' ? t('markers.coverLow') : t('markers.coverHigh')}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1">
            <span className="block text-[10px] text-muted">{t('markers.coverSide')}</span>
            <div className="grid grid-cols-3 gap-1">
              {coverSides.map((sd) => (
                <button
                  key={sd.value} type="button"
                  onClick={() => commitMarkerChange(marker.id, { side: marker.side }, { side: sd.value })}
                  className={`h-7 rounded-[4px] border text-[10px] font-medium ${
                    marker.side === sd.value ? 'border-accent bg-accent-soft text-foreground' : 'border-border bg-surface text-muted hover:bg-hover'
                  }`}
                >
                  {sd.label}
                </button>
              ))}
            </div>
          </div>
          <MarkerPointsEditor marker={marker} />
        </div>
      )}

      {/* Patrol */}
      {marker.kind === 'patrol' && (
        <div className="space-y-2 border-t border-border pt-2">
          <button
            type="button"
            onClick={() => setPatrolPreviewMarkerId(isPreviewing ? null : marker.id)}
            className={`flex h-8 w-full items-center justify-center gap-1.5 rounded-[4px] border text-[11px] font-semibold ${
              isPreviewing
                ? 'border-accent bg-accent text-accent-foreground hover:bg-accent-hover'
                : 'border-accent/60 bg-accent-soft/50 text-foreground hover:border-accent hover:bg-accent-soft'
            }`}
          >
            {isPreviewing ? <Square className="h-3 w-3" /> : <Play className="h-3.5 w-3.5" />}
            <span>{isPreviewing ? t('markers.stopPreview') : t('markers.previewRoute')}</span>
          </button>

          <label className="flex cursor-pointer items-center justify-between rounded-[4px] border border-border bg-surface px-2 py-1.5 text-[11px] text-foreground">
            <span>{t('markers.patrolClosed')}</span>
            <input
              type="checkbox" checked={marker.closed}
              onChange={(e) => commitMarkerChange(marker.id, { closed: marker.closed }, { closed: e.target.checked })}
              className="accent-accent"
            />
          </label>

          <div className="grid grid-cols-2 gap-1.5">
            <label className="space-y-1">
              <span className="block text-[10px] text-muted">{t('markers.waitSeconds')}</span>
              <input
                type="number" min={0} max={120} step={0.5} value={marker.waitSeconds}
                onKeyDown={(e) => e.stopPropagation()}
                onChange={(e) => updateMarkerLive(marker.id, { waitSeconds: Number(e.target.value) })}
                onBlur={(e) => commitMarkerChange(marker.id, { waitSeconds: marker.waitSeconds }, { waitSeconds: Number(e.target.value) })}
                className="h-7 w-full rounded-[4px] border border-border-strong bg-input px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-[10px] text-muted">{t('markers.moveSpeed')}</span>
              <input
                type="number" min={0.1} max={50} step={0.5} value={marker.moveSpeed}
                onKeyDown={(e) => e.stopPropagation()}
                onChange={(e) => updateMarkerLive(marker.id, { moveSpeed: Number(e.target.value) })}
                onBlur={(e) => commitMarkerChange(marker.id, { moveSpeed: marker.moveSpeed }, { moveSpeed: Number(e.target.value) })}
                className="h-7 w-full rounded-[4px] border border-border-strong bg-input px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent"
              />
            </label>
          </div>
          <MarkerPointsEditor marker={marker} />
        </div>
      )}

      {/* Common Notes */}
      <label className="block space-y-1 border-t border-border pt-2">
        <span className="block text-[10px] text-muted">{t('markers.notes')}</span>
        <textarea
          rows={2} value={marker.notes ?? ''}
          onKeyDown={(e) => e.stopPropagation()}
          onFocus={() => { notesBeforeRef.current = marker.notes ?? ''; }}
          onChange={(e) => updateMarkerLive(marker.id, { notes: e.target.value })}
          onBlur={() => {
            const cur = marker.notes ?? '';
            if (notesBeforeRef.current !== null && notesBeforeRef.current !== cur) {
              commitMarkerChange(marker.id, { notes: notesBeforeRef.current }, { notes: cur });
            }
            notesBeforeRef.current = null;
          }}
          placeholder={t('markers.notesPlaceholder')}
          className="w-full resize-none rounded-[4px] border border-border-strong bg-input px-2 py-1.5 text-[11px] text-foreground placeholder:text-subtle outline-none focus:border-accent"
        />
      </label>
    </section>
  );
}

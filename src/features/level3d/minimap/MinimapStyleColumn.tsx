import { useTranslation } from '../../../shared/i18n';
import type { MinimapTag } from '../types';
import {
  MINIMAP_TAG_ORDER,
  type MinimapRenderStyle,
  type MinimapSettings,
  type TagRenderConfig,
} from './minimapTypes';

interface MinimapStyleColumnProps {
  settings: MinimapSettings;
  onUpdate: (patch: Partial<MinimapSettings>) => void;
}

export function MinimapStyleColumn({ settings, onUpdate }: MinimapStyleColumnProps) {
  const { t } = useTranslation();

  const styles: ReadonlyArray<{ id: MinimapRenderStyle; label: string; desc: string }> = [
    { id: 'tactical', label: t('minimap.styleTactical'), desc: t('minimap.styleTacticalDesc') },
    { id: 'shaded', label: t('minimap.styleShaded'), desc: t('minimap.styleShadedDesc') },
    { id: 'mask', label: t('minimap.styleMask'), desc: t('minimap.styleMaskDesc') },
  ];

  const tagLabels: Record<MinimapTag, string> = {
    wall: t('level3d.tagWall'),
    cover: t('level3d.tagCover'),
    floor: t('level3d.tagFloor'),
    door: t('level3d.tagDoor'),
    ceiling: t('level3d.tagCeiling'),
    custom: t('level3d.tagCustom'),
  };

  const updateTag = (tag: MinimapTag, patch: Partial<TagRenderConfig>) => {
    onUpdate({
      tags: {
        ...settings.tags,
        [tag]: { ...settings.tags[tag], ...patch },
      },
    });
  };

  const handleStyleChange = (renderStyle: MinimapRenderStyle) => {
    onUpdate({
      renderStyle,
      format: renderStyle === 'shaded' && settings.format === 'svg' ? 'png' : settings.format,
    });
  };

  return (
    <div className="space-y-3 text-xs">
      <div className="space-y-1.5">
        <span className="block text-[11px] font-semibold tracking-wider text-muted uppercase">
          {t('minimap.renderStyle')}
        </span>
        <div className="space-y-1">
          {styles.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleStyleChange(item.id)}
              className={`flex w-full flex-col items-start rounded-md border px-2.5 py-1.5 text-left transition-colors ${
                settings.renderStyle === item.id
                  ? 'border-accent bg-accent-soft'
                  : 'border-border bg-surface hover:border-border-strong hover:bg-hover'
              }`}
            >
              <span className="text-[11px] font-semibold text-foreground">{item.label}</span>
              <span className="text-[10px] text-subtle">{item.desc}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5 border-t border-border pt-2.5">
        <span className="block text-[11px] font-semibold tracking-wider text-muted uppercase">
          {t('minimap.tagVisibility')}
        </span>
        <div className="space-y-1.5">
          {[...MINIMAP_TAG_ORDER].reverse().map((tag) => {
            const cfg = settings.tags[tag];
            return (
              <div
                key={tag}
                className="flex items-center gap-1.5 rounded-md border border-border bg-surface px-2 py-1"
              >
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={cfg.visible}
                    onChange={(event) => updateTag(tag, { visible: event.target.checked })}
                    className="h-3.5 w-3.5 shrink-0 accent-accent"
                  />
                  <span className="truncate text-[11px] font-medium text-foreground">
                    {tagLabels[tag]}
                  </span>
                </label>

                {settings.renderStyle === 'tactical' && (
                  <>
                    <input
                      type="color"
                      value={cfg.fillColor}
                      disabled={!cfg.visible}
                      title={t('minimap.fillColor')}
                      onChange={(event) => updateTag(tag, { fillColor: event.target.value })}
                      className="h-5 w-6 shrink-0 cursor-pointer rounded border border-border-strong bg-transparent p-0 disabled:opacity-40"
                    />
                    <input
                      type="number"
                      min={0}
                      max={8}
                      step={0.5}
                      value={cfg.strokeWidth}
                      disabled={!cfg.visible}
                      title={t('minimap.strokeWidth')}
                      onChange={(event) =>
                        updateTag(tag, {
                          strokeWidth: Math.max(0, Math.min(8, Number(event.target.value) || 0)),
                        })
                      }
                      className="h-5 w-11 shrink-0 rounded border border-border-strong bg-panel px-1 text-center font-mono text-[10px] text-foreground outline-none focus:border-accent disabled:opacity-40"
                    />
                  </>
                )}
              </div>
            );
          })}
        </div>
        {settings.renderStyle === 'tactical' && (
          <p className="text-[10px] text-subtle">{t('minimap.tagControlsHint')}</p>
        )}
      </div>
    </div>
  );
}

import { useRef } from 'react';
import { Bold, Plus } from 'lucide-react';
import { SelectField } from '../../../shared/components/SelectField';
import { useAppStore } from '../../../shared/store/useAppStore';
import { useTranslation } from '../../../shared/i18n';
import { DEFAULT_3D_FONT_FAMILY, loadCustom3dFontFromFile } from '../scene/text3dFontRegistry';
import { useLevel3dStore } from '../store/useLevel3dStore';
import type { SceneText3d, TextOrientationMode, Vec3 } from '../types';

interface Level3dTextInspectorProps {
  item: SceneText3d;
}

export function Level3dTextInspector({ item }: Level3dTextInspectorProps) {
  const { t } = useTranslation();
  const showToast = useAppStore((s) => s.showToast);
  const fonts = useLevel3dStore((s) => s.fonts);
  const addCustomFont = useLevel3dStore((s) => s.addCustomFont);
  const updateTextLive = useLevel3dStore((s) => s.updateTextLive);
  const commitTextChange = useLevel3dStore((s) => s.commitTextChange);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textBeforeRef = useRef<string | null>(null);
  const vecBeforeRef = useRef<Vec3 | null>(null);

  const activeFontFamily = item.fontFamily?.trim() || DEFAULT_3D_FONT_FAMILY;
  const isBold = item.fontWeight !== 'normal';

  const updateVec = (field: 'position' | 'rotation' | 'scale', axis: 'x' | 'y' | 'z', raw: string) => {
    const val = Number(raw);
    if (!Number.isFinite(val)) return;
    updateTextLive(item.id, { [field]: { ...item[field], [axis]: val } });
  };

  const handleFontUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const font = await loadCustom3dFontFromFile(file);
      addCustomFont(font);
      commitTextChange(item.id, { fontFamily: activeFontFamily }, { fontFamily: font.family });
      showToast(t('level3d.fontAdded', { name: font.label }));
    } catch {
      showToast(t('level3d.fontLoadError'));
    }
  };

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="wb-section-title">
          {t('level3d.inspector')}
        </h3>
        <span className="truncate rounded-[3px] border border-border bg-input px-1.5 py-0.5 text-[10px] font-medium text-foreground">
          {item.name}
        </span>
      </div>

      <label className="block space-y-1">
        <span className="block text-[11px] font-medium text-muted">{t('level3d.textContent')}</span>
        <textarea
          rows={2}
          value={item.text}
          onFocus={() => {
            textBeforeRef.current = item.text;
          }}
          onChange={(e) => updateTextLive(item.id, { text: e.target.value })}
          onBlur={() => {
            if (textBeforeRef.current !== null && textBeforeRef.current !== item.text) {
              commitTextChange(item.id, { text: textBeforeRef.current }, { text: item.text });
            }
            textBeforeRef.current = null;
          }}
          className="w-full resize-none rounded-[4px] border border-border-strong bg-input px-2 py-1 text-xs text-foreground outline-none focus:border-accent"
        />
      </label>

      <div className="space-y-1">
        <span className="block text-[10px] font-medium text-muted">{t('level3d.textFont')}</span>
        <input
          ref={fileInputRef}
          type="file"
          accept=".ttf,.otf,.woff2"
          onChange={(e) => void handleFontUpload(e)}
          className="hidden"
        />
        <div className="flex items-center gap-1">
          <SelectField
            size="sm"
            className="flex-1"
            ariaLabel={t('level3d.textFont')}
            value={activeFontFamily}
            onChange={(val) =>
              commitTextChange(item.id, { fontFamily: activeFontFamily }, { fontFamily: val })
            }
            options={fonts.map((f) => ({
              value: f.family,
              label: f.label,
              style: { fontFamily: f.family },
            }))}
          />
          <button
            type="button"
            onClick={() =>
              commitTextChange(
                item.id,
                { fontWeight: isBold ? 'bold' : 'normal' },
                { fontWeight: isBold ? 'normal' : 'bold' },
              )
            }
            title={t('level3d.textBold')}
            aria-label={t('level3d.textBold')}
            aria-pressed={isBold}
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded border ${
              isBold
                ? 'border-accent bg-accent-soft text-foreground'
                : 'border-border-strong bg-surface text-muted hover:bg-hover hover:text-foreground'
            }`}
          >
            <Bold className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title={t('level3d.addFont')}
            aria-label={t('level3d.addFont')}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-border-strong bg-surface text-foreground hover:border-accent hover:bg-accent-soft"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {(['position', 'rotation', 'scale'] as const).map((field) => (
        <div key={field} className="space-y-1">
          <span className="block text-[10px] font-medium text-muted">
            {field === 'position'
              ? t('level3d.objectLocation')
              : field === 'rotation'
                ? t('level3d.rotationDeg')
                : t('level3d.scale')}
          </span>
          <div className="grid grid-cols-3 gap-1">
            {(['x', 'y', 'z'] as const).map((axis) => (
              <label
                key={axis}
                className={`flex h-6 items-center overflow-hidden rounded-[4px] border border-border-strong border-l-2 bg-input focus-within:border-accent ${
                  axis === 'x' ? 'border-l-axis-x' : axis === 'y' ? 'border-l-axis-y' : 'border-l-axis-z'
                }`}
              >
                <span className={`px-1 font-mono text-[9px] font-bold uppercase ${axis === 'x' ? 'text-axis-x' : axis === 'y' ? 'text-axis-y' : 'text-axis-z'}`}>{axis}</span>
                <input
                  type="number"
                  step={field === 'rotation' ? 5 : 0.1}
                  value={item[field][axis]}
                  onFocus={() => {
                    vecBeforeRef.current = { ...item[field] };
                  }}
                  onChange={(e) => updateVec(field, axis, e.target.value)}
                  onBlur={() => {
                    if (vecBeforeRef.current) {
                      commitTextChange(item.id, { [field]: vecBeforeRef.current }, { [field]: item[field] });
                      vecBeforeRef.current = null;
                    }
                  }}
                  className="h-full min-w-0 flex-1 bg-transparent px-1 font-mono text-[10px] text-foreground outline-none"
                />
              </label>
            ))}
          </div>
        </div>
      ))}

      <div className="grid grid-cols-2 gap-1.5 border-t border-border pt-2">
        <label className="space-y-1">
          <span className="block text-[10px] text-muted">{t('level3d.textFontSize')}</span>
          <input
            type="number"
            min={12}
            max={64}
            value={item.fontSize}
            onChange={(e) => {
              const v = Math.max(12, Math.min(64, Number(e.target.value) || 28));
              commitTextChange(item.id, { fontSize: item.fontSize }, { fontSize: v });
            }}
            className="h-7 w-full rounded-[4px] border border-border-strong bg-input px-2 font-mono text-[11px] text-foreground outline-none focus:border-accent"
          />
        </label>
        <div className="space-y-1">
          <span className="block text-[10px] text-muted">{t('level3d.textOrientation')}</span>
          <SelectField
            size="sm"
            ariaLabel={t('level3d.textOrientation')}
            value={item.orientation}
            onChange={(val) =>
              commitTextChange(
                item.id,
                { orientation: item.orientation },
                { orientation: val as TextOrientationMode },
              )
            }
            options={[
              { value: 'world', label: t('level3d.textWorld3d') },
              { value: 'billboard', label: t('level3d.textBillboard') },
            ]}
          />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        <label className="space-y-0.5 text-[10px] text-muted">
          <span className="block truncate">{t('level3d.textColor')}</span>
          <input
            type="color"
            value={item.color}
            onChange={(e) => commitTextChange(item.id, { color: item.color }, { color: e.target.value })}
            className="h-6 w-full cursor-pointer rounded border border-border-strong bg-transparent p-0"
          />
        </label>
        <label className="space-y-0.5 text-[10px] text-muted">
          <span className="block truncate">{t('level3d.textBg')}</span>
          <input
            type="color"
            value={item.bgColor}
            onChange={(e) => commitTextChange(item.id, { bgColor: item.bgColor }, { bgColor: e.target.value })}
            className="h-6 w-full cursor-pointer rounded border border-border-strong bg-transparent p-0"
          />
        </label>
        <label className={`space-y-0.5 text-[10px] text-muted ${item.showOutline === false ? 'opacity-45' : ''}`}>
          <span className="block truncate">{t('level3d.textOutline')}</span>
          <input
            type="color"
            disabled={item.showOutline === false}
            value={item.outlineColor}
            onChange={(e) =>
              commitTextChange(item.id, { outlineColor: item.outlineColor }, { outlineColor: e.target.value })
            }
            className="h-6 w-full cursor-pointer rounded border border-border-strong bg-transparent p-0 disabled:cursor-not-allowed"
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 border-t border-border pt-2">
        <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-foreground">
          <input
            type="checkbox"
            checked={item.showBackground}
            onChange={(e) =>
              commitTextChange(item.id, { showBackground: item.showBackground }, { showBackground: e.target.checked })
            }
            className="h-3.5 w-3.5 accent-accent"
          />
          <span className="truncate">{t('level3d.textBg')}</span>
        </label>
        <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-foreground">
          <input
            type="checkbox"
            checked={item.showOutline !== false}
            onChange={(e) =>
              commitTextChange(
                item.id,
                { showOutline: item.showOutline !== false },
                { showOutline: e.target.checked },
              )
            }
            className="h-3.5 w-3.5 accent-accent"
          />
          <span className="truncate">{t('level3d.textOutline')}</span>
        </label>
        <label className="col-span-2 flex cursor-pointer items-center gap-2 text-[11px] text-foreground">
          <input
            type="checkbox"
            checked={item.showOnMinimap !== false}
            onChange={(e) =>
              commitTextChange(
                item.id,
                { showOnMinimap: item.showOnMinimap !== false },
                { showOnMinimap: e.target.checked },
              )
            }
            className="h-3.5 w-3.5 accent-accent"
          />
          <span>{t('level3d.textShowMinimap')}</span>
        </label>
        <label className="col-span-2 flex cursor-pointer items-center gap-2 text-[11px] text-foreground">
          <input
            type="checkbox"
            checked={item.showInWalk}
            onChange={(e) =>
              commitTextChange(item.id, { showInWalk: item.showInWalk }, { showInWalk: e.target.checked })
            }
            className="h-3.5 w-3.5 accent-accent"
          />
          <span>{t('level3d.textShowWalk')}</span>
        </label>
      </div>
    </section>
  );
}

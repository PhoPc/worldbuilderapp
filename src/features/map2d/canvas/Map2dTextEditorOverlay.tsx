import { useEffect, useRef, useState } from 'react';
import { useTranslation } from '../../../shared/i18n';
import type { TextEditSession } from '../types';
import { useMap2dStore } from '../store/useMap2dStore';

interface Map2dTextEditorOverlayProps {
  session: TextEditSession;
  onClose: () => void;
}

export function Map2dTextEditorOverlay({ session, onClose }: Map2dTextEditorOverlayProps) {
  const { t } = useTranslation();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const committedRef = useRef(false);

  const panX = useMap2dStore((state) => state.panX);
  const panY = useMap2dStore((state) => state.panY);
  const zoom = useMap2dStore((state) => state.zoom);
  const writeFont = useMap2dStore((state) => state.writeFont);
  const writeSize = useMap2dStore((state) => state.writeSize);
  const writeOpacity = useMap2dStore((state) => state.writeOpacity);
  const selectedColorHex = useMap2dStore((state) => state.selectedColorHex);
  const existingNode = useMap2dStore((state) => {
    if (session.mode !== 'edit') return undefined;
    const found = state.objectNodes.find((item) => item.id === session.nodeId);
    return found?.type === 'text' ? found : undefined;
  });
  const addTextNode = useMap2dStore((state) => state.addTextNode);
  const updateTextNode = useMap2dStore((state) => state.updateTextNode);
  const deleteNode = useMap2dStore((state) => state.deleteNode);

  const [value, setValue] = useState(existingNode?.text ?? '');

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      const len = el.value.length;
      el.setSelectionRange(len, len);
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.width = 'auto';
    el.style.width = `${Math.max(110, el.scrollWidth + 16)}px`;
    el.style.height = `${Math.max(28, el.scrollHeight + 4)}px`;
  }, [value, zoom, writeSize, existingNode?.fontSize]);

  const scale = zoom / 100;
  const x = session.mode === 'create' ? session.x : (existingNode?.x ?? 0);
  const y = session.mode === 'create' ? session.y : (existingNode?.y ?? 0);
  const fontFamily = existingNode?.fontFamily ?? writeFont;
  const fontSize = (existingNode?.fontSize ?? writeSize) * scale;
  const fill = existingNode?.fill ?? selectedColorHex;
  const opacity = (existingNode?.opacity ?? writeOpacity) / 100;

  const commit = () => {
    if (committedRef.current) return;
    committedRef.current = true;
    const trimmed = value.trim();
    if (session.mode === 'create') {
      if (trimmed.length > 0) {
        addTextNode({
          layerId: session.layerId,
          text: trimmed,
          x: session.x,
          y: session.y,
          fontFamily: writeFont,
          fontSize: writeSize,
          fill: selectedColorHex,
          opacity: writeOpacity,
        });
      }
    } else if (existingNode) {
      if (trimmed.length === 0) {
        deleteNode(existingNode.id);
      } else if (trimmed !== existingNode.text) {
        updateTextNode(existingNode.id, { text: trimmed }, true);
      }
    }
    onClose();
  };

  const cancel = () => {
    committedRef.current = true;
    onClose();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      cancel();
      return;
    }
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      commit();
    }
  };

  return (
    <div
      className="absolute z-20 flex flex-col gap-1"
      style={{
        left: `${Math.round(panX + x * scale)}px`,
        top: `${Math.round(panY + y * scale)}px`,
      }}
    >
      <textarea
        ref={textareaRef}
        rows={1}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onBlur={commit}
        onKeyDown={handleKeyDown}
        placeholder={t('map2d.textPlaceholder')}
        style={{
          fontFamily,
          fontSize: `${Math.max(10, fontSize)}px`,
          color: fill,
          opacity: Math.max(0.2, opacity),
          lineHeight: 1.2,
        }}
        className="min-w-[110px] resize-none overflow-hidden rounded border border-dashed border-accent bg-panel/75 px-1.5 py-0.5 whitespace-pre outline-none backdrop-blur-[2px]"
      />
      <span className="pointer-events-none w-fit rounded border border-border bg-panel/95 px-1.5 py-0.5 text-[10px] text-muted shadow-sm">
        {t('map2d.textCommitHint')}
      </span>
    </div>
  );
}

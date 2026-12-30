import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Box, ChevronDown, FolderOpen, Home, Info, Map as MapIcon, Save, Settings } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { useTranslation } from '../i18n';

interface MainMenuProps {
  onNew3dProject: () => void;
  onNew2dProject?: () => void;
  onSaveAs?: () => void;
  onOpen2dProject?: () => void;
  onOpen3dProject?: () => void;
  onBackToHub?: () => void;
}

export function MainMenu({
  onNew3dProject,
  onNew2dProject,
  onSaveAs,
  onOpen2dProject,
  onOpen3dProject,
  onBackToHub,
}: MainMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number }>({ top: 44, left: 10 });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const { t } = useTranslation();

  const openNew2dModal = useAppStore((state) => state.openNew2dModal);
  const openSettingsModal = useAppStore((state) => state.openSettingsModal);
  const openAboutModal = useAppStore((state) => state.openAboutModal);
  const setActiveView = useAppStore((state) => state.setActiveView);

  const updateMenuPosition = useCallback(() => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    setPosition({
      top: Math.round(rect.bottom + 6),
      left: Math.max(6, Math.round(rect.left)),
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    updateMenuPosition();

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setIsOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    const handleReposition = () => updateMenuPosition();

    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isOpen, updateMenuPosition]);

  const runAction = (action?: () => void) => {
    setIsOpen(false);
    action?.();
  };

  return (
    <div className="relative shrink-0">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        className={`flex h-7 items-center gap-1 rounded-md border px-2.5 text-xs font-medium transition-colors ${
          isOpen
            ? 'border-accent bg-accent-soft text-foreground'
            : 'border-transparent bg-transparent text-foreground hover:bg-hover'
        }`}
      >
        <span>{t('common.main')}</span>
        <ChevronDown className="h-3.5 w-3.5 text-muted" />
      </button>

      {isOpen &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{ top: position.top, left: position.left }}
            className="fixed z-[9999] w-52 overflow-hidden rounded-lg border border-border-strong bg-elevated py-1 shadow-xl"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => runAction(onNew2dProject ?? openNew2dModal)}
              className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-xs text-foreground transition-colors hover:bg-hover"
            >
              <MapIcon className="h-3.5 w-3.5 text-muted" />
              <span>{t('menu.new2dProject')}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => runAction(onNew3dProject)}
              className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-xs text-foreground transition-colors hover:bg-hover"
            >
              <Box className="h-3.5 w-3.5 text-muted" />
              <span>{t('menu.new3dProject')}</span>
            </button>

            <div className="my-1 h-px bg-border" />

            <button
              type="button"
              role="menuitem"
              onClick={() => runAction(onSaveAs)}
              className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-xs text-foreground transition-colors hover:bg-hover"
            >
              <Save className="h-3.5 w-3.5 text-muted" />
              <span>{t('menu.saveAs')}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => runAction(onOpen2dProject)}
              className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-xs text-foreground transition-colors hover:bg-hover"
            >
              <FolderOpen className="h-3.5 w-3.5 text-muted" />
              <span>{t('menu.open2dProject')}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => runAction(onOpen3dProject)}
              className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-xs text-foreground transition-colors hover:bg-hover"
            >
              <FolderOpen className="h-3.5 w-3.5 text-muted" />
              <span>{t('menu.open3dProject')}</span>
            </button>

            <div className="my-1 h-px bg-border" />

            <button
              type="button"
              role="menuitem"
              onClick={() => runAction(() => openSettingsModal('general'))}
              className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-xs text-foreground transition-colors hover:bg-hover"
            >
              <Settings className="h-3.5 w-3.5 text-muted" />
              <span>{t('menu.preferences')}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => runAction(onBackToHub ?? (() => setActiveView('hub')))}
              className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-xs text-foreground transition-colors hover:bg-hover"
            >
              <Home className="h-3.5 w-3.5 text-muted" />
              <span>{t('menu.backToHub')}</span>
            </button>
            <div className="my-1 h-px bg-border" />
            <button
              type="button"
              role="menuitem"
              onClick={() => runAction(openAboutModal)}
              className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-xs text-foreground transition-colors hover:bg-hover"
            >
              <Info className="h-3.5 w-3.5 text-accent" />
              <span>{t('about.title')}</span>
            </button>
          </div>,
          document.body,
        )}
    </div>
  );
}

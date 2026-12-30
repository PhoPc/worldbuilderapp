import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
  style?: React.CSSProperties;
}

interface SelectFieldProps {
  value: string;
  options: ReadonlyArray<SelectOption>;
  onChange: (value: string) => void;
  ariaLabel?: string;
  size?: 'sm' | 'md';
  className?: string;
}

interface DropdownPosition {
  top: number;
  left: number;
  width: number;
  openUpward: boolean;
}

const ESTIMATED_MAX_MENU_H = 224;

export function SelectField({
  value,
  options,
  onChange,
  ariaLabel,
  size = 'sm',
  className = 'w-full',
}: SelectFieldProps) {
  const listboxId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [pos, setPos] = useState<DropdownPosition>({
    top: 0,
    left: 0,
    width: 120,
    openUpward: false,
  });

  const selectedOption = options.find((opt) => opt.value === value) ?? options[0];

  const computePosition = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const spaceBelow = window.innerHeight - rect.bottom - 8;
    const spaceAbove = rect.top - 8;
    const openUpward = spaceBelow < Math.min(ESTIMATED_MAX_MENU_H, options.length * 30 + 12) && spaceAbove > spaceBelow;
    const width = Math.max(rect.width, 96);
    const maxLeft = Math.max(8, window.innerWidth - width - 8);
    setPos({
      top: openUpward ? Math.max(8, rect.top - 4) : Math.min(window.innerHeight - 8, rect.bottom + 4),
      left: Math.min(Math.max(8, rect.left), maxLeft),
      width,
      openUpward,
    });
  }, [options.length]);

  useLayoutEffect(() => {
    if (!open) return;
    computePosition();
    const idx = options.findIndex((o) => o.value === value && !o.disabled);
    setActiveIndex(idx);
  }, [open, computePosition, options, value]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onScroll = (event: Event) => {
      if (event.target instanceof Node && menuRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    const onResize = () => setOpen(false);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener('mousedown', onPointerDown, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('mousedown', onPointerDown, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  const moveActive = (delta: number) => {
    if (options.length === 0) return;
    let next = activeIndex;
    for (let step = 0; step < options.length; step += 1) {
      next = (next + delta + options.length) % options.length;
      if (!options[next]?.disabled) {
        setActiveIndex(next);
        return;
      }
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) setOpen(true);
      else moveActive(1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) setOpen(true);
      else moveActive(-1);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
      } else {
        const chosen = options[activeIndex];
        if (chosen && !chosen.disabled) {
          onChange(chosen.value);
        }
        setOpen(false);
      }
    }
  };

  const heightClass = size === 'md' ? 'h-8 text-xs px-2.5 rounded-[4px]' : 'h-7 text-[11px] px-2 rounded-[4px]';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls={listboxId}
        aria-haspopup="listbox"
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={handleKeyDown}
        className={`inline-flex min-w-0 shrink-0 items-center justify-between gap-1.5 border border-border-strong bg-input py-0 text-foreground outline-none hover:border-accent/70 focus:border-accent ${heightClass} ${className}`}
      >
        <span className="block min-w-0 flex-1 -translate-y-[0.5px] truncate text-left leading-[1.2]" style={selectedOption?.style}>
          {selectedOption?.label ?? ''}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-muted transition-transform duration-100 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            style={{
              top: pos.top,
              left: pos.left,
              width: pos.width,
              transform: pos.openUpward ? 'translateY(-100%)' : undefined,
            }}
            className="wb-scroll fixed z-[10000] max-h-56 overflow-y-auto rounded-[5px] border border-border-strong bg-elevated p-1"
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isActive = idx === activeIndex;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={opt.disabled}
                  onMouseEnter={() => !opt.disabled && setActiveIndex(idx)}
                  onClick={() => {
                    if (opt.disabled) return;
                    onChange(opt.value);
                    setOpen(false);
                    triggerRef.current?.focus();
                  }}
                  style={opt.style}
                  className={`flex w-full items-center justify-between gap-2 rounded-[3px] px-2 py-1.5 text-left disabled:cursor-not-allowed disabled:opacity-40 ${
                    size === 'md' ? 'text-xs' : 'text-[11px]'
                  } ${
                    isSelected
                      ? 'bg-accent-soft font-medium text-foreground'
                      : isActive
                        ? 'bg-hover text-foreground'
                        : 'text-foreground hover:bg-hover'
                  }`}
                >
                  <span className="block min-w-0 flex-1 -translate-y-[0.5px] truncate leading-[1.2]">{opt.label}</span>
                  {isSelected && <Check className="h-3 w-3 shrink-0 text-accent" />}
                </button>
              );
            })}
          </div>,
          document.body,
        )}
    </>
  );
}

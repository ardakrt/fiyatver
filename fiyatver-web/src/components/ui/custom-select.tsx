'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, X } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
  group?: string;
  badge?: string;
  disabled?: boolean;
}

export interface CustomSelectProps {
  options: SelectOption[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  name?: string;
  id?: string;
  ariaLabel?: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  searchable?: boolean | 'auto';
  searchPlaceholder?: string;
  variant?: 'public' | 'admin';
  size?: 'sm' | 'md';
  align?: 'left' | 'right' | 'stretch';
  fullWidth?: boolean;
  minWidth?: number | string;
  className?: string;
  triggerClassName?: string;
}

type MenuCoords = {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  placement: 'bottom' | 'top';
};

export function CustomSelect({
  options,
  value,
  defaultValue,
  onChange,
  name,
  id,
  ariaLabel,
  placeholder = 'Seçin…',
  required = false,
  disabled = false,
  searchable = 'auto',
  searchPlaceholder = 'Ara...',
  variant = 'public',
  size = 'md',
  align = 'left',
  fullWidth = false,
  minWidth,
  className = '',
  triggerClassName = '',
}: CustomSelectProps) {
  const isControlled = value !== undefined;
  const [internalValue, setInternalValue] = useState<string>(defaultValue ?? options[0]?.value ?? '');
  const currentValue = isControlled ? value : internalValue;

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightIndex, setHighlightIndex] = useState(0);
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const [mounted, setMounted] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const generatedId = useId();
  const controlId = id ?? `fv-select-${generatedId}`;
  const listboxId = `${controlId}-listbox`;

  useEffect(() => {
    setMounted(true);
  }, []);

  // Sync uncontrolled internal state when defaultValue changes
  useEffect(() => {
    if (!isControlled && defaultValue !== undefined) {
      setInternalValue(defaultValue);
    }
  }, [defaultValue, isControlled]);

  // Reset uncontrolled internal value on parent <form> reset
  useEffect(() => {
    const form = rootRef.current?.closest('form');
    if (!form || isControlled) return;
    const handleReset = () => setInternalValue(defaultValue ?? options[0]?.value ?? '');
    form.addEventListener('reset', handleReset);
    return () => form.removeEventListener('reset', handleReset);
  }, [defaultValue, isControlled, options]);

  const showSearch = useMemo(() => {
    if (searchable === true) return true;
    if (searchable === false) return false;
    return options.length >= 10;
  }, [searchable, options.length]);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === currentValue),
    [options, currentValue]
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    if (!q) return options;
    return options.filter((opt) => {
      const text = `${opt.label} ${opt.group ?? ''} ${opt.badge ?? ''}`.toLocaleLowerCase('tr-TR');
      return text.includes(q);
    });
  }, [options, query]);

  const selectValue = useCallback(
    (nextValue: string) => {
      if (!isControlled) setInternalValue(nextValue);
      onChange?.(nextValue);
      setOpen(false);
      setQuery('');
      triggerRef.current?.focus();
    },
    [isControlled, onChange]
  );

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pad = 10;
    const gap = 6;

    const spaceBelow = vh - rect.bottom - pad - gap;
    const spaceAbove = rect.top - pad - gap;
    const preferTop = spaceBelow < 220 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(150, Math.min(340, preferTop ? spaceAbove : spaceBelow));

    const minMenuW = variant === 'admin' ? 180 : 210;
    const desiredWidth =
      align === 'stretch' || fullWidth ? rect.width : Math.max(rect.width, Math.min(vw - pad * 2, minMenuW));
    const maxWidth = vw - pad * 2;
    const width = Math.min(desiredWidth, maxWidth);

    let left = rect.left;
    if (align === 'right') {
      left = rect.right - width;
    }
    left = Math.max(pad, Math.min(left, vw - pad - width));

    const top = preferTop ? rect.top - gap : rect.bottom + gap;
    setCoords({
      top,
      left,
      width,
      maxHeight,
      placement: preferTop ? 'top' : 'bottom',
    });
  }, [align, fullWidth, variant]);

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const idx = Math.max(
      0,
      filteredOptions.findIndex((o) => o.value === currentValue && !o.disabled)
    );
    setHighlightIndex(idx);

    const onWindowScroll = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) return;
      updatePosition();
    };
    const onResize = () => updatePosition();
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
      setQuery('');
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        setQuery('');
        triggerRef.current?.focus();
      }
    };

    window.addEventListener('scroll', onWindowScroll, true);
    window.addEventListener('resize', onResize);
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown, { passive: true });
    document.addEventListener('keydown', onKeyDown);

    const raf = requestAnimationFrame(() => {
      if (showSearch) {
        searchInputRef.current?.focus();
      }
    });

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onWindowScroll, true);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, updatePosition, showSearch]); // eslint-disable-line react-hooks/exhaustive-deps

  // Reset highlight index when filter changes
  useEffect(() => {
    if (!open) return;
    const firstEnabled = filteredOptions.findIndex((o) => !o.disabled);
    setHighlightIndex(firstEnabled >= 0 ? firstEnabled : 0);
  }, [query, open]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep highlighted option visible in scrollable listbox
  useEffect(() => {
    if (!open || !listRef.current) return;
    const item = listRef.current.querySelector<HTMLElement>(`[data-opt-idx="${highlightIndex}"]`);
    item?.scrollIntoView({ block: 'nearest' });
  }, [highlightIndex, open]);

  const moveHighlight = (delta: number) => {
    if (filteredOptions.length === 0) return;
    let next = highlightIndex;
    for (let step = 0; step < filteredOptions.length; step++) {
      next = (next + delta + filteredOptions.length) % filteredOptions.length;
      if (!filteredOptions[next]?.disabled) {
        setHighlightIndex(next);
        return;
      }
    }
  };

  const handleKeyNavigation = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveHighlight(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveHighlight(-1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      const first = filteredOptions.findIndex((o) => !o.disabled);
      if (first >= 0) setHighlightIndex(first);
    } else if (e.key === 'End') {
      e.preventDefault();
      for (let i = filteredOptions.length - 1; i >= 0; i--) {
        if (!filteredOptions[i].disabled) {
          setHighlightIndex(i);
          break;
        }
      }
    } else if (e.key === 'Enter') {
      const target = filteredOptions[highlightIndex];
      if (target && !target.disabled) {
        e.preventDefault();
        selectValue(target.value);
      }
    } else if (e.key === 'Tab') {
      setOpen(false);
      setQuery('');
    }
  };

  const styleObj: React.CSSProperties | undefined = minWidth
    ? { minWidth: typeof minWidth === 'number' ? `${minWidth}px` : minWidth }
    : undefined;

  const hasGroups = useMemo(() => filteredOptions.some((o) => Boolean(o.group)), [filteredOptions]);

  return (
    <div
      ref={rootRef}
      className={`fv-select fv-select--${variant} fv-select--${size}${fullWidth ? ' fv-select--full' : ''}${open ? ' fv-select--open' : ''}${className ? ` ${className}` : ''}`}
      style={styleObj}
    >
      {name ? <input type="hidden" name={name} value={currentValue} /> : null}
      {required ? (
        <input
          tabIndex={-1}
          aria-hidden="true"
          required
          value={currentValue}
          onChange={() => {}}
          onInvalid={() => {
            setOpen(true);
            triggerRef.current?.focus();
          }}
          className="fv-select__req"
        />
      ) : null}

      <button
        ref={triggerRef}
        id={controlId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-label={ariaLabel}
        aria-required={required || undefined}
        disabled={disabled}
        className={`fv-select__trigger${triggerClassName ? ` ${triggerClassName}` : ''}`}
        onClick={() => {
          if (disabled) return;
          setOpen((prev) => {
            if (prev) setQuery('');
            return !prev;
          });
        }}
        onKeyDown={handleKeyNavigation}
      >
        <span className={`fv-select__label${!selectedOption || selectedOption.value === '' ? ' fv-select__label--muted' : ''}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown size={size === 'sm' ? 13 : 14} className="fv-select__chev" aria-hidden="true" />
      </button>

      {mounted && open && coords
        ? createPortal(
            <div
              ref={menuRef}
              className={`fv-select-menu fv-select-menu--${variant} fv-select-menu--${coords.placement}`}
              style={{
                top: coords.top,
                left: coords.left,
                width: coords.width,
              }}
              onKeyDown={handleKeyNavigation}
            >
              {showSearch ? (
                <div className="fv-select-menu__search">
                  <Search size={13} className="fv-select-menu__search-ico" aria-hidden="true" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={searchPlaceholder}
                    aria-label={searchPlaceholder}
                  />
                  {query ? (
                    <button
                      type="button"
                      className="fv-select-menu__clear"
                      aria-label="Aramayı temizle"
                      onClick={() => {
                        setQuery('');
                        searchInputRef.current?.focus();
                      }}
                    >
                      <X size={12} />
                    </button>
                  ) : null}
                </div>
              ) : null}

              <div
                ref={listRef}
                id={listboxId}
                role="listbox"
                aria-label={ariaLabel}
                className="fv-select-menu__list"
                style={{ maxHeight: coords.maxHeight }}
              >
                {filteredOptions.length === 0 ? (
                  <div className="fv-select-menu__empty">Eşleşen seçenek bulunamadı</div>
                ) : (
                  filteredOptions.map((opt, idx) => {
                    const prevGroup = idx > 0 ? filteredOptions[idx - 1]?.group : undefined;
                    const showGroupHeader = hasGroups && opt.group && opt.group !== prevGroup;
                    const isSelected = opt.value === currentValue;
                    const isHighlighted = idx === highlightIndex;

                    return (
                      <div key={`${opt.group ?? ''}:${opt.value}:${idx}`}>
                        {showGroupHeader ? <div className="fv-select-menu__group">{opt.group}</div> : null}
                        <button
                          type="button"
                          role="option"
                          data-opt-idx={idx}
                          aria-selected={isSelected}
                          disabled={opt.disabled}
                          className={`fv-select-menu__opt${isSelected ? ' is-selected' : ''}${isHighlighted ? ' is-active' : ''}`}
                          onMouseEnter={() => setHighlightIndex(idx)}
                          onClick={() => {
                            if (!opt.disabled) selectValue(opt.value);
                          }}
                        >
                          <span className="fv-select-menu__opt-main">
                            <span className="fv-select-menu__opt-label">{opt.label}</span>
                            {opt.badge ? <span className="fv-select-menu__opt-badge">{opt.badge}</span> : null}
                          </span>
                          <span className="fv-select-menu__check" aria-hidden="true">
                            {isSelected ? <Check size={13} strokeWidth={2.4} /> : null}
                          </span>
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>,
            document.body
          )
        : null}
    </div>
  );
}

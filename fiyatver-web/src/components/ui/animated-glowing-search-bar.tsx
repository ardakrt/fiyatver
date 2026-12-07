'use client';
import React, { useRef, useCallback } from 'react';
import { Search } from 'lucide-react';

/* ── Header trigger (tıklanınca spotlight açar) ── */
export const SearchComponent = ({ onClick }: { onClick?: () => void }) => {
  return (
    <div
      className="relative hidden md:flex items-center justify-center cursor-pointer group animated-search-trigger"
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter') onClick?.(); }}
      aria-label="Arama kutusu aç"
    >
      {/* Glow katmanları — animasyonlu border efekti */}
      <div className="absolute inset-0 z-[-1] overflow-hidden rounded-[10px] blur-[3px]
                before:absolute before:content-[''] before:z-[-2] before:w-[600px] before:h-[600px] before:bg-no-repeat before:top-1/2 before:left-1/2 before:-translate-x-1/2 before:-translate-y-1/2 before:rotate-[60deg]
                before:bg-[conic-gradient(#000,#404040_5%,#000_38%,#000_50%,#606060_60%,#000_87%)] before:transition-all before:duration-[2000ms]
                group-hover:before:rotate-[-120deg]" />
      <div className="absolute inset-0 z-[-1] overflow-hidden rounded-[10px] blur-[2px]
                before:absolute before:content-[''] before:z-[-2] before:w-[600px] before:h-[600px] before:bg-no-repeat before:top-1/2 before:left-1/2 before:-translate-x-1/2 before:-translate-y-1/2 before:rotate-[83deg]
                before:bg-[conic-gradient(rgba(0,0,0,0)_0%,#888,rgba(0,0,0,0)_8%,rgba(0,0,0,0)_50%,#aaa,rgba(0,0,0,0)_58%)] before:brightness-[1.4]
                before:transition-all before:duration-[2000ms] group-hover:before:rotate-[-97deg]" />
      <div className="absolute inset-[1px] z-[-1] overflow-hidden rounded-[9px] blur-[0.5px]
                before:absolute before:content-[''] before:z-[-2] before:w-[600px] before:h-[600px] before:bg-no-repeat before:top-1/2 before:left-1/2 before:-translate-x-1/2 before:-translate-y-1/2 before:rotate-[70deg]
                before:bg-[conic-gradient(#0a0a0a,#3a3a3a_5%,#0a0a0a_14%,#0a0a0a_50%,#555_60%,#0a0a0a_64%)] before:brightness-[1.3]
                before:transition-all before:duration-[2000ms] group-hover:before:rotate-[-110deg]" />

      {/* İçerik */}
      <div className="header-search-inner relative flex items-center gap-2 rounded-[10px] px-3 h-[38px] w-[150px]">
        <Search
          size={14}
          className="header-search-icon transition-colors duration-200 flex-shrink-0"
          strokeWidth={2.5}
        />
        <span className="header-search-text text-[13px] font-medium transition-colors duration-200 flex-1 truncate tracking-wide">
          Ara...
        </span>
        <kbd className="header-search-kbd flex items-center gap-[2px] px-[6px] py-[2px] rounded-[6px] text-[10.5px] font-mono leading-none transition-colors duration-200 flex-shrink-0">
          ⌘K
        </kbd>
      </div>
    </div>
  );
};

/* ── Hero arama kutusu (gerçek input, aynı animasyon) ── */
interface HeroSearchInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit?: (value: string) => void;
  onFocusChange?: (focused: boolean) => void;
  placeholder?: string;
}

export function HeroSearchInput({
  value,
  onChange,
  onSubmit,
  onFocusChange,
  placeholder = 'Ara...',
}: HeroSearchInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && value.trim()) { e.preventDefault(); onSubmit?.(value); }
    if (e.key === 'Escape') { onFocusChange?.(false); inputRef.current?.blur(); }
  }, [value, onSubmit, onFocusChange]);

  return (
    /* Sabit boyut: 560px × 64px — header'dakiyle aynı yapı, ölçeklendirilmiş */
    <div className="relative flex items-center justify-center group w-full animated-search-hero">
      {/* Glow katman 1 — outer */}
      <div className="absolute z-[-1] overflow-hidden inset-0 rounded-[20px] blur-[4px]
        before:absolute before:content-[''] before:z-[-2] before:w-[1400px] before:h-[1400px] before:bg-no-repeat before:top-1/2 before:left-1/2 before:-translate-x-1/2 before:-translate-y-1/2 before:rotate-[60deg]
        before:bg-[conic-gradient(#000,#404040_5%,#000_38%,#000_50%,#606060_60%,#000_87%)] before:transition-all before:duration-[2000ms]
        group-hover:before:rotate-[-120deg] group-focus-within:before:rotate-[420deg] group-focus-within:before:duration-[4000ms]" />
      {/* Glow katman 2,3,4 — mid */}
      <div className="absolute z-[-1] overflow-hidden inset-[2px] rounded-[19px] blur-[3px]
        before:absolute before:content-[''] before:z-[-2] before:w-[900px] before:h-[900px] before:bg-no-repeat before:top-1/2 before:left-1/2 before:-translate-x-1/2 before:-translate-y-1/2 before:rotate-[82deg]
        before:bg-[conic-gradient(rgba(0,0,0,0),#1a1a1a,rgba(0,0,0,0)_10%,rgba(0,0,0,0)_50%,#2a2a2a,rgba(0,0,0,0)_60%)] before:transition-all before:duration-[2000ms]
        group-hover:before:rotate-[-98deg] group-focus-within:before:rotate-[442deg] group-focus-within:before:duration-[4000ms]" />
      <div className="absolute z-[-1] overflow-hidden inset-[2px] rounded-[19px] blur-[3px]
        before:absolute before:content-[''] before:z-[-2] before:w-[900px] before:h-[900px] before:bg-no-repeat before:top-1/2 before:left-1/2 before:-translate-x-1/2 before:-translate-y-1/2 before:rotate-[82deg]
        before:bg-[conic-gradient(rgba(0,0,0,0),#1a1a1a,rgba(0,0,0,0)_10%,rgba(0,0,0,0)_50%,#2a2a2a,rgba(0,0,0,0)_60%)] before:transition-all before:duration-[2000ms]
        group-hover:before:rotate-[-98deg] group-focus-within:before:rotate-[442deg] group-focus-within:before:duration-[4000ms]" />
      <div className="absolute z-[-1] overflow-hidden inset-[2px] rounded-[19px] blur-[3px]
        before:absolute before:content-[''] before:z-[-2] before:w-[900px] before:h-[900px] before:bg-no-repeat before:top-1/2 before:left-1/2 before:-translate-x-1/2 before:-translate-y-1/2 before:rotate-[82deg]
        before:bg-[conic-gradient(rgba(0,0,0,0),#1a1a1a,rgba(0,0,0,0)_10%,rgba(0,0,0,0)_50%,#2a2a2a,rgba(0,0,0,0)_60%)] before:transition-all before:duration-[2000ms]
        group-hover:before:rotate-[-98deg] group-focus-within:before:rotate-[442deg] group-focus-within:before:duration-[4000ms]" />
      {/* Glow katman 5 — bright highlight */}
      <div className="absolute z-[-1] overflow-hidden inset-[3px] rounded-[18px] blur-[2px]
        before:absolute before:content-[''] before:z-[-2] before:w-[900px] before:h-[900px] before:bg-no-repeat before:top-1/2 before:left-1/2 before:-translate-x-1/2 before:-translate-y-1/2 before:rotate-[83deg]
        before:bg-[conic-gradient(rgba(0,0,0,0)_0%,#888888,rgba(0,0,0,0)_8%,rgba(0,0,0,0)_50%,#aaaaaa,rgba(0,0,0,0)_58%)] before:brightness-[1.4]
        before:transition-all before:duration-[2000ms] group-hover:before:rotate-[-97deg] group-focus-within:before:rotate-[443deg] group-focus-within:before:duration-[4000ms]" />
      {/* Glow katman 6 — inner */}
      <div className="absolute z-[-1] overflow-hidden inset-[4px] rounded-[17px] blur-[0.5px]
        before:absolute before:content-[''] before:z-[-2] before:w-[900px] before:h-[900px] before:bg-no-repeat before:top-1/2 before:left-1/2 before:-translate-x-1/2 before:-translate-y-1/2 before:rotate-[70deg]
        before:bg-[conic-gradient(#0a0a0a,#3a3a3a_5%,#0a0a0a_14%,#0a0a0a_50%,#555555_60%,#0a0a0a_64%)] before:brightness-[1.3]
        before:transition-all before:duration-[2000ms] group-hover:before:rotate-[-110deg] group-focus-within:before:rotate-[430deg] group-focus-within:before:duration-[4000ms]" />

      {/* İçerik: arama kutusu */}
      <div className="relative w-full">
        {/* Sol glow mask */}
        <div className="pointer-events-none absolute left-[5px] top-[10px] w-[30px] h-[20px] bg-white blur-2xl opacity-20 transition-all duration-[2000ms] group-hover:opacity-0 z-[1]" />

        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={e => onChange(e.target.value)}
          onFocus={() => onFocusChange?.(true)}
          onBlur={() => onFocusChange?.(false)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-label={placeholder}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          className="hero-search-input w-full border-none outline-none rounded-[20px] px-[1.25rem] py-[1rem] text-[0.95rem] font-medium"
        />
      </div>
    </div>
  );
}

export default SearchComponent;

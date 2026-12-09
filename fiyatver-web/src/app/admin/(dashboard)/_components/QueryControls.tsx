'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { Search, X } from 'lucide-react';
import { CustomSelect } from '@/components/ui/custom-select';

/** Updates one or more URL search params (resetting pagination) without scrolling. */
export function useQueryUpdater() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();

  const update = (changes: Record<string, string | null | undefined>, opts?: { keepPage?: boolean }) => {
    const sp = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v === null || v === undefined || v === '') sp.delete(k);
      else sp.set(k, v);
    }
    if (!opts?.keepPage) sp.delete('page');
    const qs = sp.toString();
    startTransition(() => {
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    });
  };

  return { update, pending, get: (k: string) => searchParams.get(k) };
}

export function SearchBox({ param = 'q', placeholder }: { param?: string; placeholder: string }) {
  const { update, get } = useQueryUpdater();
  const initial = get(param) ?? '';
  const [value, setValue] = useState(initial);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => update({ [param]: value.trim() || null }), 260);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- debounce only on value changes
  }, [value]);

  return (
    <label className="fa-search">
      <Search aria-hidden="true" />
      <input
        className="fa-input"
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
    </label>
  );
}

export interface ChipOption {
  value: string;
  label: string;
  count?: number;
}

/** Single-select chip group bound to a URL param. The first option with value '' means "all". */
export function ChipFilter({ param, options, label }: { param: string; options: ChipOption[]; label: string }) {
  const { update, get } = useQueryUpdater();
  const current = get(param) ?? '';
  return (
    <div className="fa-chips" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value || 'all'}
          type="button"
          className="fa-chip"
          aria-pressed={current === o.value}
          onClick={() => update({ [param]: o.value || null })}
        >
          {o.label}
          {typeof o.count === 'number' ? <span className="fa-chip__n">{o.count.toLocaleString('tr-TR')}</span> : null}
        </button>
      ))}
    </div>
  );
}

/** Segmented single-select bound to a URL param. */
export function SegFilter({ param, options, label }: { param: string; options: ChipOption[]; label: string }) {
  const { update, get } = useQueryUpdater();
  const current = get(param) ?? '';
  return (
    <div className="fa-seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value || 'all'}
          type="button"
          className="fa-seg__item"
          aria-pressed={current === o.value}
          onClick={() => update({ [param]: o.value || null })}
        >
          {o.label}
          {typeof o.count === 'number' ? <span className="fa-seg__n">{o.count.toLocaleString('tr-TR')}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function SelectFilter({
  param,
  options,
  label,
  allLabel,
}: {
  param: string;
  options: ChipOption[];
  label: string;
  allLabel: string;
}) {
  const { update, get } = useQueryUpdater();
  return (
    <CustomSelect
      variant="admin"
      size="sm"
      minWidth={150}
      ariaLabel={label}
      searchable="auto"
      searchPlaceholder="Filtrele..."
      value={get(param) ?? ''}
      onChange={(val) => update({ [param]: val || null })}
      options={[
        { value: '', label: allLabel },
        ...options.map((o) => ({
          value: o.value,
          label: o.label,
          badge: typeof o.count === 'number' ? String(o.count) : undefined,
        })),
      ]}
    />
  );
}

/** Clears all given params; only renders when any of them is set. */
export function ClearFilters({ params }: { params: string[] }) {
  const { update, get } = useQueryUpdater();
  if (!params.some((p) => get(p))) return null;
  return (
    <button
      type="button"
      className="fa-btn fa-btn--ghost fa-btn--sm"
      onClick={() => update(Object.fromEntries(params.map((p) => [p, null])))}
    >
      <X aria-hidden="true" />
      Filtreleri temizle
    </button>
  );
}


'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Car, CornerDownLeft, ExternalLink, LogOut, Menu, Moon, Search, Sun, Tag, X } from 'lucide-react';
import { logout } from '@/actions/auth';
import { NAV_GROUPS, NAV_ITEMS, matchNav } from '../_lib/nav';
import { initials } from '../_lib/format';
import { NAV_ICON } from './icons';
import { Dot, type Tone } from './ui';

interface ShellCtx {
  openNav: () => void;
  openPalette: () => void;
}
const ShellContext = createContext<ShellCtx>({ openNav: () => {}, openPalette: () => {} });
export const useShell = () => useContext(ShellContext);

export interface SidebarCounts {
  brands: number;
  models: number;
  trims: number;
  qualityIssues: number;
  syncFailures: number;
  users: number;
}

export interface ShellProps {
  user: { name: string; email: string | null };
  counts: SidebarCounts;
  pulse: { tone: Tone; text: string };
  brands: Array<{ id: string; name: string }>;
  children: ReactNode;
}

function useTheme() {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  useEffect(() => {
    const sync = () => setTheme(document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark');
    sync();
    window.addEventListener('theme-mode-change', sync);
    return () => window.removeEventListener('theme-mode-change', sync);
  }, []);
  const toggle = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', next);
      try {
        localStorage.setItem('theme-mode', next);
      } catch {
        /* storage blocked */
      }
      return next;
    });
  }, []);
  return { theme, toggle };
}

export function AdminShell({ user, counts, pulse, brands, children }: ShellProps) {
  const pathname = usePathname() || '/admin';
  const [navOpen, setNavOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const { theme, toggle } = useTheme();
  const active = matchNav(pathname);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- close the mobile drawer on navigation
    setNavOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
      if (e.key === 'Escape') setNavOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const ctx = useMemo<ShellCtx>(
    () => ({ openNav: () => setNavOpen(true), openPalette: () => setPaletteOpen(true) }),
    []
  );

  const badgeFor = (href: string): { n: number; tone?: 'warn' | 'err' } | null => {
    switch (href) {
      case '/admin/sync':
        return counts.syncFailures > 0 ? { n: counts.syncFailures, tone: 'err' } : null;
      case '/admin/quality':
        return counts.qualityIssues > 0 ? { n: counts.qualityIssues, tone: 'warn' } : null;
      case '/admin/brands':
        return { n: counts.brands };
      case '/admin/models':
        return { n: counts.models };
      case '/admin/trims':
        return { n: counts.trims };
      case '/admin/users':
        return { n: counts.users };
      default:
        return null;
    }
  };

  return (
    <ShellContext.Provider value={ctx}>
      <div className="fa-shell" data-nav-open={navOpen ? 'true' : undefined}>
        <aside className="fa-sidebar" aria-label="Yönetim menüsü">
          <div className="fa-brand">
            <Link href="/admin" className="fa-brand__link">
              <span className="fa-brand__mark" aria-hidden="true">
                FV
              </span>
              <span className="fa-brand__name">FiyatVer</span>
              <span className="fa-brand__tag">Yönetim</span>
            </Link>
            <button
              type="button"
              className="fa-btn fa-btn--ghost fa-btn--icon fa-btn--sm fa-sidebar__close"
              onClick={() => setNavOpen(false)}
              aria-label="Menüyü kapat"
            >
              <X aria-hidden="true" />
            </button>
          </div>

          <nav className="fa-nav">
            {NAV_GROUPS.map((group) => (
              <div className="fa-nav__group" key={group.label}>
                <div className="fa-nav__label">{group.label}</div>
                {group.items.map((item) => {
                  const Icon = NAV_ICON[item.icon];
                  const badge = badgeFor(item.href);
                  const isActive = active?.href === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="fa-nav__item"
                      aria-current={isActive ? 'page' : undefined}
                    >
                      <Icon aria-hidden="true" />
                      <span>{item.label}</span>
                      {badge ? (
                        <span className="fa-nav__meta">
                          <span className="fa-nav__count" data-tone={badge.tone}>
                            {badge.n.toLocaleString('tr-TR')}
                          </span>
                        </span>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className="fa-sidebar__foot">
            <Link href="/admin/sync" className="fa-pulse" title="Fiyat senkronizasyonu">
              <span className="fa-pulse__text">
                <Dot tone={pulse.tone} />
                <span>{pulse.text}</span>
              </span>
            </Link>
            <div className="fa-utils">
              <button
                type="button"
                className="fa-btn fa-btn--sm"
                style={{ flex: 1 }}
                onClick={toggle}
                aria-label={theme === 'light' ? 'Koyu temaya geç' : 'Açık temaya geç'}
              >
                {theme === 'light' ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}
                {theme === 'light' ? 'Koyu tema' : 'Açık tema'}
              </button>
              <a
                className="fa-btn fa-btn--sm fa-btn--icon"
                href="/"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Siteyi yeni sekmede aç"
                title="Siteyi aç"
              >
                <ExternalLink aria-hidden="true" />
              </a>
            </div>
            <div className="fa-account">
              <span className="fa-account__avatar" aria-hidden="true">
                {initials(user.name, 'A')}
              </span>
              <span className="fa-account__copy">
                <span className="fa-account__name">{user.name}</span>
                {user.email ? <span className="fa-account__mail">{user.email}</span> : null}
              </span>
              <form action={logout}>
                <button type="submit" className="fa-btn fa-btn--ghost fa-btn--icon fa-btn--sm" aria-label="Oturumu kapat" title="Oturumu kapat">
                  <LogOut aria-hidden="true" />
                </button>
              </form>
            </div>
          </div>
        </aside>

        {navOpen ? <div className="fa-scrim" onClick={() => setNavOpen(false)} aria-hidden="true" /> : null}

        <div className="fa-main">{children}</div>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} brands={brands} />
    </ShellContext.Provider>
  );
}

/* ─────────────── Topbar ─────────────── */

export function Topbar({ title, meta, actions }: { title: string; meta?: ReactNode; actions?: ReactNode }) {
  const { openNav, openPalette } = useShell();
  const [isMac, setIsMac] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- platform detection after hydration
    setIsMac(/Mac|iPhone|iPad/.test(navigator.platform));
  }, []);
  return (
    <header className="fa-topbar">
      <div className="fa-topbar__left">
        <button type="button" className="fa-btn fa-btn--icon fa-menu-btn" onClick={openNav} aria-label="Menüyü aç">
          <Menu aria-hidden="true" />
        </button>
        <h1 className="fa-topbar__title">{title}</h1>
        {meta ? (
          <>
            <span className="fa-topbar__divider" aria-hidden="true" />
            <span className="fa-topbar__meta">{meta}</span>
          </>
        ) : null}
      </div>
      <div className="fa-topbar__right">
        <button type="button" className="fa-search-trigger" onClick={openPalette} aria-label="Ara veya git">
          <Search size={15} aria-hidden="true" />
          <span>Ara veya git…</span>
          <kbd className="fa-kbd">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
        </button>
        {actions}
      </div>
    </header>
  );
}

/* ─────────────── Command palette ─────────────── */

interface PaletteItem {
  key: string;
  label: string;
  hint?: string;
  href: string;
  group: 'Sayfalar' | 'Markalar' | 'Modeller';
  icon: 'page' | 'brand' | 'model';
  pageIcon?: (typeof NAV_ITEMS)[number]['icon'];
}

function normalize(s: string) {
  return s.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function CommandPalette({
  open,
  onClose,
  brands,
}: {
  open: boolean;
  onClose: () => void;
  brands: Array<{ id: string; name: string }>;
}) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState('');
  const [remote, setRemote] = useState<PaletteItem[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      requestAnimationFrame(() => inputRef.current?.focus());
    } else if (!open && d.open) {
      d.close();
    }
  }, [open]);

  useEffect(() => {
    if (!open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reset palette state when it closes
      setQ('');
      setRemote([]);
    }
  }, [open]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- clear stale remote results
      setRemote([]);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/admin/search?q=${encodeURIComponent(term)}`, { signal: ctrl.signal });
        if (!res.ok) return;
        const data = (await res.json()) as { models: Array<{ id: string; name: string; brand: string }> };
        setRemote(
          data.models.map((m) => ({
            key: `m-${m.id}`,
            label: `${m.brand} ${m.name}`,
            hint: 'Model',
            href: `/admin/models/${m.id}`,
            group: 'Modeller',
            icon: 'model',
          }))
        );
      } catch {
        /* aborted */
      }
    }, 160);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  const items = useMemo<PaletteItem[]>(() => {
    const term = normalize(q.trim());
    const pages: PaletteItem[] = NAV_ITEMS.map((n) => ({
      key: n.href,
      label: n.label,
      hint: n.hint,
      href: n.href,
      group: 'Sayfalar',
      icon: 'page',
      pageIcon: n.icon,
    }));
    const extra: PaletteItem[] = [
      { key: 'new-brand', label: 'Yeni marka ekle', href: '/admin/brands/new', group: 'Sayfalar', icon: 'page', pageIcon: 'brands' },
      { key: 'new-model', label: 'Yeni model ekle', href: '/admin/models/new', group: 'Sayfalar', icon: 'page', pageIcon: 'models' },
      { key: 'new-trim', label: 'Yeni paket ve fiyat ekle', href: '/admin/trims/new', group: 'Sayfalar', icon: 'page', pageIcon: 'trims' },
    ];
    const brandItems: PaletteItem[] = brands.map((b) => ({
      key: `b-${b.id}`,
      label: b.name,
      hint: 'Marka',
      href: `/admin/brands/${b.id}`,
      group: 'Markalar',
      icon: 'brand',
    }));
    if (!term) return [...pages, ...extra];
    const match = (i: PaletteItem) => normalize(`${i.label} ${i.hint ?? ''}`).includes(term);
    return [...pages.filter(match), ...extra.filter(match), ...brandItems.filter(match).slice(0, 8), ...remote.slice(0, 10)];
  }, [q, brands, remote]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- keep highlight in range when results change
    setActiveIdx(0);
  }, [q, remote.length]);

  const go = (item: PaletteItem | undefined) => {
    if (!item) return;
    onClose();
    router.push(item.href);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(items.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      go(items[activeIdx]);
    }
  };

  let lastGroup = '';
  return (
    <dialog
      ref={dialogRef}
      className="fa-dialog fa-palette"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      aria-label="Ara veya git"
    >
      <div className="fa-palette__input">
        <Search aria-hidden="true" />
        <input
          ref={inputRef}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Sayfa, marka veya model ara…"
          aria-label="Arama"
        />
        <kbd className="fa-kbd">Esc</kbd>
      </div>
      <div className="fa-palette__list" role="listbox">
        {items.length === 0 ? (
          <div className="fa-palette__empty">“{q}” için sonuç yok.</div>
        ) : (
          items.map((item, idx) => {
            const header = item.group !== lastGroup ? item.group : null;
            lastGroup = item.group;
            const Icon = item.icon === 'page' && item.pageIcon ? NAV_ICON[item.pageIcon] : item.icon === 'brand' ? Tag : Car;
            return (
              <div key={item.key}>
                {header ? <div className="fa-palette__group">{header}</div> : null}
                <button
                  type="button"
                  role="option"
                  aria-selected={idx === activeIdx}
                  className="fa-palette__item"
                  data-active={idx === activeIdx ? 'true' : undefined}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => go(item)}
                >
                  <Icon aria-hidden="true" />
                  <span>{item.label}</span>
                  {idx === activeIdx ? <CornerDownLeft size={14} style={{ marginLeft: 'auto', opacity: 0.6 }} aria-hidden="true" /> : item.hint && item.icon === 'page' ? <small>{item.hint}</small> : null}
                </button>
              </div>
            );
          })
        )}
      </div>
    </dialog>
  );
}

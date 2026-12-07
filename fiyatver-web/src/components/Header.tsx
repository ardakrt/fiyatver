'use client';

import { useState, useEffect, useRef, useMemo, useCallback, useSyncExternalStore } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Home, Sun, Moon, Menu as MenuIcon, X, Car,
  GitCompareArrows, LayoutDashboard, LogOut, User, Heart, ChevronDown, Search,
  FileText, Tag, Flame, Calculator, Activity, Bell, BellRing, CheckCheck,
  TrendingDown, Truck, Sparkles, Bike
} from 'lucide-react';
import SearchComponent from '@/components/ui/animated-glowing-search-bar';
import { useToast } from '@/components/Toast';
import { triggerRouteStart } from '@/lib/route-transition';
import { clearGuestFavorites, getGuestFavoriteIds } from '@/lib/guest-favorites';
import useSWR from 'swr';

interface HeaderAuthUser {
  id: string;
  email: string;
  fullName: string | null;
  role: 'admin' | 'user';
  avatarUrl: string | null;
  createdAt: string;
}

interface HeaderAlertItem {
  id: string;
  modelId: string;
  targetPrice: number | null;
  baselinePrice: number;
  model: {
    name: string;
    slug: string;
    brand: { name: string; slug: string };
  };
}

interface HeaderNotifItem {
  id: string;
  title: string;
  message: string;
  href: string | null;
  isRead: boolean;
  createdAt: string;
}

interface HeaderAlertsPayload {
  authenticated?: boolean;
  alerts?: HeaderAlertItem[];
  notifications?: HeaderNotifItem[];
  unreadCount?: number;
}

const TL_FMT = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  maximumFractionDigits: 0,
});

const subscribeToClientRender = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

/* ── hide header on admin (except login/register) ── */
export default function Header() {
  const pathname = usePathname();
  if (pathname?.startsWith('/admin')) {
    return null;
  }
  return <HeaderInner pathname={pathname} />;
}

function isNavHrefActive(href: string, currentPath: string | null): boolean {
  if (!currentPath) return false;
  if (href === '/') return currentPath === '/';
  if (href === '/markalar') {
    return currentPath === '/markalar' || currentPath.startsWith('/fiyatlar/');
  }
  return currentPath === href || currentPath.startsWith(`${href}/`);
}

/* ── main header ── */
function HeaderInner({ pathname }: { pathname: string | null }) {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();
  const mounted = useSyncExternalStore(subscribeToClientRender, getClientSnapshot, getServerSnapshot);
  const [optimisticNav, setOptimisticNav] = useState<{
    fromPath: string | null;
    href: string;
  } | null>(null);
  const effectivePathname =
    optimisticNav && optimisticNav.fromPath === pathname ? optimisticNav.href : pathname;

  /* state */
  const [ready, setReady] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window === 'undefined') return 'dark';

    const storedTheme = window.localStorage.getItem('theme-mode');
    if (storedTheme === 'light' || storedTheme === 'dark') {
      return storedTheme;
    }

    const domTheme = window.document.documentElement.getAttribute('data-theme');
    if (domTheme === 'light' || domTheme === 'dark') {
      return domTheme;
    }

    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [user, setUser] = useState<HeaderAuthUser | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const { showToast, toastPromise } = useToast();
  const hasInitialized = useRef(false);

  const profileRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLDivElement>(null);
  const toolsRef = useRef<HTMLDivElement>(null);
  const prevPath = useRef(pathname);
  const spotlightInputRef = useRef<HTMLInputElement>(null);

  const { data: alertsPayload, mutate: mutateAlerts } = useSWR<HeaderAlertsPayload>(
    user ? '/api/alerts' : null,
    (url: string) => fetch(url).then((r) => r.json()),
    { revalidateOnFocus: false, dedupingInterval: 20_000 }
  );

  const unreadCount = alertsPayload?.unreadCount ?? 0;
  const userNotifs = alertsPayload?.notifications ?? [];
  const userAlerts = alertsPayload?.alerts ?? [];

  const markNotifRead = useCallback(async (notificationId?: string) => {
    try {
      await fetch('/api/alerts', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(notificationId ? { notificationId } : { markAll: true }),
      });
      await mutateAlerts();
    } catch {
      // silent
    }
  }, [mutateAlerts]);

  useEffect(() => {
    if (!mounted) return;
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme-mode', theme);
  }, [theme, mounted]);

  /* ── 2. scroll ── */
  useEffect(() => {
    const fn = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', fn, { passive: true });
    return () => window.removeEventListener('scroll', fn);
  }, []);

  /* ── 3. close menus on route change ── */
  useEffect(() => {
    if (prevPath.current !== pathname) {
      const timeoutId = window.setTimeout(() => {
        setMobileOpen(false);
        setProfileOpen(false);
        setBellOpen(false);
        setToolsOpen(false);
        setSearchOpen(false);
        setSearchQuery('');
      }, 0);
      prevPath.current = pathname;
      return () => window.clearTimeout(timeoutId);
    }

    prevPath.current = pathname;
  }, [pathname]);

  /* ── 4. click-outside for profile & notification dropdowns ── */
  useEffect(() => {
    const fn = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node))
        setProfileOpen(false);
      if (bellRef.current && !bellRef.current.contains(e.target as Node))
        setBellOpen(false);
      if (toolsRef.current && !toolsRef.current.contains(e.target as Node))
        setToolsOpen(false);
    };
    document.addEventListener('mousedown', fn);
    return () => document.removeEventListener('mousedown', fn);
  }, []);

  /* ── 5. auth ── */
  useEffect(() => {
    let alive = true;

    const initializeUser = async () => {
      try {
        const res = await fetch('/api/auth/me', { cache: 'no-store' });
        const data = (res.ok ? await res.json() : { authenticated: false, isAdmin: false, user: null }) as {
          authenticated?: boolean;
          isAdmin?: boolean;
          user?: HeaderAuthUser | null;
        };
        if (!alive) return;

        if (data.authenticated && data.user) {
          setUser(data.user);
          setIsAdmin(Boolean(data.isAdmin));

          const pendingGuestIds = getGuestFavoriteIds();
          if (pendingGuestIds.length > 0) {
            fetch('/api/favorites/sync', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ modelIds: pendingGuestIds }),
            })
              .then((r) => (r.ok ? r.json() : null))
              .then((syncRes) => {
                if (syncRes?.ok) {
                  clearGuestFavorites();
                  if (syncRes.mergedCount > 0) {
                    showToast(`${syncRes.mergedCount} yerel favori aracınız hesabınıza aktarıldı.`, { type: 'success' });
                  }
                }
              })
              .catch(() => {});
          }

          const flag = sessionStorage.getItem('fv_just_logged_in');
          let isJustLoggedIn = !!flag;

          if (typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search);
            if (params.get('logged_in') === '1') {
              isJustLoggedIn = true;
              const newUrl = window.location.pathname + window.location.search.replace(/([?&])logged_in=1&?/, '$1').replace(/[?&]$/, '');
              window.history.replaceState({}, '', newUrl);
            }
          }

          if (isJustLoggedIn) {
            if (flag) sessionStorage.removeItem('fv_just_logged_in');
            const name = data.user.fullName
              || data.user.email?.split('@')[0]
              || 'Kullanıcı';
            const avatarUrl = data.user.avatarUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=random`;
            setTimeout(() => showToast(`Merhaba, ${name}!`, { type: 'success', avatarUrl }), 350);
          }
        } else {
          setUser(null);
          setIsAdmin(false);
        }
      } catch {
        if (!alive) return;
        setUser(null);
        setIsAdmin(false);
      } finally {
        if (alive) {
          setReady(true);
          hasInitialized.current = true;
        }
      }
    };

    initializeUser();

    const onAuthChanged = () => { void initializeUser(); };
    window.addEventListener('fv-auth-changed', onAuthChanged);
    return () => {
      alive = false;
      window.removeEventListener('fv-auth-changed', onAuthChanged);
    };
  }, [showToast]);

  /* ── helpers ── */
  const toggle = useCallback(() => {
    setTheme(currentTheme => (currentTheme === 'light' ? 'dark' : 'light'));
  }, []);

  const logout = useCallback(async () => {
    setProfileOpen(false);
    setMobileOpen(false);

    await toastPromise(
      fetch('/api/auth/logout', { method: 'POST' }).then((res) => {
        if (!res.ok) throw new Error('Logout failed');
      }),
      {
        loading: 'Çıkış yapılıyor...',
        success: 'Çıkış yapıldı. Güle güle!',
        error: 'Çıkış yaparken bir hata oluştu.'
      }
    ).catch(console.error);

    setUser(null);
    setIsAdmin(false);
    window.dispatchEvent(new Event('fv-auth-changed'));
    setTimeout(() => { router.push('/'); router.refresh(); }, 500);
  }, [router, toastPromise]);

  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const { data: searchData, error: searchError, isLoading: isSearchDataLoading } = useSWR(
    debouncedSearchQuery.trim().length >= 2 ? `/api/search?q=${encodeURIComponent(debouncedSearchQuery)}` : null,
    (url: string) => fetch(url).then(res => res.json()),
    {
      revalidateOnFocus: false,
      dedupingInterval: 30_000,
      keepPreviousData: true,
    }
  );

  const searchResults = useMemo(() => {
    if (debouncedSearchQuery.trim().length < 2) return [];
    return Array.isArray(searchData) ? searchData : [];
  }, [debouncedSearchQuery, searchData]);

  const searchLoading = debouncedSearchQuery.trim().length >= 2 && isSearchDataLoading;

  useEffect(() => {
    if (debouncedSearchQuery.trim().length < 2) {
      return;
    }

    if (searchError) {
      showToast('Arama sırasında bir hata oluştu.', 'error');
      return;
    }

    if (!isSearchDataLoading) {
      const timeoutId = window.setTimeout(() => {
        setSelectedIdx(0);
      }, 0);

      return () => window.clearTimeout(timeoutId);
    }
  }, [debouncedSearchQuery, searchData, isSearchDataLoading, searchError, showToast]);

  /* ── 7. lock body scroll when spotlight open ── */
  useEffect(() => {
    if (searchOpen) {
      document.body.style.overflow = 'hidden';
      setTimeout(() => spotlightInputRef.current?.focus(), 50);
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [searchOpen]);

  /* ── 8. keyboard shortcut (Ctrl/Cmd + K) ── */
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setSearchOpen(o => !o);
      }
      if (e.key === 'Escape' && searchOpen) {
        setSearchOpen(false);
        setSearchQuery('');
      }
    };
    document.addEventListener('keydown', fn);
    return () => document.removeEventListener('keydown', fn);
  }, [searchOpen]);

  const handleSearchSelect = useCallback((href: string) => {
    setSearchOpen(false);
    setSearchQuery('');
    if (href !== pathname) {
      triggerRouteStart();
    }
    router.push(href);
  }, [router, pathname]);

  /* quick actions */
  const quickActions = useMemo(() => {
    const actions: Array<{ type: 'action'; label: string; sub: string; icon: React.ReactNode; action: () => void }> = [
      { type: 'action', label: theme === 'light' ? 'Koyu Temaya Geç' : 'Açık Temaya Geç', sub: 'Tema', icon: theme === 'light' ? <Moon size={18} /> : <Sun size={18} />, action: () => { toggle(); setSearchOpen(false); } },
      { type: 'action', label: 'Canlı Zam & İndirim Zaman Tüneli', sub: 'Bülten', icon: <TrendingDown size={18} />, action: () => handleSearchSelect('/fiyat-degisimleri') },
      { type: 'action', label: 'Hafif Ticari Araçlar Kataloğu', sub: 'Sınıf', icon: <Truck size={18} />, action: () => handleSearchSelect('/markalar?category=Ticari') },
      { type: 'action', label: '2026 ÖTV Muafiyetli Araçlar', sub: 'Kategori', icon: <Sparkles size={18} />, action: () => handleSearchSelect('/kategori/otv-muafiyetli-araclar') },
      { type: 'action', label: 'Ana Sayfa', sub: 'Sayfa', icon: <Home size={18} />, action: () => handleSearchSelect('/') },
      { type: 'action', label: 'Fırsatlar & Kampanyalar', sub: 'Sayfa', icon: <Flame size={18} />, action: () => handleSearchSelect('/firsatlar') },
      { type: 'action', label: 'Piyasa Endeksi & Top 10', sub: 'Analiz', icon: <Activity size={18} />, action: () => handleSearchSelect('/piyasa') },
      { type: 'action', label: '2026 MTV & TCO Maliyet Hesaplayıcı', sub: 'Hesaplayıcı', icon: <Calculator size={18} />, action: () => handleSearchSelect('/maliyet') },
      { type: 'action', label: 'Markalar', sub: 'Sayfa', icon: <Car size={18} />, action: () => handleSearchSelect('/markalar') },
      { type: 'action', label: '2026 Sıfır Motosiklet Fiyatları', sub: '20 Marka', icon: <Bike size={18} />, action: () => handleSearchSelect('/motosiklet') },
      { type: 'action', label: 'Karşılaştır', sub: 'Sayfa', icon: <GitCompareArrows size={18} />, action: () => handleSearchSelect('/karsilastir') },
      { type: 'action', label: 'Araç Öner', sub: 'Asistan', icon: <Search size={18} />, action: () => handleSearchSelect('/arac-oner') },
      { type: 'action', label: 'Favorilerim', sub: 'Sayfa', icon: <Heart size={18} />, action: () => handleSearchSelect('/favorilerim') },
    ];
    if (user) {
      actions.push(
        { type: 'action', label: 'Profil Ayarları', sub: 'Hesap', icon: <User size={18} />, action: () => handleSearchSelect('/profil') },
      );
      if (isAdmin) {
        actions.push(
          { type: 'action', label: 'Yönetim Paneli', sub: 'Hesap', icon: <LayoutDashboard size={18} />, action: () => handleSearchSelect('/admin') },
        );
      }
    }
    return actions;
  }, [theme, user, isAdmin, handleSearchSelect, toggle]);

  const filteredActions = useMemo(() => {
    if (!searchQuery) return quickActions;
    const q = searchQuery.toLowerCase();
    return quickActions.filter(a => a.label.toLowerCase().includes(q) || a.sub.toLowerCase().includes(q));
  }, [searchQuery, quickActions]);

  const allItems = useMemo(() => {
    const items: Array<{ label: string; action: () => void }> = [];
    searchResults.forEach(r => items.push({ label: r.label, action: () => handleSearchSelect(r.href) }));
    filteredActions.forEach(a => items.push({ label: a.label, action: a.action }));
    return items;
  }, [searchResults, filteredActions, handleSearchSelect]);

  const handleSpotlightKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSelectedIdx(i => (i + 1) % Math.max(allItems.length, 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSelectedIdx(i => (i - 1 + allItems.length) % Math.max(allItems.length, 1)); }
    else if (e.key === 'Enter' && allItems.length > 0) { e.preventDefault(); allItems[selectedIdx]?.action(); }
  }, [allItems, selectedIdx]);

  const authReady = mounted && ready;

  const nav = [
    { href: '/markalar', label: 'Otomobil', icon: <Car size={16} /> },
    { href: '/motosiklet', label: 'Motosiklet', icon: <Bike size={16} /> },
    { href: '/fiyat-degisimleri', label: 'Değişimler', icon: <TrendingDown size={16} /> },
    { href: '/piyasa', label: 'Piyasa', icon: <Activity size={16} /> },
    { href: '/karsilastir', label: 'Karşılaştır', icon: <GitCompareArrows size={16} /> },
  ];

  const toolsMenu = [
    {
      href: '/maliyet',
      label: 'Maliyet & MTV',
      sub: '2026 MTV, yakıt, bakım ve 3 yıllık TCO',
      icon: <Calculator size={16} />,
    },
    {
      href: '/arac-oner',
      label: 'Araç Öner Asistanı',
      sub: 'Bütçe ve kullanıma göre akıllı eşleşme',
      icon: <Search size={16} />,
    },
    {
      href: '/firsatlar',
      label: 'Fırsatlar & Kampanyalar',
      sub: 'Nakit indirimli güncel resmi listeler',
      icon: <Flame size={16} />,
    },
    {
      href: '/kategori/otv-muafiyetli-araclar',
      label: '2026 ÖTV Muafiyeti',
      sub: '%40 yerli katkı & limit uygun modeller',
      icon: <Sparkles size={16} />,
    },
  ];

  const toolsActive = Boolean(
    effectivePathname &&
      (effectivePathname.startsWith('/maliyet') ||
        effectivePathname.startsWith('/arac-oner') ||
        effectivePathname.startsWith('/firsatlar') ||
        effectivePathname.startsWith('/kategori/'))
  );

  const favActive = Boolean(effectivePathname && effectivePathname.startsWith('/favorilerim'));

  const mobileNav = [
    { href: '/', label: 'Ana Sayfa', icon: <Home size={16} /> },
    { href: '/markalar', label: 'Otomobil', icon: <Car size={16} /> },
    { href: '/motosiklet', label: 'Motosiklet', icon: <Bike size={16} /> },
    { href: '/fiyat-degisimleri', label: 'Değişimler', icon: <TrendingDown size={16} /> },
    { href: '/piyasa', label: 'Piyasa', icon: <Activity size={16} /> },
    { href: '/karsilastir', label: 'Karşılaştır', icon: <GitCompareArrows size={16} /> },
    { href: '/maliyet', label: 'Maliyet & MTV', icon: <Calculator size={16} /> },
    { href: '/arac-oner', label: 'Araç Öner', icon: <Search size={16} /> },
    { href: '/firsatlar', label: 'Fırsatlar', icon: <Flame size={16} /> },
    { href: '/favorilerim', label: 'Favorilerim', icon: <Heart size={16} /> },
  ];

  /* ── render ── */
  return (
    <>
      <header className={`gh${scrolled ? ' gh--scrolled' : ''}`}>
        <div className="gh__bar">
          <Link href="/" className="gh__logo">
            <span className="gh__logo-text">FiyatVer</span>
          </Link>

          <nav className="gh__nav">
            {nav.map((n) => {
              const active = isNavHrefActive(n.href, effectivePathname);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  prefetch={true}
                  onMouseEnter={() => router.prefetch(n.href)}
                  onClick={() => {
                    if (pathname !== n.href) {
                      setOptimisticNav({ fromPath: pathname, href: n.href });
                    }
                  }}
                  className={`gh__link${active ? ' gh__link--on' : ''}`}
                >
                  {active && (
                    <motion.span
                      layoutId="gh-active-pill"
                      className="gh__nav-pill"
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 460, damping: 36, mass: 0.7 }
                      }
                    />
                  )}
                  <span className="gh__link-label">{n.label}</span>
                </Link>
              );
            })}

            <div className="gh__tools" ref={toolsRef}>
              <button
                type="button"
                className={`gh__link gh__tools-btn${toolsActive || toolsOpen ? ' gh__link--on' : ''}`}
                onClick={() => {
                  setToolsOpen((o) => !o);
                  setBellOpen(false);
                  setProfileOpen(false);
                }}
                aria-expanded={toolsOpen}
                aria-haspopup="menu"
              >
                {toolsActive && (
                  <motion.span
                    layoutId="gh-active-pill"
                    className="gh__nav-pill"
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 460, damping: 36, mass: 0.7 }
                    }
                  />
                )}
                <span className="gh__link-label gh__tools-label">
                  Araçlar
                  <ChevronDown size={13} className={`gh__tools-chev${toolsOpen ? ' gh__tools-chev--up' : ''}`} />
                </span>
              </button>

              {toolsOpen && (
                <div className="gh__tools-dd" role="menu">
                  {toolsMenu.map((t) => {
                    const isItemOn = effectivePathname === t.href || effectivePathname?.startsWith(`${t.href}/`);
                    return (
                      <Link
                        key={t.href}
                        href={t.href}
                        role="menuitem"
                        className={`gh__tools-item${isItemOn ? ' gh__tools-item--on' : ''}`}
                        onClick={() => setToolsOpen(false)}
                      >
                        <span className="gh__tools-icon">{t.icon}</span>
                        <span className="gh__tools-text">
                          <strong>{t.label}</strong>
                          <small>{t.sub}</small>
                        </span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </nav>

          <div className="gh__right">
            <SearchComponent onClick={() => setSearchOpen(true)} />

            <Link
              href="/favorilerim"
              className={`gh__fav-btn${favActive ? ' gh__fav-btn--on' : ''}`}
              aria-label="Favorilerim ve Garajım"
              title="Favorilerim / Garajım"
              prefetch={true}
            >
              <Heart size={16} fill={favActive ? 'currentColor' : 'none'} />
            </Link>

            <button className="gh__theme" onClick={toggle} aria-label="Tema değiştir" type="button">
              {mounted ? (
                theme === 'light' ? <Moon size={16} /> : <Sun size={16} />
              ) : (
                <span style={{ width: 16, height: 16, display: 'block' }} />
              )}
            </button>

            <span className="gh__divider" aria-hidden="true" />

            {/* ── Auth & Notifications (integrated inside navbar) ── */}
            <div className="gh__auth" style={{ visibility: mounted ? 'visible' : 'hidden' }}>
              {!authReady ? (
                <div className="gh-corner__guest" style={{ pointerEvents: 'none' }}>
                  <div className="gh-corner__login gh-skeleton" style={{ color: 'transparent' }}>Giriş Yap</div>
                  <div className="gh-corner__register gh-skeleton" style={{ color: 'transparent' }}>Kayıt Ol</div>
                </div>
              ) : user ? (
                <div className="gh-corner__row">
                  {/* Notification & Price Alert Bell */}
                  <div className="gh-corner__wrap" ref={bellRef}>
                    <button
                      type="button"
                      className={`gh-bell-btn${unreadCount > 0 ? ' gh-bell-btn--has' : ''}`}
                      onClick={() => {
                        setBellOpen((o) => !o);
                        setProfileOpen(false);
                      }}
                      aria-label="Bildirimler ve fiyat alarmları"
                    >
                      {unreadCount > 0 ? <BellRing size={16} /> : <Bell size={16} />}
                      {unreadCount > 0 && (
                        <span className="gh-bell-badge">{unreadCount > 9 ? '9+' : unreadCount}</span>
                      )}
                    </button>

                    {bellOpen && (
                      <div className="gh-bell-dd">
                        <div className="gh-bell-dd__head">
                          <div>
                            <strong>Bildirim Merkezi</strong>
                            <span>{userAlerts.length} aktif fiyat alarmı</span>
                          </div>
                          {unreadCount > 0 && (
                            <button
                              type="button"
                              className="gh-bell-dd__mark"
                              onClick={() => markNotifRead()}
                            >
                              <CheckCheck size={13} /> Tümünü oku
                            </button>
                          )}
                        </div>

                        <div className="gh-bell-dd__list">
                          {userNotifs.length > 0 ? (
                            userNotifs.slice(0, 6).map((n) => (
                              <button
                                key={n.id}
                                type="button"
                                className={`gh-bell-item${!n.isRead ? ' gh-bell-item--unread' : ''}`}
                                onClick={async () => {
                                  if (!n.isRead) await markNotifRead(n.id);
                                  setBellOpen(false);
                                  if (n.href) router.push(n.href);
                                }}
                              >
                                <div className="gh-bell-item__title">{n.title}</div>
                                <div className="gh-bell-item__msg">{n.message}</div>
                              </button>
                            ))
                          ) : (
                            <div className="gh-bell-empty">
                              Henüz tetiklenen fiyat düşüşü bildirimi yok.
                            </div>
                          )}
                        </div>

                        {userAlerts.length > 0 && (
                          <div className="gh-bell-alerts">
                            <div className="gh-bell-alerts__title">Takip Edilen Alarmlar</div>
                            {userAlerts.slice(0, 4).map((a) => (
                              <Link
                                key={a.id}
                                href={`/fiyatlar/${a.model.brand.slug}/${a.model.slug}`}
                                className="gh-bell-alert-row"
                                onClick={() => setBellOpen(false)}
                              >
                                <span>{a.model.brand.name} {a.model.name}</span>
                                <small>
                                  {a.targetPrice ? `≤ ${TL_FMT.format(a.targetPrice)}` : 'Her düşüşte'}
                                </small>
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="gh-corner__wrap" ref={profileRef}>
                    <button className="gh-corner__btn" onClick={() => { setProfileOpen(o => !o); setBellOpen(false); }}>
                      <span className="gh-corner__avatar">
                        <Image src={user.avatarUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.fullName || user.email?.split('@')[0] || 'U')}&background=random`} alt="" width={30} height={30} unoptimized />
                      </span>
                      <span className="gh-corner__name">
                        {user.fullName || user.email?.split('@')[0] || 'Kullanıcı'}
                      </span>
                      <ChevronDown size={14} className={`gh-corner__chev${profileOpen ? ' gh-corner__chev--up' : ''}`} />
                    </button>
                    {profileOpen && (
                      <div className="gh-corner__dd">
                        <div className="gh-corner__dd-head">
                          <p className="gh-corner__dd-name">{user.fullName || 'İsimsiz Kullanıcı'}</p>
                          <p className="gh-corner__dd-email">{user.email}</p>
                        </div>
                        <div className="gh-corner__dd-body">
                          <Link href="/profil" className="gh-corner__dd-link" onClick={() => setProfileOpen(false)}>
                            <User size={15} /> Profil Ayarları
                          </Link>
                          {isAdmin && (
                            <Link href="/admin" className="gh-corner__dd-link" onClick={() => setProfileOpen(false)}>
                              <LayoutDashboard size={15} /> Yönetim Paneli
                            </Link>
                          )}
                          <span className="gh-corner__dd-sep" />
                          <button onClick={logout} className="gh-corner__dd-link gh-corner__dd-link--danger">
                            <LogOut size={15} /> Çıkış Yap
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="gh-corner__guest">
                  <Link href="/login" className="gh-corner__login">Giriş Yap</Link>
                  <Link href="/register" className="gh-corner__register">Kayıt Ol</Link>
                </div>
              )}
            </div>

            <button className="gh__burger" onClick={() => setMobileOpen(v => !v)} aria-label="Menü" type="button">
              {mobileOpen ? <X size={18} /> : <MenuIcon size={18} />}
            </button>
          </div>
        </div>
      </header>

      {/* ── Global Command Palette (Ctrl+K / Cmd+K) ── */}
      {searchOpen && (
        <div className="spot" role="dialog" aria-modal="true" aria-label="Global komut paleti" onClick={() => { setSearchOpen(false); setSearchQuery(''); }} onKeyDown={(e) => { if (e.key === 'Escape') setSearchOpen(false); }}>
          <div className="spot__box" role="presentation" onClick={e => e.stopPropagation()}>
            <div className="spot__input-wrap">
              <Search size={18} className="spot__input-icon" />
              <input
                ref={spotlightInputRef}
                className="spot__input"
                aria-label="Komut ve arama kutusu"
                type="text"
                placeholder='Model ara, "togg vs tesla" veya "2m altı otomatik" yaz...'
                value={searchQuery}
                onChange={e => { setSearchQuery(e.target.value); setSelectedIdx(0); }}
                onKeyDown={handleSpotlightKeyDown}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="spot__clear"
                  onClick={() => { setSearchQuery(''); setSelectedIdx(0); spotlightInputRef.current?.focus(); }}
                  aria-label="Sorguyu temizle"
                >
                  <X size={14} />
                </button>
              )}
              <kbd className="spot__esc">ESC</kbd>
            </div>

            {searchQuery.trim().length === 0 && (
              <div className="spot__prompts">
                <span className="spot__prompts-lbl">Örnek komutlar:</span>
                {[
                  { label: 'togg vs tesla', fill: 'togg vs tesla' },
                  { label: 'doblo vs rifter', fill: 'doblo vs rifter' },
                  { label: '2m altı otomatik', fill: '2m altı otomatik' },
                  { label: '2.5m altı suv', fill: '2.5m altı suv' },
                  { label: '500 km elektrikli', fill: '500 km elektrikli' },
                ].map((ex) => (
                  <button
                    key={ex.label}
                    type="button"
                    className="spot__prompt-chip"
                    onClick={() => {
                      setSearchQuery(ex.fill);
                      setSelectedIdx(0);
                      spotlightInputRef.current?.focus();
                    }}
                  >
                    {ex.label}
                  </button>
                ))}
              </div>
            )}

            <div className="spot__body">
              {searchQuery.length > 0 && (
                <>
                  {searchLoading ? (
                    <div className="spot__msg">Komut ve katalog taranıyor...</div>
                  ) : searchResults.length > 0 ? (
                    <div className="spot__section">
                      <div className="spot__section-title">Eşleşen Sonuçlar ve Akıllı Komutlar</div>
                      {searchResults.map((r, i) => (
                        <button key={`s-${r.href}-${i}`} className={`spot__item${selectedIdx === i ? ' spot__item--on' : ''}${r.type === 'compare' || r.type === 'smart' ? ' spot__item--smart' : ''}`} onClick={() => handleSearchSelect(r.href)} onMouseEnter={() => setSelectedIdx(i)}>
                          <span className="spot__item-icon">
                            {r.type === 'compare' ? <GitCompareArrows size={16} /> : r.type === 'smart' ? <Sparkles size={16} /> : r.type === 'page' ? <FileText size={16} /> : r.type === 'brand' ? <Tag size={16} /> : <Car size={16} />}
                          </span>
                          <span className="spot__item-text">
                            <span className="spot__item-label">{r.label}</span>
                            {r.sub && <span className="spot__item-sub">{r.sub}</span>}
                          </span>
                          {r.badge && <span className="spot__item-badge">{r.badge}</span>}
                        </button>
                      ))}
                    </div>
                  ) : !searchLoading && debouncedSearchQuery.trim().length >= 2 ? (
                    <div className="spot__msg">Eşleşen araç veya komut bulunamadı. &quot;marka vs marka&quot; veya bütçe yazmayı deneyin.</div>
                  ) : null}
                </>
              )}
              {filteredActions.length > 0 && (
                <div className="spot__section">
                  <div className="spot__section-title">Hızlı Geçiş &amp; Komutlar</div>
                  {filteredActions.map((a, i) => {
                    const idx = searchResults.length + i;
                    return (
                      <button key={`a-${a.label}`} className={`spot__item${selectedIdx === idx ? ' spot__item--on' : ''}`} onClick={a.action} onMouseEnter={() => setSelectedIdx(idx)}>
                        <span className="spot__item-icon">{a.icon}</span>
                        <span className="spot__item-text">
                          <span className="spot__item-label">{a.label}</span>
                          <span className="spot__item-sub">{a.sub}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            <div className="spot__footer">
              <span><kbd>↑↓</kbd> gezin</span>
              <span><kbd>↵</kbd> çalıştır</span>
              <span><kbd>Ctrl K</kbd> aç/kapat</span>
              <span><kbd>esc</kbd> kapat</span>
            </div>
          </div>
        </div>
      )}

      {/* ── Mobile overlay ── */}
      {mobileOpen && (
        <div className="gh-mob" role="dialog" aria-modal="true" onClick={() => setMobileOpen(false)} onKeyDown={(e) => { if (e.key === 'Escape') setMobileOpen(false); }}>
          <nav className="gh-mob__menu" role="presentation" onClick={e => e.stopPropagation()}>
            <button className="gh-mob__item" aria-label="Arama" onClick={() => { setMobileOpen(false); setTimeout(() => setSearchOpen(true), 150); }} type="button">
              <span className="gh-mob__icon"><Search size={16} /></span>
              Ara...
            </button>
            <div className="gh-mob__divider" />
            {mobileNav.map((n, i) => (
              <Link key={n.href} href={n.href} className={`gh-mob__item${pathname === n.href ? ' gh-mob__item--on' : ''}`} style={{ animationDelay: `${i * 40}ms` }}>
                <span className="gh-mob__icon">{n.icon}</span>
                {n.label}
              </Link>
            ))}
            <div className="gh-mob__divider" />
            {authReady && user ? (
              <>
                <Link href="/profil" className="gh-mob__item">
                  <span className="gh-mob__icon"><User size={16} /></span> Profil Ayarları
                </Link>
                {isAdmin && (
                  <Link href="/admin" className="gh-mob__item">
                    <span className="gh-mob__icon"><LayoutDashboard size={16} /></span> Yönetim Paneli
                  </Link>
                )}
                <button onClick={logout} className="gh-mob__item gh-mob__item--danger">
                  <span className="gh-mob__icon"><LogOut size={16} /></span> Çıkış Yap
                </button>
              </>
            ) : authReady ? (
              <>
                <Link href="/login" className="gh-mob__item">Giriş Yap</Link>
                <Link href="/register" className="gh-mob__item gh-mob__item--primary">Kayıt Ol</Link>
              </>
            ) : null}
            <button className="gh-mob__theme" onClick={e => { e.stopPropagation(); toggle(); }} type="button">
              {mounted ? (
                <>
                  {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
                  <span>{theme === 'light' ? 'Koyu Tema' : 'Açık Tema'}</span>
                </>
              ) : (
                <span style={{ width: 16, height: 16, display: 'block' }} />
              )}
            </button>
          </nav>
        </div>
      )}

      {/* ── Scoped styles ── */}
      <style jsx global>{`
        .gh__divider{width:1px;height:22px;background:rgba(255,255,255,.11);flex-shrink:0;margin:0 1px}
        [data-theme='light'] .gh__divider{background:rgba(24,24,21,.12)}
        .gh__auth{display:flex;align-items:center;flex-shrink:0}
        .gh-corner__row{display:flex;align-items:center;gap:8px}
        .gh-corner__wrap{position:relative}
        .gh-bell-btn{position:relative;width:38px;height:38px;border-radius:99px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.09);color:var(--fg-primary);cursor:pointer;transition:all .2s;flex-shrink:0}
        .gh-bell-btn:hover{background:rgba(255,255,255,.12);border-color:rgba(16,185,129,.45);color:#10b981}
        .gh-bell-btn--has{color:#10b981;border-color:rgba(16,185,129,.4)}
        [data-theme='light'] .gh-bell-btn{background:#f3f2ee;border-color:rgba(24,24,21,.1);color:#141412}
        [data-theme='light'] .gh-bell-btn:hover{background:#eae8e1;border-color:rgba(4,120,87,.35);color:#047857}
        [data-theme='light'] .gh-bell-btn--has{color:#047857;border-color:rgba(4,120,87,.32);background:#e6f4ee}
        .gh-bell-badge{position:absolute;top:-3px;right:-3px;min-width:18px;height:18px;padding:0 5px;border-radius:99px;background:#10b981;color:#052e16;font-size:.66rem;font-weight:800;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(16,185,129,.45)}
        [data-theme='light'] .gh-bell-badge{background:#047857;color:#ffffff;box-shadow:0 2px 6px rgba(4,120,87,.3)}
        .gh-bell-dd{position:absolute;top:calc(100% + 12px);right:0;width:320px;max-width:calc(100vw - 24px);background:var(--bg-card,#141414);border:1px solid var(--border-highlight);border-radius:18px;padding:10px;box-shadow:var(--shadow-xl);animation:ghCornerDrop .18s ease-out;z-index:1003}
        .gh-bell-dd__head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px 10px;border-bottom:1px solid var(--border-subtle)}
        .gh-bell-dd__head strong{display:block;font-size:.86rem;color:var(--fg-primary)}
        .gh-bell-dd__head span{display:block;font-size:.72rem;color:var(--fg-muted)}
        .gh-bell-dd__mark{display:inline-flex;align-items:center;gap:4px;font-size:.72rem;font-weight:700;color:#10b981;background:rgba(16,185,129,.12);border:none;padding:5px 8px;border-radius:8px;cursor:pointer}
        [data-theme='light'] .gh-bell-dd__mark{color:#047857;background:#e6f4ee}
        .gh-bell-dd__list{display:flex;flex-direction:column;gap:4px;max-height:220px;overflow-y:auto;padding:8px 0}
        .gh-bell-item{text-align:left;width:100%;padding:9px 10px;border-radius:12px;border:1px solid transparent;background:transparent;cursor:pointer;transition:background .15s}
        .gh-bell-item:hover{background:var(--bg-glass-strong)}
        .gh-bell-item--unread{background:rgba(16,185,129,.08);border-color:rgba(16,185,129,.2)}
        [data-theme='light'] .gh-bell-item--unread{background:#e6f4ee;border-color:rgba(4,120,87,.22)}
        .gh-bell-item__title{font-size:.8rem;font-weight:700;color:var(--fg-primary)}
        .gh-bell-item__msg{font-size:.73rem;color:var(--fg-secondary);margin-top:2px;line-height:1.4}
        .gh-bell-empty{padding:14px 10px;font-size:.78rem;color:var(--fg-muted);text-align:center}
        .gh-bell-alerts{border-top:1px solid var(--border-subtle);padding-top:8px;display:flex;flex-direction:column;gap:4px}
        .gh-bell-alerts__title{font-size:.7rem;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--fg-muted);padding:0 8px 2px}
        .gh-bell-alert-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 9px;border-radius:10px;text-decoration:none;font-size:.78rem;font-weight:600;color:var(--fg-primary);transition:background .15s}
        .gh-bell-alert-row:hover{background:var(--bg-glass-strong)}
        .gh-bell-alert-row small{font-size:.72rem;color:var(--accent-success);font-weight:700;white-space:nowrap}
        .gh__bar .gh-corner__btn{display:flex;align-items:center;gap:8px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);padding:3px 12px 3px 4px;border-radius:99px;cursor:pointer;transition:all .2s;color:var(--fg-primary);height:38px;box-shadow:none;backdrop-filter:none;-webkit-backdrop-filter:none}
        .gh__bar .gh-corner__btn:hover{background:rgba(255,255,255,.11);border-color:rgba(255,255,255,.18);transform:none;box-shadow:none}
        [data-theme='light'] .gh__bar .gh-corner__btn{background:#f3f2ee;border-color:rgba(24,24,21,.11);box-shadow:none}
        [data-theme='light'] .gh__bar .gh-corner__btn:hover{background:#eae8e1;border-color:rgba(24,24,21,.2)}
        .gh__bar .gh-corner__avatar{width:30px;height:30px;border-radius:50%;overflow:hidden;background:transparent;display:flex;align-items:center;justify-content:center;font-size:.8rem;font-weight:800;color:white;flex-shrink:0;border:none}
        .gh__bar .gh-corner__avatar img{width:100%;height:100%;object-fit:cover}
        .gh__bar .gh-corner__name{font-size:.83rem;font-weight:600;color:var(--fg-primary);white-space:nowrap;max-width:110px;overflow:hidden;text-overflow:ellipsis}
        .gh__bar .gh-corner__chev{color:var(--fg-muted);transition:transform .2s;flex-shrink:0}
        .gh__bar .gh-corner__chev--up{transform:rotate(180deg)}
        .gh-corner__dd{position:absolute;top:calc(100% + 12px);right:0;width:240px;background:var(--bg-glass-strong,rgba(18,18,28,.96));backdrop-filter:blur(24px);border:1px solid var(--border-subtle);border-radius:18px;padding:6px;box-shadow:var(--shadow-xl);animation:ghCornerDrop .18s ease-out;z-index:1002}
        [data-theme='light'] .gh-corner__dd{background:#ffffff;border-color:rgba(24,24,21,.12)}
        @keyframes ghCornerDrop{from{opacity:0;transform:translateY(-8px) scale(.97)}to{opacity:1;transform:none}}
        .gh-corner__dd-head{padding:12px 14px;border-bottom:1px solid var(--border-subtle);margin-bottom:4px}
        .gh-corner__dd-name{font-weight:700;font-size:.85rem;color:var(--fg-primary)}
        .gh-corner__dd-email{font-size:.72rem;color:var(--fg-muted);margin-top:2px}
        .gh-corner__dd-body{display:flex;flex-direction:column;gap:1px}
        .gh-corner__dd-link{display:flex;align-items:center;gap:10px;padding:9px 12px;border-radius:12px;font-size:.82rem;font-weight:600;color:var(--fg-secondary);text-decoration:none;transition:all .15s;border:none;background:transparent;width:100%;cursor:pointer;text-align:left;font-family:inherit}
        .gh-corner__dd-link:hover{background:rgba(255,255,255,.06);color:var(--fg-primary)}
        [data-theme='light'] .gh-corner__dd-link:hover{background:#f3f2ee;color:#141412}
        .gh-corner__dd-link--danger{color:#ef4444}
        [data-theme='light'] .gh-corner__dd-link--danger{color:#b91c1c}
        .gh-corner__dd-link--danger:hover{background:rgba(239,68,68,.1)}
        .gh-corner__dd-sep{display:block;height:1px;background:var(--border-subtle);margin:3px 0}
        .gh-corner__guest{display:flex;align-items:center;gap:6px}
        .gh-corner__login{display:inline-flex;align-items:center;justify-content:center;height:38px;padding:0 15px;border-radius:99px;font-size:.83rem;font-weight:600;color:var(--fg-secondary);text-decoration:none;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.09);transition:all .2s;white-space:nowrap}
        .gh-corner__login:hover{background:rgba(255,255,255,.1);color:var(--fg-primary);border-color:rgba(255,255,255,.16)}
        [data-theme='light'] .gh-corner__login{background:#f3f2ee;border-color:rgba(24,24,21,.12);color:#141412}
        [data-theme='light'] .gh-corner__login:hover{background:#eae8e1;border-color:rgba(24,24,21,.22)}
        .gh-corner__register{display:inline-flex;align-items:center;justify-content:center;height:38px;padding:0 18px;border-radius:99px;font-size:.83rem;font-weight:700;background:var(--fg-primary);color:var(--bg-main);text-decoration:none;box-shadow:0 3px 10px rgba(0,0,0,.22);transition:all .2s;white-space:nowrap}
        [data-theme='light'] .gh-corner__register{background:#141412;color:#ffffff;box-shadow:0 3px 10px -2px rgba(20,20,18,.22)}
        .gh-corner__register:hover{box-shadow:0 5px 16px rgba(0,0,0,.32);transform:translateY(-1px)}
        .gh--scrolled .gh-corner__login,.gh--scrolled .gh-corner__register,.gh--scrolled .gh__bar .gh-corner__btn,.gh--scrolled .gh-bell-btn{height:36px}
        .gh--scrolled .gh-bell-btn{width:36px}
        .gh-skeleton{background:var(--border-subtle);animation:pulse 2s cubic-bezier(.4,0,.6,1) infinite;border-radius:99px}
        @keyframes pulse{0%,100%{opacity:1}50%{opacity:.5}}
        .gh-mob__item--danger{color:#ef4444 !important}
        .spot__clear{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:6px;border:none;background:transparent;color:var(--fg-muted);cursor:pointer}
        .spot__clear:hover{color:var(--fg-primary);background:var(--bg-glass-strong)}
        .spot__prompts{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:8px 16px 10px;border-bottom:1px solid var(--border-subtle)}
        .spot__prompts-lbl{font-size:.71rem;font-weight:600;color:var(--fg-muted);margin-right:2px}
        .spot__prompt-chip{padding:3px 9px;border-radius:99px;border:1px solid var(--border-subtle);background:var(--bg-glass);color:var(--fg-secondary);font-size:.72rem;font-weight:600;cursor:pointer;transition:border-color .15s,color .15s}
        .spot__prompt-chip:hover{border-color:var(--border-highlight);color:var(--fg-primary)}
        .spot__item--smart .spot__item-icon{color:#10b981}
        .spot__item-badge{margin-left:auto;padding:3px 8px;border-radius:8px;border:1px solid var(--border-subtle);background:var(--bg-surface);color:var(--fg-primary);font-size:.73rem;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap;flex-shrink:0}
        @media(max-width:1360px){
          .gh__link{padding:7px 9px;font-size:.81rem}
          .header-search-inner{width:118px !important}
          .gh-corner__login{padding:0 12px;font-size:.8rem}
          .gh-corner__register{padding:0 14px;font-size:.8rem}
        }
        @media(max-width:640px){
          .gh{padding:10px 12px}
          .gh__bar{min-height:52px;padding:6px 8px 6px 14px}
          .gh__divider,.gh__auth{display:none}
        }
      `}</style>
    </>
  );
}

'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Building2,
  Car,
  ChevronRight,
  ClipboardCheck,
  History,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeft,
  PanelLeftClose,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { logout } from '@/actions/auth';
import type { VerifiedAdmin } from '@/lib/admin-guard';

export interface AdminShellSummary {
  brandCount: number;
  modelCount: number;
  trimCount: number;
  missingImageCount: number;
  lastSyncIso: string | null;
}

const ROUTE_TITLES: Array<{ match: (p: string) => boolean; label: string }> = [
  { match: (p) => p === '/admin', label: 'Genel Bakış & Piyasa Özeti' },
  { match: (p) => p === '/admin/brands/new', label: 'Markalar / Yeni Marka' },
  { match: (p) => p.startsWith('/admin/brands/'), label: 'Markalar / Marka Düzenle' },
  { match: (p) => p.startsWith('/admin/brands'), label: 'Markalar Kataloğu' },
  { match: (p) => p === '/admin/models/new', label: 'Modeller / Yeni Model' },
  { match: (p) => p.startsWith('/admin/models/'), label: 'Modeller / Model Düzenle' },
  { match: (p) => p.startsWith('/admin/models'), label: 'Modeller & Gövde Tipleri' },
  { match: (p) => p === '/admin/trims/new', label: 'Paketler / Yeni Paket & Fiyat' },
  { match: (p) => p.startsWith('/admin/trims'), label: 'Paketler & Fiyat Listesi' },
  { match: (p) => p.startsWith('/admin/scraper'), label: 'Resmi Fiyat Güncelleme' },
  { match: (p) => p.startsWith('/admin/health'), label: 'Katalog & Veri Denetimi' },
  { match: (p) => p.startsWith('/admin/users'), label: 'Üyeler & Yönetici Yetkileri' },
  { match: (p) => p.startsWith('/admin/logs'), label: 'İşlem Geçmişi' },
  { match: (p) => p.startsWith('/admin/settings'), label: 'Görünüm & Yayın Ayarları' },
];

const QUICK_JUMP_TARGETS = [
  { label: 'Genel Bakış & Son Fiyat Hareketleri', sub: 'Zam, indirim ve kampanya özeti', href: '/admin' },
  { label: 'Paket Fiyatlarını Düzenle', sub: 'Satır içi hızlı liste ve kampanya fiyatı', href: '/admin/trims' },
  { label: 'Kampanyalı Paketleri Göster', sub: 'Resmi indirimli tüm sıfır araçlar', href: '/admin/trims?filter=campaign' },
  { label: 'Resmi Fiyat Listelerini Çek', sub: 'Marka bazlı veya toplu fiyat güncelleme', href: '/admin/scraper' },
  { label: 'Modeller Vitrini', sub: 'Binek, hafif ticari ve motosiklet kataloğu', href: '/admin/models' },
  { label: 'Eksik Görselli Modeller', sub: 'Fotoğrafı tamamlanmamış araçlar', href: '/admin/models?filter=missing-image' },
  { label: 'Yeni Model Ekle', sub: 'Kataloğa yeni araç tanımla', href: '/admin/models/new' },
  { label: 'Yeni Paket & Fiyat Ekle', sub: 'Mevcut modele donanım ekle', href: '/admin/trims/new' },
  { label: 'Markalar Kataloğu', sub: 'Fiyat bantları ve marka dağılımı', href: '/admin/brands' },
  { label: 'Katalog Kalite Denetimi', sub: 'Marka bazlı eksikler ve güncellik kontrolü', href: '/admin/health' },
  { label: 'Üyeler & Yetki Yönetimi', sub: 'Kayıtlı kullanıcılar, favoriler ve alarmlar', href: '/admin/users' },
  { label: 'İşlem Geçmişi', sub: 'Yönetici değişiklikleri ve sistem kayıtları', href: '/admin/logs' },
  { label: 'Görünüm & Yayın Ayarları', sub: 'Tema, tablo sıklığı ve vitrin yenileme', href: '/admin/settings' },
] as const;

export default function AdminSidebar({
  admin,
  summary,
  children,
}: {
  admin: VerifiedAdmin;
  summary: AdminShellSummary;
  children: React.ReactNode;
}) {
  const pathname = usePathname() || '/admin';
  const router = useRouter();
  const jumpRef = useRef<HTMLDivElement>(null);

  const [themeMode, setThemeMode] = useState<'light' | 'dark'>(() => {
    if (typeof window === 'undefined') return 'light';
    const stored = window.localStorage.getItem('theme-mode');
    if (stored === 'light' || stored === 'dark') return stored;
    const dom = window.document.documentElement.getAttribute('data-theme');
    return dom === 'dark' ? 'dark' : 'light';
  });
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [jumpQuery, setJumpQuery] = useState('');
  const [jumpOpen, setJumpOpen] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', themeMode);
    localStorage.setItem('theme-mode', themeMode);
  }, [themeMode]);

  useEffect(() => {
    const compact = localStorage.getItem('admin-compact') === 'true';
    document.documentElement.setAttribute('data-admin-compact', String(compact));
  }, []);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (jumpRef.current && !jumpRef.current.contains(e.target as Node)) {
        setJumpOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const toggleTheme = () => {
    setThemeMode((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  const isActive = (href: string, exact?: boolean) => {
    if (exact) return pathname === href;
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const navGroups = useMemo(
    () => [
      {
        heading: null,
        items: [
          {
            href: '/admin',
            label: 'Genel Bakış',
            icon: LayoutDashboard,
            exact: true,
            badge: null as string | null,
            badgeTone: 'default' as 'default' | 'warn' | 'accent',
          },
        ],
      },
      {
        heading: 'Araç Kataloğu & Fiyatlar',
        items: [
          {
            href: '/admin/brands',
            label: 'Markalar',
            icon: Building2,
            exact: false,
            badge: String(summary.brandCount),
            badgeTone: 'default' as const,
          },
          {
            href: '/admin/models',
            label: 'Modeller',
            icon: Car,
            exact: false,
            badge:
              summary.missingImageCount > 0
                ? `${summary.missingImageCount} eksik`
                : summary.modelCount.toLocaleString('tr-TR'),
            badgeTone: summary.missingImageCount > 0 ? ('warn' as const) : ('default' as const),
          },
          {
            href: '/admin/trims',
            label: 'Paketler & Fiyatlar',
            icon: Layers,
            exact: false,
            badge: summary.trimCount.toLocaleString('tr-TR'),
            badgeTone: 'default' as const,
          },
        ],
      },
      {
        heading: 'Güncelleme & Yönetim',
        items: [
          {
            href: '/admin/scraper',
            label: 'Fiyat Güncelleme',
            icon: RefreshCw,
            exact: false,
            badge: 'Canlı',
            badgeTone: 'accent' as const,
          },
          {
            href: '/admin/health',
            label: 'Katalog Denetimi',
            icon: ClipboardCheck,
            exact: false,
            badge: null,
            badgeTone: 'default' as const,
          },
          {
            href: '/admin/users',
            label: 'Üyeler & Yetkiler',
            icon: Users,
            exact: false,
            badge: null,
            badgeTone: 'default' as const,
          },
          {
            href: '/admin/logs',
            label: 'İşlem Geçmişi',
            icon: History,
            exact: false,
            badge: null,
            badgeTone: 'default' as const,
          },
          {
            href: '/admin/settings',
            label: 'Görünüm & Ayarlar',
            icon: SlidersHorizontal,
            exact: false,
            badge: null,
            badgeTone: 'default' as const,
          },
        ],
      },
    ],
    [summary]
  );

  const currentCrumb =
    ROUTE_TITLES.find((r) => r.match(pathname))?.label ?? 'Yönetim Stüdyosu';

  const filteredJumps = useMemo(() => {
    const q = jumpQuery.trim().toLowerCase();
    if (!q) return QUICK_JUMP_TARGETS.slice(0, 7);
    return QUICK_JUMP_TARGETS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) || item.sub.toLowerCase().includes(q)
    );
  }, [jumpQuery]);

  const initials = (admin.name || admin.email || 'A')
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const syncDateLabel = summary.lastSyncIso
    ? new Date(summary.lastSyncIso).toLocaleDateString('tr-TR', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : 'Kayıt bekleniyor';

  return (
    <>
      {mobileOpen && (
        <div
          className="adm-backdrop"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Studio Rail */}
      <aside
        className={`adm-rail${collapsed ? ' adm-rail--collapsed' : ''}${
          mobileOpen ? ' adm-rail--mob-open' : ''
        }`}
      >
        <div className="adm-rail__head">
          <Link
            href="/admin"
            className="adm-brand"
            onClick={() => setMobileOpen(false)}
            title="FiyatVer Yönetim Stüdyosu"
          >
            <span className="adm-brand__mark">FV</span>
            {!collapsed && (
              <span className="adm-brand__text">
                <span className="adm-brand__name">FiyatVer</span>
                <span className="adm-brand__sub">Yönetim Stüdyosu</span>
              </span>
            )}
          </Link>

          {!collapsed && (
            <button
              type="button"
              className="adm-rail__collapse"
              onClick={() => setCollapsed(true)}
              title="Yan menüyü daralt"
              aria-label="Yan menüyü daralt"
            >
              <PanelLeftClose size={16} />
            </button>
          )}
        </div>

        <nav className="adm-nav" aria-label="Yönetim menüsü">
          {navGroups.map((group, gi) => (
            <div key={gi} className="adm-nav__group">
              {group.heading && !collapsed && (
                <div className="adm-nav__heading">{group.heading}</div>
              )}
              {group.items.map((item) => {
                const active = isActive(item.href, item.exact);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`adm-nav__link${active ? ' adm-nav__link--active' : ''}`}
                    title={collapsed ? item.label : undefined}
                  >
                    <span className="adm-nav__link-left">
                      <span className="adm-nav__icon">
                        <Icon size={17} strokeWidth={active ? 2.1 : 1.75} />
                      </span>
                      {!collapsed && <span>{item.label}</span>}
                    </span>

                    {!collapsed && item.badge && (
                      <span
                        className={`adm-nav__badge${
                          item.badgeTone === 'warn'
                            ? ' adm-nav__badge--warn'
                            : item.badgeTone === 'accent'
                              ? ' adm-nav__badge--accent'
                              : ''
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        {!collapsed && (
          <div className="adm-rail__quick">
            <span className="adm-rail__quick-title">Hızlı Katalog Ekleme</span>
            <div className="adm-rail__quick-row">
              <Link
                href="/admin/brands/new"
                onClick={() => setMobileOpen(false)}
                className="adm-rail__quick-btn"
              >
                <Plus size={12} /> Marka
              </Link>
              <Link
                href="/admin/models/new"
                onClick={() => setMobileOpen(false)}
                className="adm-rail__quick-btn"
              >
                <Plus size={12} /> Model
              </Link>
              <Link
                href="/admin/trims/new"
                onClick={() => setMobileOpen(false)}
                className="adm-rail__quick-btn"
              >
                <Plus size={12} /> Paket
              </Link>
            </div>
          </div>
        )}

        <div className="adm-rail__foot">
          {collapsed ? (
            <>
              <button
                type="button"
                className="adm-logout-btn"
                onClick={() => setCollapsed(false)}
                title="Yan menüyü genişlet"
                aria-label="Yan menüyü genişlet"
              >
                <PanelLeft size={15} />
              </button>
              <button
                type="button"
                className="adm-logout-btn"
                onClick={() => logout()}
                title="Oturumu Kapat"
                aria-label="Oturumu Kapat"
              >
                <LogOut size={15} />
              </button>
            </>
          ) : (
            <>
              <div className="adm-profile-row">
                <div className="adm-profile-avatar">{initials}</div>
                <div className="adm-profile-meta">
                  <div className="adm-profile-name">{admin.name}</div>
                  <div className="adm-profile-role">{admin.email}</div>
                </div>
              </div>
              <button
                type="button"
                className="adm-logout-btn"
                onClick={() => logout()}
              >
                <LogOut size={14} />
                <span>Oturumu Kapat</span>
              </button>
            </>
          )}
        </div>
      </aside>

      {/* Main Stage with Top Studio Bar */}
      <div className={`adm-stage${collapsed ? ' adm-stage--wide' : ''}`}>
        <header className="adm-topbar">
          <div className="adm-topbar__left">
            <button
              type="button"
              className="adm-mob-trigger"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Menüyü aç veya kapat"
            >
              {mobileOpen ? <X size={17} /> : <Menu size={17} />}
            </button>

            <div className="adm-crumb">
              <span>Stüdyo</span>
              <ChevronRight size={14} />
              <span className="adm-crumb__current">{currentCrumb}</span>
            </div>
          </div>

          <div className="adm-topbar__right">
            {/* Quick Jump Search */}
            <div className="adm-jump" ref={jumpRef}>
              <div className="adm-jump__input-wrap">
                <Search size={14} />
                <input
                  type="text"
                  value={jumpQuery}
                  onFocus={() => setJumpOpen(true)}
                  onChange={(e) => {
                    setJumpQuery(e.target.value);
                    setJumpOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && filteredJumps[0]) {
                      router.push(filteredJumps[0].href);
                      setJumpOpen(false);
                      setJumpQuery('');
                    } else if (e.key === 'Escape') {
                      setJumpOpen(false);
                    }
                  }}
                  placeholder="Bölüm veya işlem ara..."
                  aria-label="Yönetim panelinde hızlı geçiş ara"
                  className="adm-jump__input"
                />
              </div>

              {jumpOpen && (
                <div className="adm-jump__menu" role="listbox">
                  {filteredJumps.length === 0 ? (
                    <div style={{ padding: '0.6rem', fontSize: '0.78rem', color: 'var(--adm-ink-3)' }}>
                      Eşleşen bölüm bulunamadı
                    </div>
                  ) : (
                    filteredJumps.map((item) => (
                      <button
                        key={item.href + item.label}
                        type="button"
                        className="adm-jump__item"
                        onClick={() => {
                          setJumpOpen(false);
                          setJumpQuery('');
                          router.push(item.href);
                        }}
                      >
                        <span>
                          <div>{item.label}</div>
                          <div className="adm-jump__item-sub">{item.sub}</div>
                        </span>
                        <ChevronRight size={14} />
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            <div className="adm-sync-pill" title="En son işlenen resmi fiyat listesi tarihi">
              <span className="adm-sync-dot" />
              <span>Son liste: {syncDateLabel}</span>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              className="adm-theme-toggle"
              title={themeMode === 'light' ? 'Koyu Grafit Temaya Geç' : 'Açık Stüdyo Temasına Geç'}
            >
              {themeMode === 'light' ? <Moon size={15} /> : <Sun size={15} />}
              <span>{themeMode === 'light' ? 'Koyu' : 'Açık'}</span>
            </button>

            <Link href="/" className="adm-btn adm-btn--sm" title="Canlı FiyatVer vitrinini aç">
              <span>Vitrine Git</span>
              <ArrowUpRight size={14} />
            </Link>
          </div>
        </header>

        <main className="adm-content">{children}</main>
      </div>
    </>
  );
}

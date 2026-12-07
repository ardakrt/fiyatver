'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, useEffect } from 'react';
import {
  LayoutDashboard,
  Building2,
  Car,
  Combine,
  LogOut,
  Moon,
  Sun,
  Settings,
  PanelLeftClose,
  PanelLeft,
  HeartPulse,
  Users,
  Cpu,
  Activity,
} from 'lucide-react';
import { logout } from '@/actions/auth';

const NAV_ITEMS = [
  {
    group: null,
    items: [
      { href: '/admin', label: 'Genel Bakış', icon: LayoutDashboard, exact: true },
    ]
  },
  {
    group: 'Araçlar',
    items: [
      { href: '/admin/brands', label: 'Markalar', icon: Building2, exact: false },
      { href: '/admin/models', label: 'Modeller', icon: Car, exact: false },
      { href: '/admin/trims', label: 'Paketler', icon: Combine, exact: false },
    ]
  },
  {
    group: 'Sistem',
    items: [
      { href: '/admin/scraper', label: 'Bot Yönetimi', icon: Cpu, exact: false },
      { href: '/admin/users', label: 'Kullanıcılar', icon: Users, exact: false },
      { href: '/admin/health', label: 'Sistem Sağlığı', icon: HeartPulse, exact: false },
      { href: '/admin/logs', label: 'Sistem Logları', icon: Activity, exact: false },
      { href: '/admin/settings', label: 'Ayarlar', icon: Settings, exact: false },
    ]
  }
];

export default function AdminSidebar({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  const [themeMode, setThemeMode] = useState<'light' | 'dark'>('dark');
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem('theme-mode');
    if (stored === 'light' || stored === 'dark') {
      document.documentElement.setAttribute('data-theme', stored);
    }
    const t = setTimeout(() => {
      if (stored === 'light' || stored === 'dark') {
        setThemeMode(stored);
      }
      setMounted(true);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', themeMode);
    localStorage.setItem('theme-mode', themeMode);
  }, [themeMode]);

  const toggleTheme = () => {
    setThemeMode(prev => prev === 'light' ? 'dark' : 'light');
  };

  const isActive = (href: string, exact?: boolean) => {
    if (exact) return pathname === href;
    return pathname.startsWith(href);
  };

  const fadeStyle = !mounted ? { opacity: 0 } : { opacity: 1, transition: 'opacity .15s ease-in' };

  return (
    <>
      <aside className={`sb${collapsed ? ' sb--c' : ''}`} style={fadeStyle}>
        {/* Header */}
        {!collapsed && (
          <div className="sb-hd" style={{ padding: '1.5rem 1.25rem 1rem' }}>
            <Link href="/" style={{ textDecoration: 'none' }}>
              <span style={{
                fontSize: '1.25rem',
                fontWeight: 850,
                letterSpacing: '-0.03em',
                background: 'var(--brand-gradient)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent'
              }}>
                FiyatVer
              </span>
            </Link>
          </div>
        )}

        {/* Navigation */}
        <nav className="sb-nav">
          {NAV_ITEMS.map((group, gi) => (
            <div key={gi} className="sb-sec">
              {group.group && !collapsed && (
                <div className="sb-sec__title">{group.group}</div>
              )}

              <div className="sb-list">
                {group.items.map(item => {
                  const active = isActive(item.href, item.exact);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`sb-card${active ? ' sb-card--on' : ''}`}
                      title={item.label}
                    >
                      <div className="sb-card__icon">
                        <item.icon size={20} strokeWidth={active ? 2 : 1.5} />
                      </div>
                      {!collapsed && <span className="sb-card__label">{item.label}</span>}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom */}
        <div className="sb-bot">
          {collapsed ? (
            /* Daraltılmış: dikey sütun — tema / genişlet / çıkış */
            <>
              <button onClick={toggleTheme} className="sb-btn sb-btn--sq" title={themeMode === 'light' ? 'Koyu Tema' : 'Açık Tema'}>
                {themeMode === 'light' ? <Moon size={16} strokeWidth={1.6} /> : <Sun size={16} strokeWidth={1.6} />}
              </button>
              <button onClick={() => setCollapsed(c => !c)} className="sb-btn sb-btn--sq" title="Genişlet">
                <PanelLeft size={16} strokeWidth={1.6} />
              </button>
              <button onClick={() => logout()} className="sb-logout sb-logout--sq" title="Çıkış">
                <LogOut size={16} strokeWidth={1.6} />
              </button>
            </>
          ) : (
            /* Genişletilmiş: yatay aksiyonlar + çıkış */
            <>
              <div className="sb-bot__actions">
                <button onClick={toggleTheme} className="sb-btn" title={themeMode === 'light' ? 'Koyu Tema' : 'Açık Tema'}>
                  {themeMode === 'light' ? <Moon size={15} strokeWidth={1.6} /> : <Sun size={15} strokeWidth={1.6} />}
                </button>
                <button onClick={() => setCollapsed(c => !c)} className="sb-btn" title="Daralt">
                  <PanelLeftClose size={15} strokeWidth={1.6} />
                </button>
              </div>
              <button onClick={() => logout()} className="sb-logout">
                <LogOut size={14} strokeWidth={1.6} />
                <span>Çıkış</span>
              </button>
            </>
          )}
        </div>
      </aside>

      <main className={`adm-main${collapsed ? ' adm-main--w' : ''}`} style={fadeStyle}>
        {children}
      </main>
    </>
  );
}

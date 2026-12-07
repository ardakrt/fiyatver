'use client';

import { useState, useEffect } from 'react';
import {
    Settings,
    Sun,
    Moon,
    Monitor,
    Database,
    Shield,
    Bell,
    Palette,
    Info,
} from 'lucide-react';

export default function SettingsPage() {
    const [themeMode, setThemeMode] = useState<'light' | 'dark' | 'system'>('dark');
    const [notifications, setNotifications] = useState(true);
    const [compactMode, setCompactMode] = useState(false);
    const [prefsHydrated, setPrefsHydrated] = useState(false);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            try {
                const storedTheme = localStorage.getItem('theme-mode');
                const theme = storedTheme === 'light' || storedTheme === 'dark' ? storedTheme : 'dark';
                setThemeMode(theme);
                document.documentElement.setAttribute('data-theme', theme);
                setNotifications(localStorage.getItem('admin-notifications') !== 'false');
                setCompactMode(localStorage.getItem('admin-compact') === 'true');
            } catch {
                // ignore storage errors
            } finally {
                setPrefsHydrated(true);
            }
        }, 0);
        return () => window.clearTimeout(timer);
    }, []);

    useEffect(() => {
        if (!prefsHydrated) return;
        localStorage.setItem('admin-compact', String(compactMode));
    }, [compactMode, prefsHydrated]);

    useEffect(() => {
        if (!prefsHydrated) return;
        localStorage.setItem('admin-notifications', String(notifications));
    }, [notifications, prefsHydrated]);

    const handleThemeChange = (mode: 'light' | 'dark' | 'system') => {
        setThemeMode(mode);
        if (mode === 'system') {
            const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
            document.documentElement.setAttribute('data-theme', prefersDark ? 'dark' : 'light');
            localStorage.setItem('theme-mode', prefersDark ? 'dark' : 'light');
        } else {
            document.documentElement.setAttribute('data-theme', mode);
            localStorage.setItem('theme-mode', mode);
        }
    };

    return (
        <div>
            <div className="settings-header">
                <div className="settings-header__icon">
                    <Settings size={22} />
                </div>
                <div>
                    <h1 className="page-title">Ayarlar</h1>
                    <p className="settings-desc">Uygulama tercihlerini ve sistem ayarlarını yönetin.</p>
                </div>
            </div>

            <div className="settings-grid">
                {/* Theme Section */}
                <div className="settings-card">
                    <div className="settings-card__header">
                        <Palette size={18} />
                        <h2>Tema</h2>
                    </div>
                    <p className="settings-card__desc">Arayüz görünümünü tercihlerinize göre ayarlayın.</p>
                    <div className="theme-options">
                        <button
                            className={`theme-option ${themeMode === 'light' ? 'theme-option--active' : ''}`}
                            onClick={() => handleThemeChange('light')}
                        >
                            <Sun size={20} />
                            <span>Açık</span>
                        </button>
                        <button
                            className={`theme-option ${themeMode === 'dark' ? 'theme-option--active' : ''}`}
                            onClick={() => handleThemeChange('dark')}
                        >
                            <Moon size={20} />
                            <span>Koyu</span>
                        </button>
                        <button
                            className={`theme-option ${themeMode === 'system' ? 'theme-option--active' : ''}`}
                            onClick={() => handleThemeChange('system')}
                        >
                            <Monitor size={20} />
                            <span>Sistem</span>
                        </button>
                    </div>
                </div>

                {/* Notifications Section */}
                <div className="settings-card">
                    <div className="settings-card__header">
                        <Bell size={18} />
                        <h2>Bildirimler</h2>
                    </div>
                    <p className="settings-card__desc">Sistem bildirim tercihlerini yönetin.</p>
                    <div className="settings-toggles">
                        <div className="toggle-row">
                            <div>
                                <div className="toggle-label">Bildirimler</div>
                                <div className="toggle-hint">İşlem sonuçları için bildirim göster</div>
                            </div>
                            <button
                                className={`toggle-switch ${notifications ? 'toggle-switch--on' : ''}`}
                                onClick={() => setNotifications(!notifications)}
                            >
                                <div className="toggle-switch__dot" />
                            </button>
                        </div>
                        <div className="toggle-row">
                            <div>
                                <div className="toggle-label">Kompakt Mod</div>
                                <div className="toggle-hint">Tablo satırlarını daha küçük göster</div>
                            </div>
                            <button
                                className={`toggle-switch ${compactMode ? 'toggle-switch--on' : ''}`}
                                onClick={() => setCompactMode(!compactMode)}
                            >
                                <div className="toggle-switch__dot" />
                            </button>
                        </div>
                    </div>
                </div>

                {/* Database Section */}
                <div className="settings-card">
                    <div className="settings-card__header">
                        <Database size={18} />
                        <h2>Veritabanı</h2>
                    </div>
                    <p className="settings-card__desc">Veritabanı bilgileri ve durum kontrolü.</p>
                    <div className="db-info">
                        <div className="db-row">
                            <span className="db-label">Sağlayıcı</span>
                            <span className="db-value">PostgreSQL 16 (Oracle)</span>
                        </div>
                        <div className="db-row">
                            <span className="db-label">ORM</span>
                            <span className="db-value">Prisma</span>
                        </div>
                        <div className="db-row">
                            <span className="db-label">Durum</span>
                            <span className="db-status db-status--ok">
                                <span className="db-status__dot" /> Bağlı
                            </span>
                        </div>
                    </div>
                </div>

                {/* Security Section */}
                <div className="settings-card">
                    <div className="settings-card__header">
                        <Shield size={18} />
                        <h2>Güvenlik</h2>
                    </div>
                    <p className="settings-card__desc">Kimlik doğrulama ve güvenlik bilgileri.</p>
                    <div className="db-info">
                        <div className="db-row">
                            <span className="db-label">Auth Sağlayıcı</span>
                            <span className="db-value">Yerel Oturum (Oracle PostgreSQL)</span>
                        </div>
                        <div className="db-row">
                            <span className="db-label">Oturum</span>
                            <span className="db-status db-status--ok">
                                <span className="db-status__dot" /> Aktif
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Info Banner */}
            <div className="settings-info">
                <Info size={16} />
                <span>FiyatVer Admin v1.0 — Next.js + Prisma + Oracle PostgreSQL</span>
            </div>


        </div>
    );
}

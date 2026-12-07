'use client';

/* Hallmark · pre-emit critique: P5 H5 E5 S5 R5 V5
 * genre: editorial · macrostructure: Masthead + 3-Tab Architectural Account / Security-Sessions / Alerts-Garage Hub
 * theme: FiyatVer system tokens (Obsidian #0a0a0a / Limestone #f3f2ee)
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowUpRight,
  BellRing,
  Camera,
  Heart,
  Laptop,
  Lock,
  LogOut,
  Mail,
  ShieldCheck,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { useToast } from '@/components/Toast';
import { deletePriceAlert } from '@/actions/alerts';
import {
  deleteAccount,
  listMySessions,
  revokeAllOtherSessions,
  revokeMySession,
  updateEmail,
  updatePassword,
  updateProfile,
} from './actions';
import type { SessionDeviceInfo } from '@/lib/auth';

interface ProfileUser {
  id: string;
  email: string;
  fullName: string | null;
  role: 'admin' | 'user';
  avatarUrl: string | null;
  createdAt: string;
}

interface AlertRow {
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

interface LiteFavorite {
  id: string;
  modelId: string;
  model: {
    name: string;
    slug: string;
    brand: { name: string; slug: string };
  };
}

type ProfileTab = 'general' | 'security' | 'garage';

const ALLOWED_AVATAR_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_AVATAR_SIZE_BYTES = 2 * 1024 * 1024;
const TL_FMT = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 });

function formatDate(iso: string) {
  try {
    return new Date(iso).toLocaleDateString('tr-TR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

export default function ProfilePage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [user, setUser] = useState<ProfileUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<ProfileTab>('general');
  const [updating, setUpdating] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const confirmTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [sessions, setSessions] = useState<SessionDeviceInfo[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);

  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [favorites, setFavorites] = useState<LiteFavorite[]>([]);
  const [garageLoading, setGarageLoading] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch('/api/auth/me', { cache: 'no-store' });
        const data = (res.ok ? await res.json() : { authenticated: false, user: null }) as {
          authenticated?: boolean;
          user?: ProfileUser | null;
        };
        if (!alive) return;
        if (!data.authenticated || !data.user) {
          router.replace('/login?next=%2Fprofil');
          return;
        }
        setUser(data.user);
        setLoading(false);
      } catch {
        if (alive) router.replace('/login?next=%2Fprofil');
      }
    })();
    return () => {
      alive = false;
      if (confirmTimer.current) clearTimeout(confirmTimer.current);
    };
  }, [router]);

  const loadSessions = useCallback(async () => {
    setSessionsLoading(true);
    try {
      const res = await listMySessions();
      if (res.sessions) setSessions(res.sessions);
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  const loadGarageAndAlerts = useCallback(async () => {
    setGarageLoading(true);
    try {
      const [alertsRes, favsRes] = await Promise.all([
        fetch('/api/alerts', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
        fetch('/api/favorites?lite=1', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : [])),
      ]);
      setAlerts(Array.isArray(alertsRes?.alerts) ? alertsRes.alerts : []);
      setFavorites(Array.isArray(favsRes) ? favsRes : []);
    } finally {
      setGarageLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    const timer = window.setTimeout(() => {
      if (activeTab === 'security') void loadSessions();
      if (activeTab === 'garage') void loadGarageAndAlerts();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [activeTab, user, loadSessions, loadGarageAndAlerts]);

  const handleUpdateName = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setUpdating('name');
    const fd = new FormData(e.currentTarget);
    const nextName = String(fd.get('fullName') ?? '').trim();
    const res = await updateProfile(fd);
    if (res.success) {
      if (user) setUser({ ...user, fullName: nextName || null });
      window.dispatchEvent(new Event('fv-auth-changed'));
      showToast(res.success, 'success');
    } else if (res.error) {
      showToast(res.error, 'error');
    }
    setUpdating(null);
  };

  const handleUpdateEmail = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setUpdating('email');
    const email = String(new FormData(e.currentTarget).get('email') ?? '').trim().toLowerCase();
    const res = await updateEmail(email);
    if (res.success) {
      if (user) setUser({ ...user, email });
      window.dispatchEvent(new Event('fv-auth-changed'));
      showToast(res.success, 'success');
    } else if (res.error) {
      showToast(res.error, 'error');
    }
    setUpdating(null);
  };

  const handleUpdatePassword = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const currentPass = String(fd.get('currentPassword') ?? '');
    const pass = String(fd.get('password') ?? '');
    const confirm = String(fd.get('confirmPassword') ?? '');

    if (pass !== confirm) {
      showToast('Yeni şifreler eşleşmiyor.', 'error');
      return;
    }

    setUpdating('password');
    const res = await updatePassword(pass, currentPass);
    if (res.success) {
      showToast(res.success, 'success');
      form.reset();
      void loadSessions();
    } else if (res.error) {
      showToast(res.error, 'error');
    }
    setUpdating(null);
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = e.target.files?.[0];
    if (!file || !user) return;

    if (!ALLOWED_AVATAR_TYPES.has(file.type)) {
      showToast('Yalnızca JPG, PNG veya WEBP yükleyebilirsiniz.', 'error');
      input.value = '';
      return;
    }
    if (file.size > MAX_AVATAR_SIZE_BYTES) {
      showToast('Profil resmi en fazla 2 MB olabilir.', 'error');
      input.value = '';
      return;
    }

    setUpdating('avatar');
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/profile/avatar', { method: 'POST', body: fd });
      const payload = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        avatarUrl?: string;
        error?: string;
      };
      if (!res.ok || !payload.avatarUrl) {
        showToast(payload.error || 'Resim yüklenemedi.', 'error');
        return;
      }
      setUser({ ...user, avatarUrl: payload.avatarUrl });
      window.dispatchEvent(new Event('fv-auth-changed'));
      showToast('Profil fotoğrafı güncellendi.', 'success');
    } catch {
      showToast('Resim yüklenirken bağlantı hatası oluştu.', 'error');
    } finally {
      input.value = '';
      setUpdating(null);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    setUpdating(`sess-${sessionId}`);
    const res = await revokeMySession(sessionId);
    if (res.success) {
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      showToast(res.success, 'success');
    } else if (res.error) {
      showToast(res.error, 'error');
    }
    setUpdating(null);
  };

  const handleRevokeOtherSessions = async () => {
    setUpdating('revoke-others');
    const res = await revokeAllOtherSessions();
    if (res.success) {
      setSessions((prev) => prev.filter((s) => s.isCurrent));
      showToast(res.success, 'success');
    } else if (res.error) {
      showToast(res.error, 'error');
    }
    setUpdating(null);
  };

  const handleDeleteAlert = async (modelId: string) => {
    setUpdating(`alert-${modelId}`);
    const res = await deletePriceAlert(modelId);
    if (res.success) {
      setAlerts((prev) => prev.filter((a) => a.modelId !== modelId));
      showToast('Fiyat alarmı kaldırıldı.', 'info');
    } else if (res.error) {
      showToast(res.error, 'error');
    }
    setUpdating(null);
  };

  const handleLogout = async () => {
    setUpdating('logout');
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    window.dispatchEvent(new Event('fv-auth-changed'));
    router.replace('/');
    router.refresh();
  };

  const handleDeleteAccount = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      confirmTimer.current = setTimeout(() => setConfirmDelete(false), 4000);
      showToast('Hesabınızı kalıcı silmek için butona tekrar basın.', 'info');
      return;
    }
    if (confirmTimer.current) clearTimeout(confirmTimer.current);
    setConfirmDelete(false);
    setUpdating('delete');
    const res = await deleteAccount();
    if (res?.error) {
      showToast(res.error, 'error');
      setUpdating(null);
      return;
    }
    window.dispatchEvent(new Event('fv-auth-changed'));
    showToast('Hesabınız kalıcı olarak silindi.', 'info');
    router.replace('/');
    router.refresh();
  };

  if (loading || !user) {
    return (
      <main className="pr-page">
        <div className="pr-shell">
          <div className="pr-loading">Hesap bilgileri yükleniyor…</div>
        </div>
      </main>
    );
  }

  const displayName = user.fullName || user.email.split('@')[0] || 'Kullanıcı';
  const avatarSrc =
    user.avatarUrl ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName)}&background=random`;
  const otherSessionCount = sessions.filter((s) => !s.isCurrent).length;

  return (
    <main className="pr-page">
      <div className="pr-shell">
        <header className="pr-head">
          <div className="pr-head__left">
            <div className="pr-avatar-wrap">
              <Image
                src={avatarSrc}
                alt={displayName}
                width={72}
                height={72}
                unoptimized
                className="pr-avatar"
              />
              <button
                type="button"
                className="pr-avatar-btn"
                onClick={() => fileInputRef.current?.click()}
                disabled={updating === 'avatar'}
                aria-label="Profil fotoğrafını değiştir"
              >
                <Camera size={14} />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleAvatarUpload}
                style={{ display: 'none' }}
              />
            </div>

            <div>
              <div className="pr-role-line">
                <span>{user.role === 'admin' ? 'Yönetici Hesabı' : 'Standart Hesap'}</span>
                <span aria-hidden="true">·</span>
                <span>Kayıt: {formatDate(user.createdAt)}</span>
              </div>
              <h1 className="pr-title">{displayName}</h1>
              <p className="pr-email">{user.email}</p>
            </div>
          </div>

          <div className="pr-head__actions">
            {user.role === 'admin' && (
              <Link href="/admin" className="pr-btn pr-btn--ghost">
                <span>Yönetim Paneli</span>
                <ArrowUpRight size={14} />
              </Link>
            )}
            <button
              type="button"
              className="pr-btn pr-btn--ghost"
              onClick={handleLogout}
              disabled={updating === 'logout'}
            >
              <LogOut size={14} />
              <span>Çıkış Yap</span>
            </button>
          </div>
        </header>

        <nav className="pr-tabs" role="tablist" aria-label="Hesap sekmeleri">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'general'}
            className={`pr-tab${activeTab === 'general' ? ' is-active' : ''}`}
            onClick={() => setActiveTab('general')}
          >
            <UserIcon size={15} />
            <span>Genel Bilgiler</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'security'}
            className={`pr-tab${activeTab === 'security' ? ' is-active' : ''}`}
            onClick={() => setActiveTab('security')}
          >
            <ShieldCheck size={15} />
            <span>Güvenlik &amp; Oturumlar</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'garage'}
            className={`pr-tab${activeTab === 'garage' ? ' is-active' : ''}`}
            onClick={() => setActiveTab('garage')}
          >
            <BellRing size={15} />
            <span>Alarmlar &amp; Garaj</span>
          </button>
        </nav>

        {activeTab === 'general' && (
          <div className="pr-grid">
            <section className="pr-card">
              <div className="pr-card__head">
                <UserIcon size={17} />
                <div>
                  <h2>Profil Adı</h2>
                  <p>Yorum ve üst menüde görünen adınız.</p>
                </div>
              </div>
              <form onSubmit={handleUpdateName} className="pr-form">
                <label className="pr-label" htmlFor="fullName">
                  Ad Soyad
                </label>
                <input
                  id="fullName"
                  name="fullName"
                  type="text"
                  defaultValue={user.fullName || ''}
                  placeholder="Adınız Soyadınız"
                  maxLength={100}
                  className="pr-input"
                />
                <div className="pr-form__foot">
                  <button
                    type="submit"
                    className="pr-btn pr-btn--primary"
                    disabled={updating === 'name'}
                  >
                    {updating === 'name' ? 'Kaydediliyor…' : 'Kaydet'}
                  </button>
                </div>
              </form>
            </section>

            <section className="pr-card">
              <div className="pr-card__head">
                <Mail size={17} />
                <div>
                  <h2>E-posta Adresi</h2>
                  <p>Giriş ve fiyat alarm bildirimlerinizde kullanılır.</p>
                </div>
              </div>
              <form onSubmit={handleUpdateEmail} className="pr-form">
                <label className="pr-label" htmlFor="email">
                  E-posta
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  defaultValue={user.email}
                  required
                  className="pr-input"
                />
                <div className="pr-form__foot">
                  <button
                    type="submit"
                    className="pr-btn pr-btn--primary"
                    disabled={updating === 'email'}
                  >
                    {updating === 'email' ? 'Güncelleniyor…' : 'E-postayı Güncelle'}
                  </button>
                </div>
              </form>
            </section>

            <section className="pr-card pr-card--danger pr-card--full">
              <div className="pr-card__head">
                <AlertTriangle size={17} />
                <div>
                  <h2>Tehlikeli Bölge — Hesabı Kalıcı Sil</h2>
                  <p>
                    Profiliniz, tüm oturumlarınız, favorileriniz ve aktif fiyat alarmlarınız geri
                    döndürülemez şekilde silinir.
                  </p>
                </div>
              </div>
              <button
                type="button"
                className={`pr-btn pr-btn--danger${confirmDelete ? ' is-armed' : ''}`}
                onClick={handleDeleteAccount}
                disabled={updating === 'delete'}
              >
                <Trash2 size={14} />
                <span>
                  {updating === 'delete'
                    ? 'Siliniyor…'
                    : confirmDelete
                      ? 'Onaylamak için tekrar tıklayın'
                      : 'Hesabımı Kalıcı Sil'}
                </span>
              </button>
            </section>
          </div>
        )}

        {activeTab === 'security' && (
          <div className="pr-grid">
            <section className="pr-card">
              <div className="pr-card__head">
                <Lock size={17} />
                <div>
                  <h2>Şifre Değiştir</h2>
                  <p>Şifre güncellendiğinde diğer cihazlardaki oturumlar otomatik kapatılır.</p>
                </div>
              </div>
              <form onSubmit={handleUpdatePassword} className="pr-form">
                <label className="pr-label" htmlFor="currentPassword">
                  Mevcut Şifre
                </label>
                <input
                  id="currentPassword"
                  name="currentPassword"
                  type="password"
                  required
                  placeholder="Mevcut şifreniz"
                  className="pr-input"
                />

                <label className="pr-label" htmlFor="password">
                  Yeni Şifre (en az 8 karakter)
                </label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  required
                  minLength={8}
                  placeholder="Yeni şifreniz"
                  className="pr-input"
                />

                <label className="pr-label" htmlFor="confirmPassword">
                  Yeni Şifre (Tekrar)
                </label>
                <input
                  id="confirmPassword"
                  name="confirmPassword"
                  type="password"
                  required
                  minLength={8}
                  placeholder="Yeni şifreyi tekrar girin"
                  className="pr-input"
                />

                <div className="pr-form__foot">
                  <button
                    type="submit"
                    className="pr-btn pr-btn--primary"
                    disabled={updating === 'password'}
                  >
                    {updating === 'password' ? 'Güncelleniyor…' : 'Şifreyi Güncelle'}
                  </button>
                </div>
              </form>
            </section>

            <section className="pr-card">
              <div className="pr-card__head pr-card__head--between">
                <div className="pr-card__head-l">
                  <Laptop size={17} />
                  <div>
                    <h2>Aktif Oturumlar ({sessions.length})</h2>
                    <p>Hesabınızda şu an açık bulunan tarayıcı ve cihazlar.</p>
                  </div>
                </div>
                {otherSessionCount > 0 && (
                  <button
                    type="button"
                    className="pr-btn pr-btn--ghost pr-btn--sm"
                    onClick={handleRevokeOtherSessions}
                    disabled={updating === 'revoke-others'}
                  >
                    Diğerlerini Kapat ({otherSessionCount})
                  </button>
                )}
              </div>

              {sessionsLoading ? (
                <p className="pr-muted">Oturumlar yükleniyor…</p>
              ) : sessions.length === 0 ? (
                <p className="pr-muted">Aktif oturum bulunamadı.</p>
              ) : (
                <div className="pr-list">
                  {sessions.map((s) => (
                    <div key={s.id} className="pr-list-row">
                      <div className="pr-list-row__main">
                        <strong>
                          {s.deviceLabel}
                          {s.isCurrent && <span className="pr-current-tag">Bu Cihaz</span>}
                        </strong>
                        <span>
                          Açılış: {formatDate(s.createdAt)} · Bitiş: {formatDate(s.expiresAt)}
                        </span>
                      </div>
                      {!s.isCurrent && (
                        <button
                          type="button"
                          className="pr-btn pr-btn--ghost pr-btn--sm"
                          onClick={() => handleRevokeSession(s.id)}
                          disabled={updating === `sess-${s.id}`}
                        >
                          Kapat
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {activeTab === 'garage' && (
          <div className="pr-grid">
            <section className="pr-card">
              <div className="pr-card__head pr-card__head--between">
                <div className="pr-card__head-l">
                  <BellRing size={17} />
                  <div>
                    <h2>Fiyat Alarmlarım ({alerts.length})</h2>
                    <p>Fiyat düşüşü izlenen araçlarınız.</p>
                  </div>
                </div>
              </div>

              {garageLoading ? (
                <p className="pr-muted">Alarmlar yükleniyor…</p>
              ) : alerts.length === 0 ? (
                <p className="pr-muted">
                  Henüz aktif fiyat alarmınız yok. Herhangi bir model sayfasından veya Garajım
                  ekranından alarm kurabilirsiniz.
                </p>
              ) : (
                <div className="pr-list">
                  {alerts.map((a) => (
                    <div key={a.id} className="pr-list-row">
                      <div className="pr-list-row__main">
                        <Link
                          href={`/fiyatlar/${a.model.brand.slug}/${a.model.slug}`}
                          className="pr-row-link"
                        >
                          {a.model.brand.name} {a.model.name} <ArrowUpRight size={13} />
                        </Link>
                        <span>
                          {a.targetPrice
                            ? `Hedef: ≤ ${TL_FMT.format(a.targetPrice)} ₺`
                            : 'Her fiyat düşüşünde bildir'}{' '}
                          · Baz: {TL_FMT.format(a.baselinePrice)} ₺
                        </span>
                      </div>
                      <button
                        type="button"
                        className="pr-btn pr-btn--ghost pr-btn--sm"
                        onClick={() => handleDeleteAlert(a.modelId)}
                        disabled={updating === `alert-${a.modelId}`}
                      >
                        <Trash2 size={13} /> Sil
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="pr-card">
              <div className="pr-card__head pr-card__head--between">
                <div className="pr-card__head-l">
                  <Heart size={17} />
                  <div>
                    <h2>Kayıtlı Garajım ({favorites.length})</h2>
                    <p>Hesabınızla tüm cihazlarda eşitlenen favori araçlar.</p>
                  </div>
                </div>
                <Link href="/favorilerim" className="pr-btn pr-btn--primary pr-btn--sm">
                  Garaja Git <ArrowUpRight size={13} />
                </Link>
              </div>

              {garageLoading ? (
                <p className="pr-muted">Favoriler yükleniyor…</p>
              ) : favorites.length === 0 ? (
                <p className="pr-muted">Garajınızda henüz kayıtlı araç yok.</p>
              ) : (
                <div className="pr-list">
                  {favorites.slice(0, 8).map((f) => (
                    <div key={f.id} className="pr-list-row">
                      <Link
                        href={`/fiyatlar/${f.model.brand.slug}/${f.model.slug}`}
                        className="pr-row-link"
                      >
                        {f.model.brand.name} {f.model.name} <ArrowUpRight size={13} />
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>

      <style jsx global>{`
        .pr-page {
          --pr-panel: var(--bg-card);
          --pr-soft: var(--bg-glass);
          --pr-hover: var(--bg-glass-strong);
          --pr-rule: var(--border-subtle);
          --pr-rule-strong: var(--border-highlight);
          --pr-ink: var(--fg-primary);
          --pr-ink-2: var(--fg-secondary);
          --pr-muted: var(--fg-muted);
          --pr-ok: var(--accent-success);
          --pr-danger: #ef4444;
          --pr-btn-bg: #f5f5f5;
          --pr-btn-fg: #0a0a0a;

          min-height: 100vh;
          padding: 7.25rem 1.5rem 5.5rem;
          color: var(--pr-ink);
          font-variant-numeric: tabular-nums;
          overflow-x: clip;
        }

        [data-theme='light'] .pr-page {
          --pr-danger: #b91c1c;
          --pr-btn-bg: #141412;
          --pr-btn-fg: #ffffff;
        }

        .pr-shell {
          max-width: 1120px;
          margin: 0 auto;
          display: flex;
          flex-direction: column;
          gap: 28px;
        }

        .pr-loading {
          padding: 80px 0;
          text-align: center;
          color: var(--pr-muted);
        }

        .pr-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 20px;
          flex-wrap: wrap;
          padding-bottom: 24px;
          border-bottom: 1px solid var(--pr-rule-strong);
        }

        .pr-head__left {
          display: flex;
          align-items: center;
          gap: 18px;
        }

        .pr-avatar-wrap {
          position: relative;
          width: 72px;
          height: 72px;
          flex-shrink: 0;
        }

        .pr-avatar {
          width: 72px;
          height: 72px;
          border-radius: 50%;
          object-fit: cover;
          border: 1px solid var(--pr-rule-strong);
        }

        .pr-avatar-btn {
          position: absolute;
          right: -2px;
          bottom: -2px;
          width: 28px;
          height: 28px;
          border-radius: 50%;
          border: 1px solid var(--pr-rule-strong);
          background: var(--pr-panel);
          color: var(--pr-ink);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
        }

        .pr-role-line {
          display: flex;
          align-items: center;
          gap: 7px;
          font-family: var(--font-mono);
          font-size: 0.72rem;
          color: var(--pr-muted);
        }

        .pr-title {
          margin: 3px 0 0;
          font-family: var(--font-display);
          font-size: clamp(1.5rem, 3vw, 2.1rem);
          font-weight: 800;
          letter-spacing: -0.025em;
        }

        .pr-email {
          margin: 2px 0 0;
          font-size: 0.88rem;
          color: var(--pr-ink-2);
        }

        .pr-head__actions {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }

        .pr-tabs {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
          border-bottom: 1px solid var(--pr-rule);
        }

        .pr-tab {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          padding: 10px 14px;
          border: none;
          border-bottom: 2px solid transparent;
          background: transparent;
          color: var(--pr-muted);
          font-size: 0.86rem;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
        }

        .pr-tab:hover {
          color: var(--pr-ink);
        }

        .pr-tab.is-active {
          color: var(--pr-ink);
          border-bottom-color: var(--pr-ink);
        }

        .pr-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 20px;
          align-items: start;
        }

        .pr-card {
          border: 1px solid var(--pr-rule-strong);
          border-radius: 18px;
          background: var(--pr-panel);
          padding: 22px 24px;
          display: flex;
          flex-direction: column;
          gap: 18px;
        }

        .pr-card--full {
          grid-column: 1 / -1;
          flex-direction: row;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
        }

        .pr-card--danger {
          border-color: rgba(239, 68, 68, 0.28);
        }

        .pr-card__head {
          display: flex;
          align-items: flex-start;
          gap: 12px;
        }

        .pr-card__head--between {
          justify-content: space-between;
          flex-wrap: wrap;
        }

        .pr-card__head-l {
          display: flex;
          align-items: flex-start;
          gap: 12px;
        }

        .pr-card__head h2 {
          margin: 0;
          font-size: 1rem;
          font-weight: 750;
        }

        .pr-card__head p {
          margin: 3px 0 0;
          font-size: 0.8rem;
          color: var(--pr-muted);
          line-height: 1.45;
        }

        .pr-form {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .pr-label {
          font-size: 0.78rem;
          font-weight: 600;
          color: var(--pr-ink-2);
        }

        .pr-input {
          height: 40px;
          padding: 0 13px;
          border-radius: 10px;
          border: 1px solid var(--pr-rule-strong);
          background: var(--pr-soft);
          color: var(--pr-ink);
          font-size: 0.88rem;
          outline: none;
        }

        .pr-input:focus {
          border-color: var(--pr-ok);
        }

        .pr-form__foot {
          margin-top: 6px;
        }

        .pr-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          height: 38px;
          padding: 0 16px;
          border-radius: 99px;
          font-size: 0.82rem;
          font-weight: 600;
          text-decoration: none;
          cursor: pointer;
          white-space: nowrap;
          transition: opacity 0.15s, background-color 0.15s;
        }

        .pr-btn--sm {
          height: 32px;
          padding: 0 12px;
          font-size: 0.76rem;
        }

        .pr-btn--primary {
          background: var(--pr-btn-bg);
          color: var(--pr-btn-fg);
          border: 1px solid transparent;
        }

        .pr-btn--primary:hover {
          opacity: 0.9;
        }

        .pr-btn--ghost {
          background: transparent;
          color: var(--pr-ink);
          border: 1px solid var(--pr-rule-strong);
        }

        .pr-btn--ghost:hover {
          background: var(--pr-hover);
        }

        .pr-btn--danger {
          background: transparent;
          color: var(--pr-danger);
          border: 1px solid rgba(239, 68, 68, 0.35);
        }

        .pr-btn--danger.is-armed {
          background: var(--pr-danger);
          color: #ffffff;
          border-color: transparent;
        }

        .pr-list {
          display: flex;
          flex-direction: column;
        }

        .pr-list-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 12px 0;
          border-top: 1px solid var(--pr-rule);
        }

        .pr-list-row__main {
          display: flex;
          flex-direction: column;
          gap: 2px;
          min-width: 0;
        }

        .pr-list-row__main strong {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 0.88rem;
          font-weight: 700;
        }

        .pr-list-row__main span {
          font-size: 0.76rem;
          color: var(--pr-muted);
        }

        .pr-current-tag {
          font-family: var(--font-mono);
          font-size: 0.68rem;
          font-weight: 700;
          color: var(--pr-ok);
          border: 1px solid var(--pr-ok);
          border-radius: 99px;
          padding: 1px 7px;
        }

        .pr-row-link {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          color: var(--pr-ink);
          font-size: 0.88rem;
          font-weight: 700;
          text-decoration: none;
        }

        .pr-row-link:hover {
          text-decoration: underline;
          text-underline-offset: 3px;
        }

        .pr-muted {
          margin: 0;
          font-size: 0.84rem;
          color: var(--pr-muted);
          line-height: 1.5;
        }

        @media (max-width: 820px) {
          .pr-grid {
            grid-template-columns: minmax(0, 1fr);
          }
          .pr-page {
            padding: 6.25rem 1rem 4rem;
          }
        }
      `}</style>
    </main>
  );
}

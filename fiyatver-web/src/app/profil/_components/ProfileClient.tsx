'use client';

import { useState, useRef, useEffect, useMemo } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowUpRight,
  Bell,
  Bike,
  Camera,
  Car,
  Check,
  CheckCheck,
  Eye,
  EyeOff,
  GitCompareArrows,
  Heart,
  Laptop,
  LayoutGrid,
  LogOut,
  Pencil,
  Shield,
  Smartphone,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useToast } from '@/components/Toast';
import {
  deletePriceAlert,
  markNotificationsRead,
  upsertPriceAlert,
} from '@/actions/alerts';
import { toggleFavorite } from '@/actions/favorites';
import { FAVORITES_CHANGED_EVENT } from '@/lib/guest-favorites';
import { BODY_TYPE_LABELS } from '@/lib/vehicle-specs';
import { isTransparentStudioImage } from '@/lib/media-thumb';
import type { AuthUser, SessionDeviceInfo } from '@/lib/auth';
import {
  deleteAccount,
  listMySessions,
  removeAvatar,
  revokeAllOtherSessions,
  revokeMySession,
  updateEmail,
  updatePassword,
  updateProfile,
} from '../actions';

export type ProfileSectionId = 'overview' | 'alerts' | 'account' | 'security';

export interface ProfileAlertItem {
  id: string;
  modelId: string;
  targetPrice: number | null;
  baselinePrice: number;
  currentPrice: number;
  triggeredAt: string | null;
  createdAt: string;
  brandName: string;
  brandSlug: string;
  modelName: string;
  modelSlug: string;
  imageUrl: string | null;
  vehicleCategory: string;
  href: string;
}

export interface ProfileNotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  href: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface ProfileFavoriteItem {
  id: string;
  modelId: string;
  createdAt: string;
  brandName: string;
  brandSlug: string;
  modelName: string;
  modelSlug: string;
  imageUrl: string | null;
  vehicleCategory: string;
  bodyType: string | null;
  trimCount: number;
  minPrice: number;
  hasCampaign: boolean;
  href: string;
}

interface ProfileClientProps {
  initialUser: AuthUser;
  initialHasPassword: boolean;
  initialHasGoogle: boolean;
  initialSessions: SessionDeviceInfo[];
  initialAlerts: ProfileAlertItem[];
  initialNotifications: ProfileNotificationItem[];
  initialFavorites: ProfileFavoriteItem[];
  initialSection: ProfileSectionId;
}

const ALLOWED_AVATAR_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_AVATAR_SIZE_BYTES = 2 * 1024 * 1024;
const TL_FMT = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 });
const VALID_SECTIONS = new Set<ProfileSectionId>(['overview', 'alerts', 'account', 'security']);

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('tr-TR', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'Europe/Istanbul',
    });
  } catch {
    return '—';
  }
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'Ü';
  if (parts.length === 1) return parts[0].slice(0, 2).toLocaleUpperCase('tr-TR');
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toLocaleUpperCase('tr-TR');
}

function isMobileDevice(label: string): boolean {
  const low = label.toLowerCase();
  return low.includes('iphone') || low.includes('android') || low.includes('ipad');
}

function formatPriceInput(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (!digits) return '';
  return TL_FMT.format(Number(digits));
}

function parsePriceInput(value: string): number {
  const digits = value.replace(/\D/g, '');
  return digits ? Number(digits) : 0;
}

export default function ProfileClient({
  initialUser,
  initialHasPassword,
  initialHasGoogle,
  initialSessions,
  initialAlerts,
  initialNotifications,
  initialFavorites,
  initialSection,
}: ProfileClientProps) {
  const { showToast } = useToast();

  const [section, setSection] = useState<ProfileSectionId>(initialSection);
  const [user, setUser] = useState<AuthUser>(initialUser);
  const [hasPassword, setHasPassword] = useState<boolean>(initialHasPassword);
  const [sessions, setSessions] = useState<SessionDeviceInfo[]>(initialSessions);
  const [alerts, setAlerts] = useState<ProfileAlertItem[]>(initialAlerts);
  const [notifications, setNotifications] = useState<ProfileNotificationItem[]>(initialNotifications);
  const [favorites, setFavorites] = useState<ProfileFavoriteItem[]>(initialFavorites);

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [brokenAvatarUrl, setBrokenAvatarUrl] = useState<string | null>(null);

  // Account controlled fields (dirty tracking)
  const [fullNameInput, setFullNameInput] = useState(initialUser.fullName ?? '');
  const [emailInput, setEmailInput] = useState(initialUser.email);
  const [emailCurrentPass, setEmailCurrentPass] = useState('');

  // Security password form
  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteCurrentPass, setDeleteCurrentPass] = useState('');

  // Inline alert editor state
  const [editingAlertId, setEditingAlertId] = useState<string | null>(null);
  const [editMode, setEditMode] = useState<'any' | 'target'>('target');
  const [editTargetStr, setEditTargetStr] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const displayName = user.fullName?.trim() || user.email.split('@')[0] || 'Kullanıcı';
  const initials = useMemo(() => getInitials(displayName), [displayName]);
  const showAvatarImg = Boolean(user.avatarUrl && brokenAvatarUrl !== user.avatarUrl);
  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );
  const otherSessionCount = useMemo(
    () => sessions.filter((s) => !s.isCurrent).length,
    [sessions]
  );

  const compareCarHref = useMemo(() => {
    const cars = favorites.filter((f) => f.vehicleCategory !== 'Motosiklet').slice(0, 3);
    if (cars.length < 2) return null;
    const keys = cars.map((c) => `${c.brandSlug}/${c.modelSlug}`).join(',');
    return `/karsilastir?models=${encodeURIComponent(keys)}`;
  }, [favorites]);

  const nameDirty = fullNameInput.trim() !== (user.fullName ?? '').trim();
  const emailDirty = emailInput.trim().toLowerCase() !== user.email.toLowerCase();

  // Sync URL query cleanly without breaking Next.js App Router history state
  const selectSection = (next: ProfileSectionId) => {
    setSection(next);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (next === 'overview') {
        url.searchParams.delete('tab');
      } else {
        url.searchParams.set('tab', next);
      }
      window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}`);
    }
  };

  useEffect(() => {
    const onPopState = () => {
      const params = new URLSearchParams(window.location.search);
      const tab = (params.get('tab') || '').toLowerCase() as ProfileSectionId;
      setSection(VALID_SECTIONS.has(tab) ? tab : 'overview');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // ── Handlers ──
  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_AVATAR_TYPES.has(file.type)) {
      showToast('Yalnızca JPG, PNG veya WEBP yükleyebilirsiniz.', 'error');
      input.value = '';
      return;
    }
    if (file.size > MAX_AVATAR_SIZE_BYTES) {
      showToast('Profil fotoğrafı en fazla 2 MB olabilir.', 'error');
      input.value = '';
      return;
    }

    setBusyKey('avatar');
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/profile/avatar', { method: 'POST', body: fd });
      const payload = (await res.json().catch(() => ({}))) as {
        avatarUrl?: string;
        error?: string;
      };
      if (!res.ok || !payload.avatarUrl) {
        showToast(payload.error || 'Fotoğraf yüklenemedi.', 'error');
        return;
      }
      setUser((prev) => ({ ...prev, avatarUrl: payload.avatarUrl ?? null }));
      setBrokenAvatarUrl(null);
      window.dispatchEvent(new Event('fv-auth-changed'));
      showToast('Profil fotoğrafı güncellendi.', 'success');
    } catch {
      showToast('Yükleme sırasında bağlantı hatası oluştu.', 'error');
    } finally {
      input.value = '';
      setBusyKey(null);
    }
  };

  const handleRemoveAvatar = async () => {
    setBusyKey('avatar-remove');
    const res = await removeAvatar();
    if (res.success) {
      setUser((prev) => ({ ...prev, avatarUrl: null }));
      setBrokenAvatarUrl(null);
      window.dispatchEvent(new Event('fv-auth-changed'));
      showToast(res.success, 'info');
    } else if (res.error) {
      showToast(res.error, 'error');
    }
    setBusyKey(null);
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameDirty) return;
    setBusyKey('name');
    const fd = new FormData();
    const cleaned = fullNameInput.trim();
    fd.append('fullName', cleaned);
    const res = await updateProfile(fd);
    if (res.success) {
      setUser((prev) => ({ ...prev, fullName: cleaned || null }));
      setFullNameInput(cleaned);
      window.dispatchEvent(new Event('fv-auth-changed'));
      showToast(res.success, 'success');
    } else if (res.error) {
      showToast(res.error, 'error');
    }
    setBusyKey(null);
  };

  const handleSaveEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailDirty || initialHasGoogle) return;
    if (hasPassword && !emailCurrentPass) {
      showToast('Güvenlik için mevcut şifrenizi girmeniz gerekiyor.', 'error');
      return;
    }
    setBusyKey('email');
    const cleaned = emailInput.trim().toLowerCase();
    const res = await updateEmail(cleaned, hasPassword ? emailCurrentPass : undefined);
    if (res.success) {
      setUser((prev) => ({ ...prev, email: cleaned }));
      setEmailInput(cleaned);
      setEmailCurrentPass('');
      window.dispatchEvent(new Event('fv-auth-changed'));
      showToast(res.success, 'success');
    } else if (res.error) {
      showToast(res.error, 'error');
    }
    setBusyKey(null);
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPass.length < 8) {
      showToast('Yeni şifreniz en az 8 karakter olmalıdır.', 'error');
      return;
    }
    if (newPass !== confirmPass) {
      showToast('Yeni şifreler eşleşmiyor.', 'error');
      return;
    }

    setBusyKey('password');
    const res = await updatePassword(newPass, hasPassword ? currentPass : undefined);
    if (res.success) {
      setHasPassword(true);
      setCurrentPass('');
      setNewPass('');
      setConfirmPass('');
      showToast(res.success, 'success');
      const sessRes = await listMySessions();
      if (sessRes.sessions) setSessions(sessRes.sessions);
    } else if (res.error) {
      showToast(res.error, 'error');
    }
    setBusyKey(null);
  };

  const handleRevokeSession = async (sessionId: string) => {
    setBusyKey(`sess-${sessionId}`);
    const res = await revokeMySession(sessionId);
    if (res.success) {
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      showToast(res.success, 'info');
    } else if (res.error) {
      showToast(res.error, 'error');
    }
    setBusyKey(null);
  };

  const handleRevokeOtherSessions = async () => {
    setBusyKey('revoke-others');
    const res = await revokeAllOtherSessions();
    if (res.success) {
      setSessions((prev) => prev.filter((s) => s.isCurrent));
      showToast(res.success, 'success');
    } else if (res.error) {
      showToast(res.error, 'error');
    }
    setBusyKey(null);
  };

  const startEditAlert = (a: ProfileAlertItem) => {
    setEditingAlertId(a.id);
    if (a.targetPrice) {
      setEditMode('target');
      setEditTargetStr(TL_FMT.format(a.targetPrice));
    } else {
      setEditMode('any');
      const suggested = Math.round((a.currentPrice || a.baselinePrice) * 0.95);
      setEditTargetStr(suggested > 0 ? TL_FMT.format(suggested) : '');
    }
  };

  const handleSaveAlertEdit = async (a: ProfileAlertItem) => {
    const nextTarget = editMode === 'any' ? null : parsePriceInput(editTargetStr);
    if (editMode === 'target' && (!nextTarget || nextTarget <= 0)) {
      showToast('Geçerli bir hedef fiyat girin.', 'error');
      return;
    }

    setBusyKey(`alert-save-${a.modelId}`);
    const res = await upsertPriceAlert(a.modelId, nextTarget);
    if (res.success) {
      setAlerts((prev) =>
        prev.map((row) =>
          row.id === a.id
            ? {
                ...row,
                targetPrice: nextTarget,
                baselinePrice: res.alert?.baselinePrice ?? row.baselinePrice,
                triggeredAt: null,
              }
            : row
        )
      );
      setEditingAlertId(null);
      showToast(res.message || 'Fiyat alarmı güncellendi.', 'success');
    } else if (res.error) {
      showToast(res.error, 'error');
    }
    setBusyKey(null);
  };

  const handleDeleteAlert = async (modelId: string) => {
    setBusyKey(`alert-del-${modelId}`);
    const res = await deletePriceAlert(modelId);
    if (res.success) {
      setAlerts((prev) => prev.filter((a) => a.modelId !== modelId));
      if (editingAlertId) setEditingAlertId(null);
      showToast('Fiyat alarmı kaldırıldı.', 'info');
    } else if (res.error) {
      showToast(res.error, 'error');
    }
    setBusyKey(null);
  };

  const handleMarkNotificationRead = async (id?: string) => {
    setBusyKey(id ? `notif-${id}` : 'notif-all');
    const res = await markNotificationsRead(id);
    if (res.success) {
      setNotifications((prev) =>
        prev.map((n) => (!id || n.id === id ? { ...n, isRead: true } : n))
      );
      if (!id) showToast('Tüm bildirimler okundu işaretlendi.', 'info');
    } else if (res.error) {
      showToast(res.error, 'error');
    }
    setBusyKey(null);
  };

  const handleRemoveFavorite = async (modelId: string) => {
    setBusyKey(`fav-${modelId}`);
    const res = await toggleFavorite(modelId);
    if (res.success && res.action === 'removed') {
      setFavorites((prev) => prev.filter((f) => f.modelId !== modelId));
      window.dispatchEvent(new Event(FAVORITES_CHANGED_EVENT));
      showToast('Araç garajınızdan çıkarıldı.', 'info');
    } else if (res.error) {
      showToast(res.error, 'error');
    }
    setBusyKey(null);
  };

  const handleLogout = async () => {
    setBusyKey('logout');
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    window.dispatchEvent(new Event('fv-auth-changed'));
    window.location.href = '/';
  };

  const handleConfirmDeleteAccount = async () => {
    if (hasPassword && !deleteCurrentPass) {
      showToast('Hesabınızı silmek için mevcut şifrenizi girmeniz gerekiyor.', 'error');
      return;
    }
    setBusyKey('delete-account');
    const res = await deleteAccount(hasPassword ? deleteCurrentPass : undefined);
    if (res?.error) {
      showToast(res.error, 'error');
      setBusyKey(null);
      return;
    }
    window.dispatchEvent(new Event('fv-auth-changed'));
    showToast('Hesabınız kalıcı olarak silindi.', 'info');
    window.location.href = '/';
  };

  const navItems: Array<{
    id: ProfileSectionId;
    label: string;
    icon: typeof LayoutGrid;
    badge?: number;
    badgeDot?: boolean;
  }> = [
    { id: 'overview', label: 'Genel Bakış', icon: LayoutGrid },
    {
      id: 'alerts',
      label: 'Alarmlar & Bildirimler',
      icon: Bell,
      badge: unreadCount > 0 ? unreadCount : alerts.length > 0 ? alerts.length : undefined,
      badgeDot: unreadCount > 0,
    },
    { id: 'account', label: 'Hesap Bilgileri', icon: UserIcon },
    { id: 'security', label: 'Güvenlik & Oturumlar', icon: Shield },
  ];

  const renderAvatar = (size: 'sm' | 'lg') => {
    const px = size === 'lg' ? 64 : 46;
    return (
      <div className={`pf-avatar pf-avatar--${size}`}>
        {showAvatarImg && user.avatarUrl ? (
          <Image
            src={user.avatarUrl}
            alt={displayName}
            width={px}
            height={px}
            unoptimized
            className="pf-avatar__img"
            onError={() => setBrokenAvatarUrl(user.avatarUrl)}
          />
        ) : (
          <span className="pf-avatar__initials" aria-hidden="true">
            {initials}
          </span>
        )}
      </div>
    );
  };

  return (
    <main className="pf-page">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleAvatarUpload}
        className="pf-sr-input"
        aria-hidden="true"
        tabIndex={-1}
      />

      <div className="pf-layout">
        {/* ── Sticky Left Account Rail ── */}
        <aside className="pf-rail" aria-label="Hesap menüsü">
          <div className="pf-identity">
            <button
              type="button"
              className="pf-identity__avatar-btn"
              onClick={() => fileInputRef.current?.click()}
              disabled={busyKey === 'avatar'}
              aria-label="Profil fotoğrafını değiştir"
              title="Fotoğrafı değiştir"
            >
              {renderAvatar('sm')}
              <span className="pf-identity__cam" aria-hidden="true">
                <Camera size={12} />
              </span>
            </button>
            <div className="pf-identity__text">
              <strong className="pf-identity__name">{displayName}</strong>
              <span className="pf-identity__email">{user.email}</span>
            </div>
          </div>

          <nav className="pf-nav" role="tablist" aria-label="Profil bölümleri">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`pf-nav__item${isActive ? ' is-active' : ''}`}
                  onClick={() => selectSection(item.id)}
                >
                  <Icon size={16} strokeWidth={1.9} />
                  <span className="pf-nav__label">{item.label}</span>
                  {item.badge !== undefined && (
                    <span className={`pf-nav__count${item.badgeDot ? ' is-unread' : ''}`}>
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="pf-rail__foot">
            <Link href="/favorilerim" className="pf-rail__link">
              <Heart size={15} strokeWidth={1.8} />
              <span>Garajımı Aç</span>
              <ArrowUpRight size={13} className="pf-rail__ext" />
            </Link>
            {user.role === 'admin' && (
              <Link href="/admin" className="pf-rail__link">
                <Shield size={15} strokeWidth={1.8} />
                <span>Yönetim Stüdyosu</span>
                <ArrowUpRight size={13} className="pf-rail__ext" />
              </Link>
            )}
            <button
              type="button"
              className="pf-rail__link pf-rail__logout"
              onClick={handleLogout}
              disabled={busyKey === 'logout'}
            >
              <LogOut size={15} strokeWidth={1.8} />
              <span>{busyKey === 'logout' ? 'Çıkış yapılıyor…' : 'Çıkış Yap'}</span>
            </button>
          </div>
        </aside>

        {/* ── Right Focused Workspace ── */}
        <section className="pf-main" role="tabpanel">
          {section === 'overview' && (
            <div className="pf-panel">
              <header className="pf-head">
                <h1 className="pf-h1">Genel Bakış</h1>
                <p className="pf-lead">
                  Üyelik: {formatDate(user.createdAt)} · {favorites.length} kayıtlı araç ·{' '}
                  {alerts.length} aktif alarm · {sessions.length} aktif oturum
                </p>
              </header>

              {/* Saved Garage Block */}
              <div className="pf-block">
                <div className="pf-block__head">
                  <div>
                    <h2 className="pf-h2">Kayıtlı Araçlar</h2>
                    <p className="pf-sub">
                      Hesabınızla tüm cihazlarda eşitlenen favori otomobil ve motosikletleriniz.
                    </p>
                  </div>
                  <div className="pf-block__actions">
                    {compareCarHref && (
                      <Link href={compareCarHref} className="pf-btn pf-btn--ghost pf-btn--sm">
                        <GitCompareArrows size={13} />
                        <span>Karşılaştır</span>
                      </Link>
                    )}
                    <Link href="/favorilerim" className="pf-link-inline">
                      Tüm Garaj <ArrowUpRight size={13} />
                    </Link>
                  </div>
                </div>

                {favorites.length === 0 ? (
                  <div className="pf-empty">
                    <p>Garajınızda henüz kayıtlı araç yok. Takip etmek istediğiniz modelleri favorileyin.</p>
                    <div className="pf-empty__actions">
                      <Link href="/markalar" className="pf-btn pf-btn--primary pf-btn--sm">
                        Otomobilleri Keşfet
                      </Link>
                      <Link href="/motosiklet" className="pf-btn pf-btn--ghost pf-btn--sm">
                        Motosikletleri Keşfet
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="pf-ledger">
                    {favorites.slice(0, 6).map((fav) => {
                      const isMoto = fav.vehicleCategory === 'Motosiklet';
                      const bodyLabel = fav.bodyType
                        ? (BODY_TYPE_LABELS[fav.bodyType as keyof typeof BODY_TYPE_LABELS] ?? fav.bodyType)
                        : null;
                      return (
                        <div key={fav.id} className="pf-veh-row">
                          <Link
                            href={fav.href}
                            className={`pf-veh-thumb${isMoto && !isTransparentStudioImage(fav.imageUrl) ? ' pf-veh-thumb--moto' : ''}`}
                          >
                            {fav.imageUrl ? (
                              <Image
                                src={fav.imageUrl}
                                alt={`${fav.brandName} ${fav.modelName}`}
                                width={88}
                                height={52}
                                unoptimized
                                className="pf-veh-thumb__img"
                              />
                            ) : isMoto ? (
                              <Bike size={20} strokeWidth={1.5} opacity={0.45} />
                            ) : (
                              <Car size={20} strokeWidth={1.5} opacity={0.45} />
                            )}
                          </Link>

                          <div className="pf-veh-info">
                            <Link href={fav.href} className="pf-veh-title">
                              {fav.brandName} {fav.modelName}
                            </Link>
                            <span className="pf-veh-meta">
                              {[bodyLabel, fav.trimCount > 0 ? `${fav.trimCount} paket` : null]
                                .filter(Boolean)
                                .join(' · ')}
                              {fav.hasCampaign && (
                                <span className="pf-tag-deal"> · Kampanyalı</span>
                              )}
                            </span>
                          </div>

                          <div className="pf-veh-right">
                            {fav.minPrice > 0 && (
                              <strong className="pf-price">₺{TL_FMT.format(fav.minPrice)}</strong>
                            )}
                            <button
                              type="button"
                              className="pf-icon-action"
                              onClick={() => handleRemoveFavorite(fav.modelId)}
                              disabled={busyKey === `fav-${fav.modelId}`}
                              aria-label={`${fav.brandName} ${fav.modelName} aracını garajdan çıkar`}
                              title="Garajdan çıkar"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    {favorites.length > 6 && (
                      <div className="pf-ledger__more">
                        <Link href="/favorilerim" className="pf-link-inline">
                          +{favorites.length - 6} araç daha — Garajın tamamını gör <ArrowUpRight size={13} />
                        </Link>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Active Price Alerts Snapshot */}
              <div className="pf-block">
                <div className="pf-block__head">
                  <div>
                    <h2 className="pf-h2">Aktif Fiyat Alarmları</h2>
                    <p className="pf-sub">Hedef fiyatına yaklaşan veya düşüş izlenen araçlarınız.</p>
                  </div>
                  <button
                    type="button"
                    className="pf-link-inline"
                    onClick={() => selectSection('alerts')}
                  >
                    Alarmları Yönet <ArrowUpRight size={13} />
                  </button>
                </div>

                {alerts.length === 0 ? (
                  <div className="pf-empty">
                    <p>
                      Henüz aktif fiyat alarmınız yok. Herhangi bir model sayfasından hedef fiyat
                      veya düşüş alarmı kurabilirsiniz.
                    </p>
                  </div>
                ) : (
                  <div className="pf-ledger">
                    {alerts.slice(0, 3).map((a) => {
                      const reached = Boolean(a.targetPrice && a.currentPrice > 0 && a.currentPrice <= a.targetPrice);
                      const diff =
                        a.targetPrice && a.currentPrice > a.targetPrice
                          ? a.currentPrice - a.targetPrice
                          : 0;
                      return (
                        <div key={a.id} className="pf-veh-row">
                          <Link
                            href={a.href}
                            className={`pf-veh-thumb${a.vehicleCategory === 'Motosiklet' && !isTransparentStudioImage(a.imageUrl) ? ' pf-veh-thumb--moto' : ''}`}
                          >
                            {a.imageUrl ? (
                              <Image
                                src={a.imageUrl}
                                alt={`${a.brandName} ${a.modelName}`}
                                width={88}
                                height={52}
                                unoptimized
                                className="pf-veh-thumb__img"
                              />
                            ) : (
                              <Car size={20} strokeWidth={1.5} opacity={0.45} />
                            )}
                          </Link>

                          <div className="pf-veh-info">
                            <Link href={a.href} className="pf-veh-title">
                              {a.brandName} {a.modelName}
                            </Link>
                            <span className="pf-veh-meta">
                              {a.targetPrice
                                ? `Hedef ≤ ₺${TL_FMT.format(a.targetPrice)}`
                                : 'Her fiyat düşüşünde bildir'}
                              {a.currentPrice > 0 ? ` · Güncel ₺${TL_FMT.format(a.currentPrice)}` : ''}
                            </span>
                          </div>

                          <div className="pf-veh-right">
                            {reached ? (
                              <span className="pf-status pf-status--ok">Hedef yakalandı</span>
                            ) : diff > 0 ? (
                              <span className="pf-status">Hedefe ₺{TL_FMT.format(diff)}</span>
                            ) : (
                              <span className="pf-status">İzleniyor</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Latest Notifications Snapshot (only when present) */}
              {notifications.length > 0 && (
                <div className="pf-block">
                  <div className="pf-block__head">
                    <div>
                      <h2 className="pf-h2">Son Bildirimler</h2>
                      <p className="pf-sub">
                        {unreadCount > 0
                          ? `${unreadCount} okunmamış fiyat hareketi bildiriminiz var.`
                          : 'Tüm bildirimleriniz güncel.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="pf-link-inline"
                      onClick={() => selectSection('alerts')}
                    >
                      Tümünü Gör <ArrowUpRight size={13} />
                    </button>
                  </div>

                  <div className="pf-ledger">
                    {notifications.slice(0, 3).map((n) => (
                      <div key={n.id} className="pf-notif-row">
                        <span
                          className={`pf-notif-dot${n.isRead ? ' is-read' : ''}`}
                          aria-hidden="true"
                        />
                        <div className="pf-notif-body">
                          <strong>{n.title}</strong>
                          <p>{n.message}</p>
                        </div>
                        <span className="pf-notif-date">{formatDate(n.createdAt)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {section === 'alerts' && (
            <div className="pf-panel">
              <header className="pf-head">
                <h1 className="pf-h1">Alarmlar &amp; Bildirimler</h1>
                <p className="pf-lead">
                  Hedef fiyatlarınızı doğrudan buradan güncelleyebilir ve fiyat düşüşü
                  bildirimlerinizi takip edebilirsiniz.
                </p>
              </header>

              {/* Inline Editable Price Alerts */}
              <div className="pf-block">
                <div className="pf-block__head">
                  <div>
                    <h2 className="pf-h2">Fiyat Alarmlarım ({alerts.length})</h2>
                    <p className="pf-sub">
                      Resmi liste veya kampanya fiyatı hedefinizin altına indiğinde bildirim alırsınız.
                    </p>
                  </div>
                  <Link href="/markalar" className="pf-link-inline">
                    Yeni Araç Ekle <ArrowUpRight size={13} />
                  </Link>
                </div>

                {alerts.length === 0 ? (
                  <div className="pf-empty">
                    <p>
                      Henüz kurulu fiyat alarmınız yok. İlgilendiğiniz aracın detay sayfasında{' '}
                      <strong>Fiyat Alarmı Kur</strong> seçeneğiyle anında takip başlatabilirsiniz.
                    </p>
                    <div className="pf-empty__actions">
                      <Link href="/markalar" className="pf-btn pf-btn--primary pf-btn--sm">
                        Markalara Göz At
                      </Link>
                      <Link href="/firsatlar" className="pf-btn pf-btn--ghost pf-btn--sm">
                        Kampanyalı Araçlar
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="pf-ledger">
                    {alerts.map((a) => {
                      const isEditing = editingAlertId === a.id;
                      const isMoto = a.vehicleCategory === 'Motosiklet';
                      const refPrice = a.currentPrice || a.baselinePrice;
                      const reached = Boolean(a.targetPrice && refPrice > 0 && refPrice <= a.targetPrice);
                      const diff =
                        a.targetPrice && refPrice > a.targetPrice ? refPrice - a.targetPrice : 0;

                      return (
                        <div key={a.id} className="pf-alert-wrap">
                          <div className="pf-veh-row">
                            <Link
                              href={a.href}
                              className={`pf-veh-thumb${isMoto && !isTransparentStudioImage(a.imageUrl) ? ' pf-veh-thumb--moto' : ''}`}
                            >
                              {a.imageUrl ? (
                                <Image
                                  src={a.imageUrl}
                                  alt={`${a.brandName} ${a.modelName}`}
                                  width={88}
                                  height={52}
                                  unoptimized
                                  className="pf-veh-thumb__img"
                                />
                              ) : isMoto ? (
                                <Bike size={20} strokeWidth={1.5} opacity={0.45} />
                              ) : (
                                <Car size={20} strokeWidth={1.5} opacity={0.45} />
                              )}
                            </Link>

                            <div className="pf-veh-info">
                              <Link href={a.href} className="pf-veh-title">
                                {a.brandName} {a.modelName}
                              </Link>
                              <span className="pf-veh-meta">
                                {a.targetPrice
                                  ? `Hedef ≤ ₺${TL_FMT.format(a.targetPrice)}`
                                  : 'Her fiyat düşüşünde bildir'}
                                {refPrice > 0 ? ` · Güncel ₺${TL_FMT.format(refPrice)}` : ''}
                              </span>
                            </div>

                            <div className="pf-veh-right">
                              {reached ? (
                                <span className="pf-status pf-status--ok">Hedef yakalandı</span>
                              ) : diff > 0 ? (
                                <span className="pf-status">Hedefe ₺{TL_FMT.format(diff)}</span>
                              ) : null}

                              <button
                                type="button"
                                className="pf-btn pf-btn--ghost pf-btn--xs"
                                onClick={() =>
                                  isEditing ? setEditingAlertId(null) : startEditAlert(a)
                                }
                              >
                                <Pencil size={12} />
                                <span>{isEditing ? 'Kapat' : 'Düzenle'}</span>
                              </button>

                              <button
                                type="button"
                                className="pf-icon-action pf-icon-action--danger"
                                onClick={() => handleDeleteAlert(a.modelId)}
                                disabled={busyKey === `alert-del-${a.modelId}`}
                                aria-label={`${a.brandName} ${a.modelName} alarmını sil`}
                                title="Alarmı kaldır"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>

                          {isEditing && (
                            <div className="pf-inline-editor">
                              <div className="pf-seg" role="group" aria-label="Alarm koşulu">
                                <button
                                  type="button"
                                  className={`pf-seg__btn${editMode === 'target' ? ' is-active' : ''}`}
                                  onClick={() => setEditMode('target')}
                                >
                                  Hedef Fiyat
                                </button>
                                <button
                                  type="button"
                                  className={`pf-seg__btn${editMode === 'any' ? ' is-active' : ''}`}
                                  onClick={() => setEditMode('any')}
                                >
                                  Her Düşüşte
                                </button>
                              </div>

                              {editMode === 'target' && (
                                <div className="pf-inline-editor__target">
                                  <div className="pf-price-field">
                                    <span className="pf-price-field__prefix">₺</span>
                                    <input
                                      type="text"
                                      inputMode="numeric"
                                      value={editTargetStr}
                                      onChange={(e) => setEditTargetStr(formatPriceInput(e.target.value))}
                                      placeholder="1.850.000"
                                      className="pf-input pf-input--price"
                                      aria-label="Hedef fiyat (TL)"
                                    />
                                  </div>
                                  {refPrice > 0 && (
                                    <div className="pf-presets">
                                      {[3, 5, 10].map((pct) => (
                                        <button
                                          key={pct}
                                          type="button"
                                          className="pf-preset"
                                          onClick={() =>
                                            setEditTargetStr(
                                              TL_FMT.format(Math.round((refPrice * (100 - pct)) / 100))
                                            )
                                          }
                                        >
                                          -%{pct}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}

                              <div className="pf-inline-editor__foot">
                                <button
                                  type="button"
                                  className="pf-btn pf-btn--primary pf-btn--xs"
                                  onClick={() => handleSaveAlertEdit(a)}
                                  disabled={busyKey === `alert-save-${a.modelId}`}
                                >
                                  {busyKey === `alert-save-${a.modelId}` ? 'Kaydediliyor…' : 'Kaydet'}
                                </button>
                                <button
                                  type="button"
                                  className="pf-btn pf-btn--ghost pf-btn--xs"
                                  onClick={() => setEditingAlertId(null)}
                                >
                                  Vazgeç
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Notifications Inbox */}
              <div className="pf-block">
                <div className="pf-block__head">
                  <div>
                    <h2 className="pf-h2">Bildirimler ({notifications.length})</h2>
                    <p className="pf-sub">
                      {unreadCount > 0
                        ? `${unreadCount} okunmamış bildirim`
                        : 'Fiyat düşüşü ve hesap bildirimleriniz burada listelenir.'}
                    </p>
                  </div>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      className="pf-btn pf-btn--ghost pf-btn--sm"
                      onClick={() => handleMarkNotificationRead()}
                      disabled={busyKey === 'notif-all'}
                    >
                      <CheckCheck size={14} />
                      <span>Tümünü Okundu İşaretle</span>
                    </button>
                  )}
                </div>

                {notifications.length === 0 ? (
                  <div className="pf-empty">
                    <p>Henüz gelen bildiriminiz yok. Takip ettiğiniz bir modelin fiyatı düştüğünde burada görünecek.</p>
                  </div>
                ) : (
                  <div className="pf-ledger">
                    {notifications.map((n) => (
                      <div key={n.id} className={`pf-notif-row${!n.isRead ? ' is-unread' : ''}`}>
                        <span
                          className={`pf-notif-dot${n.isRead ? ' is-read' : ''}`}
                          aria-hidden="true"
                        />
                        <div className="pf-notif-body">
                          <strong>{n.title}</strong>
                          <p>{n.message}</p>
                          <div className="pf-notif-meta">
                            <span>{formatDate(n.createdAt)}</span>
                            {n.href && (
                              <Link href={n.href} className="pf-link-inline pf-link-inline--xs">
                                Aracı İncele <ArrowUpRight size={12} />
                              </Link>
                            )}
                          </div>
                        </div>
                        {!n.isRead && (
                          <button
                            type="button"
                            className="pf-btn pf-btn--ghost pf-btn--xs"
                            onClick={() => handleMarkNotificationRead(n.id)}
                            disabled={busyKey === `notif-${n.id}`}
                          >
                            <Check size={12} />
                            <span>Okundu</span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {section === 'account' && (
            <div className="pf-panel">
              <header className="pf-head">
                <h1 className="pf-h1">Hesap Bilgileri</h1>
                <p className="pf-lead">
                  Üst menüde görünen profil bilgileriniz ve bildirimlerin iletildiği e-posta adresiniz.
                </p>
              </header>

              {/* Row 1: Avatar */}
              <div className="pf-setting-row">
                <div className="pf-setting-row__label">
                  <h2>Profil Fotoğrafı</h2>
                  <p>JPG, PNG veya WEBP formatında, en fazla 2 MB.</p>
                </div>
                <div className="pf-setting-row__control">
                  <div className="pf-avatar-ctrl">
                    {renderAvatar('lg')}
                    <div className="pf-avatar-ctrl__btns">
                      <button
                        type="button"
                        className="pf-btn pf-btn--ghost pf-btn--sm"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={busyKey === 'avatar'}
                      >
                        <Camera size={14} />
                        <span>{busyKey === 'avatar' ? 'Yükleniyor…' : 'Fotoğraf Yükle'}</span>
                      </button>
                      {user.avatarUrl && (
                        <button
                          type="button"
                          className="pf-btn pf-btn--subtle pf-btn--sm"
                          onClick={handleRemoveAvatar}
                          disabled={busyKey === 'avatar-remove'}
                        >
                          {busyKey === 'avatar-remove' ? 'Kaldırılıyor…' : 'Kaldır'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Row 2: Full Name */}
              <form onSubmit={handleSaveName} className="pf-setting-row">
                <div className="pf-setting-row__label">
                  <label htmlFor="pf-fullName">Ad Soyad</label>
                  <p>Hesabınızda ve üst gezinme çubuğunda görünen adınız.</p>
                </div>
                <div className="pf-setting-row__control">
                  <div className="pf-field-stack">
                    <input
                      id="pf-fullName"
                      name="fullName"
                      type="text"
                      value={fullNameInput}
                      onChange={(e) => setFullNameInput(e.target.value)}
                      placeholder="Adınız Soyadınız"
                      maxLength={100}
                      className="pf-input"
                    />
                    <div className="pf-field-foot">
                      <button
                        type="submit"
                        className="pf-btn pf-btn--primary pf-btn--sm"
                        disabled={!nameDirty || busyKey === 'name'}
                      >
                        {busyKey === 'name' ? 'Kaydediliyor…' : 'Değişiklikleri Kaydet'}
                      </button>
                    </div>
                  </div>
                </div>
              </form>

              {/* Row 3: Email */}
              <form onSubmit={handleSaveEmail} className="pf-setting-row">
                <div className="pf-setting-row__label">
                  <label htmlFor="pf-email">E-posta Adresi</label>
                  <p>
                    {initialHasGoogle
                      ? 'Google hesabı ile bağlı hesaplarda e-posta adresi Google üzerinden yönetilir.'
                      : 'Giriş işlemleri ve kurduğunuz fiyat alarmlarının bildirimleri için kullanılır.'}
                  </p>
                </div>
                <div className="pf-setting-row__control">
                  <div className="pf-field-stack">
                    <input
                      id="pf-email"
                      name="email"
                      type="email"
                      required
                      disabled={initialHasGoogle}
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      className="pf-input"
                    />
                    {!initialHasGoogle && hasPassword && emailDirty && (
                      <input
                        id="pf-email-current-pass"
                        name="emailCurrentPassword"
                        type="password"
                        autoComplete="current-password"
                        placeholder="Onay için mevcut şifreniz"
                        required
                        value={emailCurrentPass}
                        onChange={(e) => setEmailCurrentPass(e.target.value)}
                        className="pf-input"
                      />
                    )}
                    {!initialHasGoogle && (
                      <div className="pf-field-foot">
                        <button
                          type="submit"
                          className="pf-btn pf-btn--primary pf-btn--sm"
                          disabled={!emailDirty || (hasPassword && !emailCurrentPass) || busyKey === 'email'}
                        >
                          {busyKey === 'email' ? 'Güncelleniyor…' : 'E-postayı Güncelle'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </form>

              {/* Row 4: Account Metadata */}
              <div className="pf-setting-row">
                <div className="pf-setting-row__label">
                  <h2>Üyelik Özeti</h2>
                  <p>FiyatVer hesap kayıt bilgileriniz.</p>
                </div>
                <div className="pf-setting-row__control">
                  <dl className="pf-kv-list">
                    <div className="pf-kv">
                      <dt>Kayıt Tarihi</dt>
                      <dd>{formatDate(user.createdAt)}</dd>
                    </div>
                    <div className="pf-kv">
                      <dt>Hesap Türü</dt>
                      <dd>{user.role === 'admin' ? 'Yönetici' : 'Ücretsiz Üye'}</dd>
                    </div>
                    <div className="pf-kv">
                      <dt>Kayıtlı Garaj</dt>
                      <dd>{favorites.length} araç</dd>
                    </div>
                  </dl>
                </div>
              </div>
            </div>
          )}

          {section === 'security' && (
            <div className="pf-panel">
              <header className="pf-head">
                <h1 className="pf-h1">Güvenlik &amp; Oturumlar</h1>
                <p className="pf-lead">
                  Giriş yöntemlerinizi, hesap şifrenizi ve oturum açılmış cihazlarınızı yönetin.
                </p>
              </header>

              {/* Sign-in methods */}
              <div className="pf-setting-row">
                <div className="pf-setting-row__label">
                  <h2>Giriş Yöntemleri</h2>
                  <p>Hesabınıza erişmek için aktif olan doğrulama seçenekleri.</p>
                </div>
                <div className="pf-setting-row__control">
                  <div className="pf-method-list">
                    <div className="pf-method-row">
                      <div>
                        <strong>E-posta ve Şifre</strong>
                        <span>{user.email}</span>
                      </div>
                      <span className={`pf-status${hasPassword ? ' pf-status--ok' : ''}`}>
                        {hasPassword ? 'Aktif' : 'Şifre belirlenmedi'}
                      </span>
                    </div>
                    <div className="pf-method-row">
                      <div>
                        <strong>Google Hesabı</strong>
                        <span>Tek tıkla OAuth girişi</span>
                      </div>
                      <span className={`pf-status${initialHasGoogle ? ' pf-status--ok' : ''}`}>
                        {initialHasGoogle ? 'Bağlı' : 'Bağlı değil'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Password change / initial password setup */}
              <form onSubmit={handleSavePassword} className="pf-setting-row">
                <div className="pf-setting-row__label">
                  <h2>{hasPassword ? 'Şifre Değiştir' : 'Şifre Belirle'}</h2>
                  <p>
                    {hasPassword
                      ? 'Şifre güncellendiğinde bu cihaz dışındaki tüm aktif oturumlar otomatik kapatılır.'
                      : 'Google hesabınızla giriş yapıyorsunuz. Dilerseniz e-posta ile giriş için şifre belirleyebilirsiniz.'}
                  </p>
                </div>
                <div className="pf-setting-row__control">
                  <div className="pf-field-stack">
                    {hasPassword && (
                      <div className="pf-field">
                        <label htmlFor="pf-current-pass" className="pf-field__lbl">
                          Mevcut Şifre
                        </label>
                        <div className="pf-pass-wrap">
                          <input
                            id="pf-current-pass"
                            type={showCurrentPass ? 'text' : 'password'}
                            required
                            autoComplete="current-password"
                            value={currentPass}
                            onChange={(e) => setCurrentPass(e.target.value)}
                            placeholder="Mevcut şifreniz"
                            className="pf-input pf-input--pass"
                          />
                          <button
                            type="button"
                            className="pf-pass-eye"
                            onClick={() => setShowCurrentPass((v) => !v)}
                            aria-label={showCurrentPass ? 'Şifreyi gizle' : 'Şifreyi göster'}
                          >
                            {showCurrentPass ? <EyeOff size={15} /> : <Eye size={15} />}
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="pf-field">
                      <label htmlFor="pf-new-pass" className="pf-field__lbl">
                        Yeni Şifre
                      </label>
                      <div className="pf-pass-wrap">
                        <input
                          id="pf-new-pass"
                          type={showNewPass ? 'text' : 'password'}
                          required
                          minLength={8}
                          autoComplete="new-password"
                          value={newPass}
                          onChange={(e) => setNewPass(e.target.value)}
                          placeholder="En az 8 karakter"
                          className="pf-input pf-input--pass"
                        />
                        <button
                          type="button"
                          className="pf-pass-eye"
                          onClick={() => setShowNewPass((v) => !v)}
                          aria-label={showNewPass ? 'Şifreyi gizle' : 'Şifreyi göster'}
                        >
                          {showNewPass ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                    </div>

                    <div className="pf-field">
                      <label htmlFor="pf-confirm-pass" className="pf-field__lbl">
                        Yeni Şifre (Tekrar)
                      </label>
                      <input
                        id="pf-confirm-pass"
                        type={showNewPass ? 'text' : 'password'}
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={confirmPass}
                        onChange={(e) => setConfirmPass(e.target.value)}
                        placeholder="Yeni şifreyi tekrar girin"
                        className="pf-input"
                      />
                    </div>

                    {confirmPass.length > 0 && newPass !== confirmPass && (
                      <p className="pf-field-err">Girilen yeni şifreler eşleşmiyor.</p>
                    )}

                    <div className="pf-field-foot">
                      <button
                        type="submit"
                        className="pf-btn pf-btn--primary pf-btn--sm"
                        disabled={
                          busyKey === 'password' ||
                          newPass.length < 8 ||
                          newPass !== confirmPass ||
                          (hasPassword && currentPass.length === 0)
                        }
                      >
                        {busyKey === 'password'
                          ? 'Kaydediliyor…'
                          : hasPassword
                            ? 'Şifreyi Güncelle'
                            : 'Şifreyi Oluştur'}
                      </button>
                    </div>
                  </div>
                </div>
              </form>

              {/* Active Devices / Sessions */}
              <div className="pf-block">
                <div className="pf-block__head">
                  <div>
                    <h2 className="pf-h2">Aktif Oturumlar ({sessions.length})</h2>
                    <p className="pf-sub">Hesabınızın şu an açık olduğu tarayıcı ve cihazlar.</p>
                  </div>
                  {otherSessionCount > 0 && (
                    <button
                      type="button"
                      className="pf-btn pf-btn--ghost pf-btn--sm"
                      onClick={handleRevokeOtherSessions}
                      disabled={busyKey === 'revoke-others'}
                    >
                      {busyKey === 'revoke-others'
                        ? 'Kapatılıyor…'
                        : `Diğerlerini Kapat (${otherSessionCount})`}
                    </button>
                  )}
                </div>

                {sessions.length === 0 ? (
                  <div className="pf-empty">
                    <p>Aktif oturum kaydı bulunamadı.</p>
                  </div>
                ) : (
                  <div className="pf-ledger">
                    {sessions.map((s) => {
                      const Mobile = isMobileDevice(s.deviceLabel);
                      return (
                        <div key={s.id} className="pf-sess-row">
                          <span className="pf-sess-icon" aria-hidden="true">
                            {Mobile ? <Smartphone size={16} strokeWidth={1.8} /> : <Laptop size={16} strokeWidth={1.8} />}
                          </span>
                          <div className="pf-sess-info">
                            <div className="pf-sess-title">
                              <strong>{s.deviceLabel}</strong>
                              {s.isCurrent && <span className="pf-status pf-status--ok">Bu cihaz</span>}
                            </div>
                            <span className="pf-veh-meta">
                              Açılış: {formatDate(s.createdAt)} · Geçerlilik: {formatDate(s.expiresAt)}
                            </span>
                          </div>
                          {!s.isCurrent && (
                            <button
                              type="button"
                              className="pf-btn pf-btn--ghost pf-btn--xs"
                              onClick={() => handleRevokeSession(s.id)}
                              disabled={busyKey === `sess-${s.id}`}
                            >
                              {busyKey === `sess-${s.id}` ? 'Kapatılıyor…' : 'Kapat'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Danger Zone — calm inline confirmation */}
              <div className="pf-setting-row pf-setting-row--danger">
                <div className="pf-setting-row__label">
                  <h2 className="pf-danger-title">Hesabı Kalıcı Sil</h2>
                  <p>
                    Profiliniz, kayıtlı garajınız, aktif fiyat alarmlarınız ve tüm oturumlarınız
                    geri alınamaz şekilde silinir.
                  </p>
                </div>
                <div className="pf-setting-row__control">
                  {!deleteOpen ? (
                    <button
                      type="button"
                      className="pf-btn pf-btn--danger pf-btn--sm"
                      onClick={() => setDeleteOpen(true)}
                    >
                      <Trash2 size={14} />
                      <span>Hesabımı Sil</span>
                    </button>
                  ) : (
                    <div className="pf-danger-confirm">
                      <p>
                        Bu işlem geri alınamaz. <strong>{user.email}</strong> hesabını ve tüm
                        verilerini kalıcı olarak silmek istediğinize emin misiniz?
                      </p>
                      {hasPassword && (
                        <input
                          type="password"
                          autoComplete="current-password"
                          placeholder="Onay için mevcut şifreniz"
                          value={deleteCurrentPass}
                          onChange={(e) => setDeleteCurrentPass(e.target.value)}
                          className="pf-input"
                          style={{ marginBottom: 10 }}
                        />
                      )}
                      <div className="pf-danger-confirm__btns">
                        <button
                          type="button"
                          className="pf-btn pf-btn--danger-solid pf-btn--sm"
                          onClick={handleConfirmDeleteAccount}
                          disabled={busyKey === 'delete-account' || (hasPassword && !deleteCurrentPass)}
                        >
                          {busyKey === 'delete-account' ? 'Siliniyor…' : 'Evet, Kalıcı Olarak Sil'}
                        </button>
                        <button
                          type="button"
                          className="pf-btn pf-btn--ghost pf-btn--sm"
                          onClick={() => {
                            setDeleteOpen(false);
                            setDeleteCurrentPass('');
                          }}
                          disabled={busyKey === 'delete-account'}
                        >
                          Vazgeç
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      <style jsx global>{`
        /* ── Architectural Linear / Apple Account Workspace ── */
        .pf-page {
          --pf-surface: var(--bg-card);
          --pf-subtle: var(--bg-glass);
          --pf-hover: var(--bg-glass-strong);
          --pf-rule: var(--border-subtle);
          --pf-rule-strong: var(--border-highlight);
          --pf-ink: var(--fg-primary);
          --pf-ink-2: var(--fg-secondary);
          --pf-muted: var(--fg-muted);
          --pf-ok: #10b981;
          --pf-ok-soft: rgba(16, 185, 129, 0.13);
          --pf-amber: #f59e0b;
          --pf-danger: #f87171;
          --pf-danger-solid: #dc2626;
          --pf-danger-soft: rgba(239, 68, 68, 0.1);
          --pf-primary-bg: #f4f4f6;
          --pf-primary-fg: #0b0c0e;

          min-height: 100vh;
          padding: 7.25rem 1.5rem 6rem;
          color: var(--pf-ink);
          font-variant-numeric: tabular-nums;
          overflow-x: clip;
        }

        [data-theme='light'] .pf-page {
          --pf-ok: #047857;
          --pf-ok-soft: #e6f4ee;
          --pf-amber: #9a5b04;
          --pf-danger: #b91c1c;
          --pf-danger-solid: #b91c1c;
          --pf-danger-soft: #fef2f2;
          --pf-primary-bg: #141412;
          --pf-primary-fg: #ffffff;
        }

        .pf-sr-input {
          position: absolute;
          width: 1px;
          height: 1px;
          overflow: hidden;
          clip: rect(0, 0, 0, 0);
          white-space: nowrap;
        }

        .pf-layout {
          max-width: 1120px;
          margin: 0 auto;
          display: grid;
          grid-template-columns: 252px minmax(0, 1fr);
          gap: 3.25rem;
          align-items: start;
        }

        /* ── Left Sticky Rail ── */
        .pf-rail {
          position: sticky;
          top: 6.5rem;
          display: flex;
          flex-direction: column;
          gap: 1.35rem;
        }

        .pf-identity {
          display: flex;
          align-items: center;
          gap: 0.85rem;
          padding-bottom: 1.25rem;
          border-bottom: 1px solid var(--pf-rule);
        }

        .pf-identity__avatar-btn {
          position: relative;
          padding: 0;
          border: none;
          background: transparent;
          border-radius: 50%;
          cursor: pointer;
          flex-shrink: 0;
        }
        .pf-identity__avatar-btn:focus-visible {
          outline: 2px solid var(--pf-ok);
          outline-offset: 2px;
        }
        .pf-identity__cam {
          position: absolute;
          inset: 0;
          border-radius: 50%;
          background: rgba(10, 11, 14, 0.56);
          color: #ffffff;
          display: grid;
          place-items: center;
          opacity: 0;
          transition: opacity 160ms ease-out;
        }
        .pf-identity__avatar-btn:hover .pf-identity__cam,
        .pf-identity__avatar-btn:focus-visible .pf-identity__cam {
          opacity: 1;
        }

        .pf-avatar {
          border-radius: 50%;
          overflow: hidden;
          display: grid;
          place-items: center;
          background: var(--pf-hover);
          border: 1px solid var(--pf-rule-strong);
          color: var(--pf-ink);
          flex-shrink: 0;
        }
        .pf-avatar--sm {
          width: 46px;
          height: 46px;
        }
        .pf-avatar--lg {
          width: 64px;
          height: 64px;
        }
        .pf-avatar__img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
        .pf-avatar__initials {
          font-weight: 750;
          letter-spacing: -0.02em;
          user-select: none;
        }
        .pf-avatar--sm .pf-avatar__initials {
          font-size: 0.9rem;
        }
        .pf-avatar--lg .pf-avatar__initials {
          font-size: 1.25rem;
        }

        .pf-identity__text {
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .pf-identity__name {
          font-size: 0.94rem;
          font-weight: 700;
          letter-spacing: -0.015em;
          color: var(--pf-ink);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .pf-identity__email {
          font-size: 0.77rem;
          color: var(--pf-muted);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .pf-nav {
          display: flex;
          flex-direction: column;
          gap: 3px;
        }
        .pf-nav__item {
          display: flex;
          align-items: center;
          gap: 0.65rem;
          width: 100%;
          height: 38px;
          padding: 0 0.75rem;
          border-radius: 9px;
          border: none;
          background: transparent;
          color: var(--pf-ink-2);
          font-size: 0.85rem;
          font-weight: 600;
          text-align: left;
          cursor: pointer;
          transition: background-color 140ms ease-out, color 140ms ease-out;
        }
        .pf-nav__item:not(.is-active):hover {
          background: var(--pf-subtle);
          color: var(--pf-ink);
        }
        .pf-nav__item.is-active,
        .pf-nav__item.is-active:hover {
          background: var(--pf-hover);
          color: var(--pf-ink);
          font-weight: 700;
        }
        [data-theme='light'] .pf-nav__item.is-active,
        [data-theme='light'] .pf-nav__item.is-active:hover {
          background: #e9e7e0;
          color: #141412;
        }
        .pf-nav__item:focus-visible {
          outline: 2px solid var(--pf-ok);
          outline-offset: 2px;
        }
        .pf-nav__label {
          flex: 1;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .pf-nav__count {
          font-size: 0.72rem;
          font-weight: 700;
          padding: 1px 7px;
          border-radius: 99px;
          background: var(--pf-subtle);
          color: var(--pf-muted);
        }
        .pf-nav__count.is-unread {
          background: var(--pf-ok-soft);
          color: var(--pf-ok);
        }

        .pf-rail__foot {
          padding-top: 1rem;
          border-top: 1px solid var(--pf-rule);
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .pf-rail__link {
          display: flex;
          align-items: center;
          gap: 0.65rem;
          width: 100%;
          height: 36px;
          padding: 0 0.75rem;
          border-radius: 9px;
          border: none;
          background: transparent;
          color: var(--pf-muted);
          font-size: 0.82rem;
          font-weight: 600;
          text-decoration: none;
          cursor: pointer;
          transition: background-color 140ms ease-out, color 140ms ease-out;
        }
        .pf-rail__link:hover {
          background: var(--pf-subtle);
          color: var(--pf-ink);
        }
        .pf-rail__ext {
          margin-left: auto;
          opacity: 0.65;
        }
        .pf-rail__logout:hover {
          color: var(--pf-danger);
        }

        /* ── Right Main Workspace ── */
        .pf-main {
          min-width: 0;
          max-width: 780px;
        }

        .pf-panel {
          display: flex;
          flex-direction: column;
        }

        .pf-head {
          padding-bottom: 1.5rem;
          border-bottom: 1px solid var(--pf-rule);
        }
        .pf-h1 {
          margin: 0;
          font-size: 1.55rem;
          font-weight: 800;
          letter-spacing: -0.025em;
          line-height: 1.2;
          color: var(--pf-ink);
        }
        .pf-lead {
          margin: 0.4rem 0 0;
          font-size: 0.86rem;
          color: var(--pf-muted);
          line-height: 1.5;
        }

        /* ── Section Blocks (Hairline separated, no nested cards) ── */
        .pf-block {
          padding: 2rem 0;
          border-bottom: 1px solid var(--pf-rule);
        }
        .pf-block:last-child {
          border-bottom: none;
          padding-bottom: 0;
        }
        .pf-block__head {
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 1rem;
          flex-wrap: wrap;
          margin-bottom: 1.15rem;
        }
        .pf-block__actions {
          display: inline-flex;
          align-items: center;
          gap: 0.85rem;
        }
        .pf-h2 {
          margin: 0;
          font-size: 0.98rem;
          font-weight: 750;
          letter-spacing: -0.015em;
          color: var(--pf-ink);
        }
        .pf-sub {
          margin: 0.22rem 0 0;
          font-size: 0.81rem;
          color: var(--pf-muted);
          line-height: 1.45;
        }

        /* ── Vehicle & Alert Ledger Rows ── */
        .pf-ledger {
          display: flex;
          flex-direction: column;
          border-top: 1px solid var(--pf-rule);
        }
        .pf-ledger > :last-child {
          border-bottom: none;
        }
        .pf-veh-row {
          display: flex;
          align-items: center;
          gap: 0.95rem;
          padding: 0.85rem 0;
          border-bottom: 1px solid var(--pf-rule);
        }
        .pf-alert-wrap {
          border-bottom: 1px solid var(--pf-rule);
        }
        .pf-alert-wrap .pf-veh-row {
          border-bottom: none;
        }

        .pf-veh-thumb {
          width: 84px;
          height: 50px;
          border-radius: 9px;
          background: var(--pf-subtle);
          border: 1px solid var(--pf-rule);
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          flex-shrink: 0;
          padding: 4px;
          color: var(--pf-muted);
          text-decoration: none;
        }
        .pf-veh-thumb--moto {
          background: #f5f6f8;
          border-color: rgba(20, 20, 18, 0.08);
        }
        .pf-veh-thumb__img {
          width: 100%;
          height: 100%;
          object-fit: contain;
        }

        .pf-veh-info {
          flex: 1;
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .pf-veh-title {
          font-size: 0.9rem;
          font-weight: 700;
          color: var(--pf-ink);
          text-decoration: none;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .pf-veh-title:hover {
          text-decoration: underline;
          text-underline-offset: 3px;
        }
        .pf-veh-meta {
          font-size: 0.77rem;
          color: var(--pf-muted);
        }
        .pf-tag-deal {
          color: var(--pf-amber);
          font-weight: 600;
        }

        .pf-veh-right {
          display: flex;
          align-items: center;
          gap: 0.65rem;
          flex-shrink: 0;
        }
        .pf-price {
          font-size: 0.92rem;
          font-weight: 750;
          color: var(--pf-ink);
        }

        .pf-status {
          display: inline-flex;
          align-items: center;
          padding: 3px 9px;
          border-radius: 99px;
          font-size: 0.72rem;
          font-weight: 650;
          background: var(--pf-subtle);
          color: var(--pf-ink-2);
          white-space: nowrap;
        }
        .pf-status--ok {
          background: var(--pf-ok-soft);
          color: var(--pf-ok);
        }

        .pf-ledger__more {
          padding-top: 0.85rem;
        }

        /* ── Inline Alert Editor ── */
        .pf-inline-editor {
          margin: 0 0 0.95rem 99px;
          padding: 0.95rem 1rem;
          border-radius: 12px;
          background: var(--pf-subtle);
          border: 1px solid var(--pf-rule);
          display: flex;
          flex-direction: column;
          gap: 0.8rem;
        }
        [data-theme='light'] .pf-inline-editor {
          background: #ffffff;
        }
        .pf-seg {
          display: inline-flex;
          align-self: flex-start;
          padding: 3px;
          gap: 3px;
          border-radius: 9px;
          background: var(--pf-surface);
          border: 1px solid var(--pf-rule);
        }
        .pf-seg__btn {
          height: 28px;
          padding: 0 11px;
          border-radius: 6px;
          border: none;
          background: transparent;
          color: var(--pf-ink-2);
          font-size: 0.76rem;
          font-weight: 650;
          cursor: pointer;
          transition: background-color 140ms, color 140ms;
        }
        .pf-seg__btn:not(.is-active):hover {
          color: var(--pf-ink);
        }
        .pf-seg__btn.is-active,
        .pf-seg__btn.is-active:hover {
          background: var(--pf-primary-bg);
          color: var(--pf-primary-fg);
        }

        .pf-inline-editor__target {
          display: flex;
          align-items: center;
          gap: 0.6rem;
          flex-wrap: wrap;
        }
        .pf-price-field {
          position: relative;
          width: 190px;
        }
        .pf-price-field__prefix {
          position: absolute;
          left: 11px;
          top: 50%;
          transform: translateY(-50%);
          font-size: 0.84rem;
          font-weight: 700;
          color: var(--pf-muted);
          pointer-events: none;
        }
        .pf-input--price {
          padding-left: 26px !important;
          height: 36px !important;
        }
        .pf-presets {
          display: inline-flex;
          gap: 5px;
        }
        .pf-preset {
          height: 30px;
          padding: 0 10px;
          border-radius: 8px;
          border: 1px solid var(--pf-rule-strong);
          background: var(--pf-surface);
          color: var(--pf-ink-2);
          font-size: 0.74rem;
          font-weight: 700;
          cursor: pointer;
          transition: border-color 140ms, color 140ms;
        }
        .pf-preset:hover {
          border-color: var(--pf-ink);
          color: var(--pf-ink);
        }
        .pf-inline-editor__foot {
          display: flex;
          align-items: center;
          gap: 0.5rem;
        }

        /* ── Notifications Rows ── */
        .pf-notif-row {
          display: flex;
          align-items: flex-start;
          gap: 0.8rem;
          padding: 0.9rem 0;
          border-bottom: 1px solid var(--pf-rule);
        }
        .pf-notif-dot {
          width: 7px;
          height: 7px;
          margin-top: 7px;
          border-radius: 50%;
          background: var(--pf-ok);
          flex-shrink: 0;
        }
        .pf-notif-dot.is-read {
          background: var(--pf-rule-strong);
        }
        .pf-notif-body {
          flex: 1;
          min-width: 0;
        }
        .pf-notif-body strong {
          display: block;
          font-size: 0.88rem;
          font-weight: 700;
          color: var(--pf-ink);
        }
        .pf-notif-body p {
          margin: 2px 0 0;
          font-size: 0.81rem;
          color: var(--pf-ink-2);
          line-height: 1.48;
        }
        .pf-notif-meta {
          margin-top: 6px;
          display: flex;
          align-items: center;
          gap: 0.75rem;
          font-size: 0.74rem;
          color: var(--pf-muted);
        }
        .pf-notif-date {
          font-size: 0.75rem;
          color: var(--pf-muted);
          white-space: nowrap;
          flex-shrink: 0;
        }

        /* ── Two-Column Architectural Settings Rows (Account & Security) ── */
        .pf-setting-row {
          display: grid;
          grid-template-columns: 230px minmax(0, 1fr);
          gap: 2rem;
          padding: 1.75rem 0;
          border-bottom: 1px solid var(--pf-rule);
          align-items: start;
        }
        .pf-setting-row:last-child {
          border-bottom: none;
          padding-bottom: 0;
        }
        .pf-setting-row__label h2,
        .pf-setting-row__label label {
          display: block;
          margin: 0;
          font-size: 0.9rem;
          font-weight: 700;
          color: var(--pf-ink);
        }
        .pf-setting-row__label p {
          margin: 0.3rem 0 0;
          font-size: 0.79rem;
          color: var(--pf-muted);
          line-height: 1.5;
        }
        .pf-setting-row__control {
          min-width: 0;
        }

        .pf-avatar-ctrl {
          display: flex;
          align-items: center;
          gap: 1.1rem;
          flex-wrap: wrap;
        }
        .pf-avatar-ctrl__btns {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          flex-wrap: wrap;
        }

        .pf-field-stack {
          display: flex;
          flex-direction: column;
          gap: 0.85rem;
          max-width: 420px;
        }
        .pf-field {
          display: flex;
          flex-direction: column;
          gap: 0.35rem;
        }
        .pf-field__lbl {
          font-size: 0.77rem;
          font-weight: 600;
          color: var(--pf-ink-2);
        }
        .pf-input {
          width: 100%;
          height: 40px;
          padding: 0 12px;
          border-radius: 9px;
          border: 1px solid var(--pf-rule-strong);
          background: var(--pf-surface);
          color: var(--pf-ink);
          font-size: 0.86rem;
          outline: none;
          transition: border-color 140ms ease-out;
        }
        .pf-input:focus {
          border-color: var(--pf-ok);
        }
        [data-theme='light'] .pf-input {
          background: #ffffff;
        }
        .pf-pass-wrap {
          position: relative;
        }
        .pf-input--pass {
          padding-right: 40px;
        }
        .pf-pass-eye {
          position: absolute;
          right: 4px;
          top: 50%;
          transform: translateY(-50%);
          width: 32px;
          height: 32px;
          border-radius: 7px;
          border: none;
          background: transparent;
          color: var(--pf-muted);
          display: grid;
          place-items: center;
          cursor: pointer;
        }
        .pf-pass-eye:hover {
          color: var(--pf-ink);
        }
        .pf-field-err {
          margin: -0.25rem 0 0;
          font-size: 0.77rem;
          font-weight: 600;
          color: var(--pf-danger);
        }
        .pf-field-foot {
          display: flex;
          align-items: center;
          gap: 0.5rem;
        }

        /* Read-only KV list */
        .pf-kv-list {
          margin: 0;
          display: flex;
          flex-direction: column;
          max-width: 420px;
        }
        .pf-kv {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 0.65rem 0;
          border-bottom: 1px solid var(--pf-rule);
          font-size: 0.84rem;
        }
        .pf-kv:first-child {
          padding-top: 0;
        }
        .pf-kv:last-child {
          border-bottom: none;
          padding-bottom: 0;
        }
        .pf-kv dt {
          color: var(--pf-muted);
        }
        .pf-kv dd {
          margin: 0;
          font-weight: 650;
          color: var(--pf-ink);
        }

        /* Sign-in methods */
        .pf-method-list {
          display: flex;
          flex-direction: column;
          max-width: 460px;
        }
        .pf-method-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 1rem;
          padding: 0.7rem 0;
          border-bottom: 1px solid var(--pf-rule);
        }
        .pf-method-row:first-child {
          padding-top: 0;
        }
        .pf-method-row:last-child {
          border-bottom: none;
          padding-bottom: 0;
        }
        .pf-method-row strong {
          display: block;
          font-size: 0.86rem;
          font-weight: 700;
          color: var(--pf-ink);
        }
        .pf-method-row span:not(.pf-status) {
          font-size: 0.76rem;
          color: var(--pf-muted);
        }

        /* Active Sessions */
        .pf-sess-row {
          display: flex;
          align-items: center;
          gap: 0.85rem;
          padding: 0.85rem 0;
          border-bottom: 1px solid var(--pf-rule);
        }
        .pf-sess-icon {
          width: 34px;
          height: 34px;
          border-radius: 9px;
          background: var(--pf-subtle);
          border: 1px solid var(--pf-rule);
          color: var(--pf-ink-2);
          display: grid;
          place-items: center;
          flex-shrink: 0;
        }
        .pf-sess-info {
          flex: 1;
          min-width: 0;
        }
        .pf-sess-title {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          flex-wrap: wrap;
        }
        .pf-sess-title strong {
          font-size: 0.87rem;
          font-weight: 700;
          color: var(--pf-ink);
        }

        /* Danger Zone */
        .pf-danger-title {
          color: var(--pf-danger) !important;
        }
        .pf-danger-confirm {
          padding: 1rem 1.1rem;
          border-radius: 12px;
          background: var(--pf-danger-soft);
          border: 1px solid rgba(239, 68, 68, 0.28);
          max-width: 460px;
        }
        .pf-danger-confirm p {
          margin: 0 0 0.85rem;
          font-size: 0.82rem;
          color: var(--pf-ink);
          line-height: 1.5;
        }
        .pf-danger-confirm__btns {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          flex-wrap: wrap;
        }

        /* ── Empty States ── */
        .pf-empty {
          padding: 1.5rem 0 0.25rem;
          border-top: 1px solid var(--pf-rule);
        }
        .pf-empty p {
          margin: 0;
          font-size: 0.84rem;
          color: var(--pf-muted);
          line-height: 1.55;
          max-width: 58ch;
        }
        .pf-empty__actions {
          margin-top: 0.9rem;
          display: flex;
          align-items: center;
          gap: 0.55rem;
          flex-wrap: wrap;
        }

        /* ── Shared Consistent Button & Link Vocabulary ── */
        .pf-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          height: 38px;
          padding: 0 15px;
          border-radius: 9px;
          font-size: 0.82rem;
          font-weight: 650;
          text-decoration: none;
          cursor: pointer;
          white-space: nowrap;
          transition: opacity 140ms ease-out, background-color 140ms ease-out, border-color 140ms ease-out;
        }
        .pf-btn:disabled {
          opacity: 0.42;
          cursor: not-allowed;
        }
        .pf-btn:focus-visible {
          outline: 2px solid var(--pf-ok);
          outline-offset: 2px;
        }
        .pf-btn--sm {
          height: 34px;
          padding: 0 13px;
          font-size: 0.79rem;
        }
        .pf-btn--xs {
          height: 30px;
          padding: 0 10px;
          font-size: 0.75rem;
          border-radius: 8px;
        }
        .pf-btn--primary {
          background: var(--pf-primary-bg);
          color: var(--pf-primary-fg);
          border: 1px solid transparent;
        }
        .pf-btn--primary:hover:not(:disabled) {
          opacity: 0.88;
        }
        .pf-btn--ghost {
          background: transparent;
          color: var(--pf-ink);
          border: 1px solid var(--pf-rule-strong);
        }
        .pf-btn--ghost:hover:not(:disabled) {
          background: var(--pf-hover);
        }
        .pf-btn--subtle {
          background: transparent;
          color: var(--pf-muted);
          border: 1px solid transparent;
        }
        .pf-btn--subtle:hover:not(:disabled) {
          color: var(--pf-ink);
          background: var(--pf-subtle);
        }
        .pf-btn--danger {
          background: transparent;
          color: var(--pf-danger);
          border: 1px solid rgba(239, 68, 68, 0.35);
        }
        .pf-btn--danger:hover:not(:disabled) {
          background: var(--pf-danger-soft);
          border-color: var(--pf-danger);
        }
        .pf-btn--danger-solid {
          background: var(--pf-danger-solid);
          color: #ffffff;
          border: 1px solid transparent;
        }
        .pf-btn--danger-solid:hover:not(:disabled) {
          opacity: 0.9;
        }

        .pf-icon-action {
          width: 30px;
          height: 30px;
          border-radius: 8px;
          border: none;
          background: transparent;
          color: var(--pf-muted);
          display: grid;
          place-items: center;
          cursor: pointer;
          transition: background-color 140ms, color 140ms;
        }
        .pf-icon-action:hover:not(:disabled) {
          background: var(--pf-hover);
          color: var(--pf-ink);
        }
        .pf-icon-action--danger:hover:not(:disabled) {
          background: var(--pf-danger-soft);
          color: var(--pf-danger);
        }

        .pf-link-inline {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          padding: 0;
          border: none;
          background: transparent;
          color: var(--pf-ink-2);
          font-size: 0.8rem;
          font-weight: 650;
          text-decoration: none;
          cursor: pointer;
          white-space: nowrap;
        }
        .pf-link-inline:hover {
          color: var(--pf-ink);
        }
        .pf-link-inline--xs {
          font-size: 0.74rem;
        }

        /* ── Responsive Collapse ── */
        @media (max-width: 900px) {
          .pf-page {
            padding: 6.25rem 1rem 4.5rem;
          }
          .pf-layout {
            grid-template-columns: minmax(0, 1fr);
            gap: 1.75rem;
          }
          .pf-rail {
            position: static;
            gap: 0.95rem;
          }
          .pf-identity {
            padding-bottom: 0.9rem;
          }
          .pf-nav {
            flex-direction: row;
            overflow-x: auto;
            padding-bottom: 4px;
            gap: 6px;
            scrollbar-width: none;
          }
          .pf-nav::-webkit-scrollbar {
            display: none;
          }
          .pf-nav__item {
            width: auto;
            flex-shrink: 0;
            padding: 0 0.85rem;
            border: 1px solid var(--pf-rule);
          }
          .pf-nav__item.is-active,
          .pf-nav__item.is-active:hover {
            border-color: var(--pf-rule-strong);
          }
          .pf-rail__foot {
            flex-direction: row;
            flex-wrap: wrap;
            padding-top: 0.65rem;
            gap: 6px;
          }
          .pf-rail__link {
            width: auto;
            height: 34px;
            padding: 0 0.75rem;
            border: 1px solid var(--pf-rule);
          }
          .pf-main {
            max-width: none;
          }
        }

        @media (max-width: 680px) {
          .pf-setting-row {
            grid-template-columns: minmax(0, 1fr);
            gap: 0.95rem;
            padding: 1.4rem 0;
          }
          .pf-veh-row {
            flex-wrap: wrap;
            gap: 0.7rem;
          }
          .pf-veh-right {
            width: 100%;
            justify-content: space-between;
            padding-left: 96px;
          }
          .pf-inline-editor {
            margin-left: 0;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .pf-identity__cam,
          .pf-nav__item,
          .pf-btn,
          .pf-input {
            transition: none !important;
          }
        }
      `}</style>
    </main>
  );
}

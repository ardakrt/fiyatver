'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import {
  BellRing,
  Heart,
  Search,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { toggleAdminStatus } from './actions';

export interface AdminUserRow {
  id: string;
  email: string;
  fullName: string | null;
  role: string;
  hasGoogle: boolean;
  createdAtIso: string;
  lastSessionIso: string | null;
  avatarUrl: string | null;
  favoriteCount: number;
  alertCount: number;
}

type RoleFilter = 'ALL' | 'admin' | 'user' | 'engaged';

export default function UsersClient({
  users,
  currentUserId,
}: {
  users: AdminUserRow[];
  currentUserId: string;
}) {
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('ALL');
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [brokenAvatars, setBrokenAvatars] = useState<Record<string, boolean>>({});

  const summary = useMemo(() => {
    let admins = 0;
    let totalFavorites = 0;
    let totalAlerts = 0;
    for (const u of users) {
      if (u.role === 'admin') admins++;
      totalFavorites += u.favoriteCount;
      totalAlerts += u.alertCount;
    }
    return { admins, totalFavorites, totalAlerts };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter === 'admin' && u.role !== 'admin') return false;
      if (roleFilter === 'user' && u.role === 'admin') return false;
      if (roleFilter === 'engaged' && u.favoriteCount + u.alertCount === 0) return false;
      if (
        q &&
        !u.email.toLowerCase().includes(q) &&
        !(u.fullName && u.fullName.toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });
  }, [users, query, roleFilter]);

  const handleToggleAdmin = async (userId: string, currentRole: string) => {
    if (userId === currentUserId) {
      alert('Kendi yönetici yetkinizi kaldıramazsınız.');
      return;
    }
    const nextLabel =
      currentRole === 'admin' ? 'standart üyeye çevirmek' : 'yönetici yetkisi vermek';
    if (!confirm(`Bu hesaba ${nextLabel} istediğinizden emin misiniz?`)) return;

    setLoadingId(userId);
    try {
      const result = await toggleAdminStatus(userId, currentRole === 'admin' ? 'user' : 'admin');
      if (result?.error) alert(result.error);
    } catch {
      alert('Yetki güncellenirken bir hata oluştu.');
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <div className="adm-page">
      {/* Header */}
      <header className="adm-page-head">
        <div>
          <h1 className="adm-title">Üyeler &amp; Yönetici Yetkileri</h1>
          <p className="adm-subtitle">
            Kayıtlı kullanıcıların favori araç ilgisini, kurdukları fiyat alarmlarını ve yönetim paneli erişim yetkilerini yönetin.
          </p>
        </div>
      </header>

      {/* Summary Ledger */}
      <section className="adm-ledger">
        <div className="adm-ledger__cell">
          <span className="adm-ledger__label">Kayıtlı Hesap</span>
          <strong className="adm-ledger__value">{users.length.toLocaleString('tr-TR')} Üye</strong>
          <span className="adm-ledger__detail">E-posta ve Google ile oluşturulan hesaplar</span>
        </div>
        <div className="adm-ledger__cell">
          <span className="adm-ledger__label">Yetkili Yönetici</span>
          <strong className="adm-ledger__value" style={{ color: 'var(--adm-accent)' }}>
            {summary.admins} Yönetici
          </strong>
          <span className="adm-ledger__detail">Yönetim stüdyosuna erişim izni olan hesaplar</span>
        </div>
        <div className="adm-ledger__cell">
          <span className="adm-ledger__label">Kaydedilen Favori Araç</span>
          <strong className="adm-ledger__value">{summary.totalFavorites.toLocaleString('tr-TR')}</strong>
          <span className="adm-ledger__detail">Üyelerin listelerine eklediği modeller</span>
        </div>
        <div className="adm-ledger__cell">
          <span className="adm-ledger__label">Aktif Fiyat Alarmı</span>
          <strong className="adm-ledger__value">{summary.totalAlerts.toLocaleString('tr-TR')}</strong>
          <span className="adm-ledger__detail">İndirim bildirimi bekleyen araç takipleri</span>
        </div>
      </section>

      {/* Toolbar */}
      <div className="adm-toolbar">
        <div className="adm-toolbar__group" style={{ flex: 1 }}>
          <div className="adm-search">
            <Search size={15} />
            <input
              aria-label="Ad soyad veya e-posta ara"
              type="text"
              className="adm-search__input"
              placeholder="Ad soyad veya e-posta adresi ile ara..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                type="button"
                className="adm-search__clear"
                onClick={() => setQuery('')}
                aria-label="Aramayı temizle"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="adm-tabs" role="tablist" aria-label="Üye filtresi">
            {(
              [
                { key: 'ALL', label: `Tümü (${users.length})` },
                { key: 'admin', label: `Yöneticiler (${summary.admins})` },
                { key: 'user', label: 'Standart Üyeler' },
                { key: 'engaged', label: 'Favori / Alarm Kullananlar' },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={roleFilter === t.key}
                className={`adm-tab${roleFilter === t.key ? ' adm-tab--active' : ''}`}
                onClick={() => setRoleFilter(t.key)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="adm-sheet adm-table-wrap">
        <table className="adm-table">
          <thead>
            <tr>
              <th>Üye Bilgisi</th>
              <th>Giriş Yöntemi</th>
              <th>Favori &amp; Alarm</th>
              <th>Yetki Düzeyi</th>
              <th>Kayıt &amp; Son Oturum</th>
              <th style={{ textAlign: 'right' }}>Yetki İşlemi</th>
            </tr>
          </thead>
          <tbody>
            {filteredUsers.length === 0 ? (
              <tr>
                <td colSpan={6}>
                  <div className="adm-empty">
                    <p className="adm-empty__title">Eşleşen üye bulunamadı</p>
                  </div>
                </td>
              </tr>
            ) : (
              filteredUsers.map((user) => {
                const initials = (user.fullName?.[0] || user.email[0] || 'Ü').toUpperCase();
                const showImg = Boolean(user.avatarUrl && !brokenAvatars[user.id]);
                const isSelf = user.id === currentUserId;

                return (
                  <tr key={user.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
                        <div
                          style={{
                            position: 'relative',
                            overflow: 'hidden',
                            width: 36,
                            height: 36,
                            borderRadius: 9,
                            background: 'var(--adm-surface-2)',
                            border: '1px solid var(--adm-border)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 800,
                            fontSize: '0.82rem',
                            flexShrink: 0,
                          }}
                        >
                          {showImg && user.avatarUrl ? (
                            <Image
                              src={user.avatarUrl}
                              alt=""
                              fill
                              sizes="36px"
                              style={{ objectFit: 'cover' }}
                              unoptimized
                              onError={() =>
                                setBrokenAvatars((p) => ({ ...p, [user.id]: true }))
                              }
                            />
                          ) : (
                            <span>{initials}</span>
                          )}
                        </div>
                        <div>
                          <div style={{ fontWeight: 700 }}>
                            {user.fullName || 'İsim Belirtilmemiş'}
                            {isSelf && (
                              <span className="adm-pill" style={{ marginLeft: 6 }}>
                                Siz
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: '0.76rem', color: 'var(--adm-ink-3)' }}>
                            {user.email}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td>
                      <span className="adm-pill">
                        {user.hasGoogle ? 'Google Hesabı' : 'E-posta & Şifre'}
                      </span>
                    </td>

                    <td>
                      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                        <span className="adm-pill">
                          <Heart size={11} /> {user.favoriteCount} favori
                        </span>
                        <span className="adm-pill">
                          <BellRing size={11} /> {user.alertCount} alarm
                        </span>
                      </div>
                    </td>

                    <td>
                      {user.role === 'admin' ? (
                        <span className="adm-pill adm-pill--emerald">
                          <ShieldCheck size={12} /> Site Yöneticisi
                        </span>
                      ) : (
                        <span className="adm-pill">
                          <User size={11} /> Standart Üye
                        </span>
                      )}
                    </td>

                    <td>
                      <div style={{ fontSize: '0.8rem' }}>
                        {new Date(user.createdAtIso).toLocaleDateString('tr-TR', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--adm-ink-3)' }}>
                        {user.lastSessionIso
                          ? `Son oturum: ${new Date(user.lastSessionIso).toLocaleDateString('tr-TR', {
                              day: 'numeric',
                              month: 'short',
                            })}`
                          : 'Aktif oturum yok'}
                      </div>
                    </td>

                    <td style={{ textAlign: 'right' }}>
                      {!isSelf ? (
                        <button
                          type="button"
                          className={`adm-btn adm-btn--sm${
                            user.role === 'admin' ? ' adm-btn--danger' : ''
                          }`}
                          onClick={() => void handleToggleAdmin(user.id, user.role)}
                          disabled={loadingId === user.id}
                        >
                          {loadingId === user.id
                            ? 'Güncelleniyor...'
                            : user.role === 'admin'
                              ? 'Yetkiyi Kaldır'
                              : 'Yönetici Yap'}
                        </button>
                      ) : (
                        <span style={{ fontSize: '0.76rem', color: 'var(--adm-ink-3)' }}>
                          Aktif Hesabınız
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

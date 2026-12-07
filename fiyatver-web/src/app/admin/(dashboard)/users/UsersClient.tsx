'use client';

import { useState } from 'react';
import Image from 'next/image';
import { User, Shield, Search, Calendar, Users } from 'lucide-react';
import { toggleAdminStatus } from './actions';

interface Profile {
  id: string;
  email: string;
  fullName: string | null;
  role: string;
  createdAt: Date;
  avatarUrl: string;
}

export default function UsersClient({ users, currentUserId }: { users: Profile[]; currentUserId: string }) {
  const [query, setQuery] = useState('');
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const filteredUsers = users.filter(u =>
    u.email.toLowerCase().includes(query.toLowerCase()) ||
    u.fullName?.toLowerCase().includes(query.toLowerCase())
  );

  const handleToggleAdmin = async (userId: string, currentRole: string) => {
    if (userId === currentUserId) {
      alert('Kendi yetkinizi değiştiremezsiniz.');
      return;
    }
    if (!confirm('Bu kullanıcının yetkisini değiştirmek istediğinizden emin misiniz?')) return;

    setLoadingId(userId);
    try {
      const result = await toggleAdminStatus(userId, currentRole === 'admin' ? 'user' : 'admin');
      if (result?.error) alert(result.error);
    } catch {
      alert('Bir hata oluştu.');
    } finally {
      setLoadingId(null);
    }
  };

  const adminCount = users.filter(u => u.role === 'admin').length;

  return (
    <div className="usr">
      <div className="usr-header">
        <div>
          <h1 className="page-title">Kullanıcılar</h1>
          <p className="usr-sub">Sistemdeki kullanıcıları ve yetkilerini Oracle veritabanı üzerinden yönetin.</p>
        </div>
        <div className="usr-counts">
          <div className="usr-count-chip">
            <Users size={13} />
            <span>{users.length} kullanıcı</span>
          </div>
          <div className="usr-count-chip usr-count-chip--admin">
            <Shield size={13} />
            <span>{adminCount} admin</span>
          </div>
        </div>
      </div>

      <div className="usr-search-wrap">
        <Search size={15} className="usr-search__ico" />
        <input
          aria-label="Girdi alanı"
          type="text"
          className="usr-search__input"
          placeholder="İsim veya e-posta ile ara..."
          value={query}
          onChange={e => setQuery(e.target.value)}
        />
        {query && (
          <button className="usr-search__clear" onClick={() => setQuery('')}>✕</button>
        )}
      </div>

      <div className="usr-table-wrap">
        <table className="usr-table">
          <thead>
            <tr>
              <th>Kullanıcı</th>
              <th>Yetki</th>
              <th>Kayıt Tarihi</th>
              <th className="usr-th-right">İşlemler</th>
            </tr>
          </thead>
          <tbody>
            {filteredUsers.length === 0 ? (
              <tr>
                <td colSpan={4} className="usr-empty-row">
                  Arama sonucu bulunamadı.
                </td>
              </tr>
            ) : filteredUsers.map(user => (
              <tr key={user.id} className={user.id === currentUserId ? 'usr-row--self' : ''}>
                <td>
                  <div className="usr-info">
                    <div className="usr-avatar" data-admin={user.role === 'admin'}>
                      <Image
                        src={user.avatarUrl}
                        alt=""
                        width={36}
                        height={36}
                        className="usr-avatar__img"
                        unoptimized
                        onError={e => {
                          const img = e.currentTarget as HTMLImageElement;
                          img.style.display = 'none';
                          (img.nextSibling as HTMLElement | null)?.style.setProperty('display', 'flex');
                        }}
                      />
                      <span className="usr-avatar__initials">
                        {(user.fullName?.[0] || user.email[0]).toUpperCase()}
                      </span>
                    </div>
                    <div>
                      <div className="usr-name">{user.fullName || 'İsimsiz Kullanıcı'}</div>
                      <div className="usr-email">{user.email}</div>
                    </div>
                  </div>
                </td>

                <td>
                  <span className={`usr-badge ${user.role === 'admin' ? 'usr-badge--admin' : 'usr-badge--user'}`}>
                    {user.role === 'admin'
                      ? <><Shield size={11} /> Admin</>
                      : <><User size={11} /> Kullanıcı</>}
                  </span>
                </td>

                <td>
                  <div className="usr-date">
                    <Calendar size={13} />
                    {new Date(user.createdAt).toLocaleDateString('tr-TR')}
                  </div>
                </td>

                <td className="usr-td-right">
                  {user.id !== currentUserId ? (
                    <button
                      className={`usr-toggle ${user.role === 'admin' ? 'usr-toggle--revoke' : 'usr-toggle--grant'}`}
                      onClick={() => handleToggleAdmin(user.id, user.role)}
                      disabled={loadingId === user.id}
                    >
                      {loadingId === user.id ? '…' : user.role === 'admin' ? 'Yetkiyi Kaldır' : 'Admin Yap'}
                    </button>
                  ) : (
                    <span className="usr-self-tag">Siz</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

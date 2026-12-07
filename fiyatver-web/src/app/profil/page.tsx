'use client';

import { useState, useEffect, useRef } from 'react';
import {
    User,
    Mail,
    Lock,
    Trash2,
    Camera,
    Loader2,
    Shield,
    LogOut,
    AlertTriangle
} from 'lucide-react';
import { updateProfile, updateEmail, updatePassword, deleteAccount } from './actions';
import { useToast } from '@/components/Toast';
import { useRouter } from 'next/navigation';
import Image from 'next/image';

interface ProfileUser {
    id: string;
    email: string;
    fullName: string | null;
    role: 'admin' | 'user';
    avatarUrl: string | null;
    createdAt: string;
}

type Tab = 'general' | 'security' | 'danger';
const MAX_AVATAR_SIZE_BYTES = 2 * 1024 * 1024;
const ALLOWED_AVATAR_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export default function ProfilePage() {
    const [user, setUser] = useState<ProfileUser | null>(null);
    const [loading, setLoading] = useState(true);
    const [updating, setUpdating] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<Tab>('general');
    const { showToast } = useToast();
    const router = useRouter();
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const confirmTimer = useRef<ReturnType<typeof setTimeout>>(null);

    useEffect(() => {
        let alive = true;
        const loadUser = async () => {
            try {
                const res = await fetch('/api/auth/me', { cache: 'no-store' });
                const data = (res.ok ? await res.json() : { authenticated: false, user: null }) as {
                    authenticated?: boolean;
                    user?: ProfileUser | null;
                };
                if (!alive) return;
                if (!data.authenticated || !data.user) {
                    router.push('/login');
                    return;
                }
                setUser(data.user);
                setLoading(false);
            } catch {
                if (alive) router.push('/login');
            }
        };
        void loadUser();
        return () => { alive = false; };
    }, [router]);

    const handleUpdateName = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setUpdating('name');
        const formData = new FormData(e.currentTarget);
        const newFullName = String(formData.get('fullName') ?? '').trim();
        const result = await updateProfile(formData);

        if (result.success) {
            if (user) {
                setUser({ ...user, fullName: newFullName });
            }
            window.dispatchEvent(new Event('fv-auth-changed'));
            showToast(result.success, 'success');
        } else if (result.error) {
            showToast(result.error, 'error');
        }
        setUpdating(null);
    };

    const handleUpdateEmail = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setUpdating('email');
        const email = String(new FormData(e.currentTarget).get('email') ?? '').trim().toLowerCase();
        const result = await updateEmail(email);

        if (result.success) {
            if (user) {
                setUser({ ...user, email });
            }
            window.dispatchEvent(new Event('fv-auth-changed'));
            showToast(result.success, 'success');
        } else if (result.error) showToast(result.error, 'error');
        setUpdating(null);
    };

    const handleUpdatePassword = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const form = e.currentTarget;
        const formData = new FormData(form);
        const currentPass = String(formData.get('currentPassword') ?? '');
        const pass = String(formData.get('password') ?? '');
        const confirm = String(formData.get('confirmPassword') ?? '');

        if (pass !== confirm) {
            showToast('Şifreler uyuşmuyor.', 'error');
            return;
        }

        setUpdating('password');
        const result = await updatePassword(pass, currentPass);
        if (result.success) {
            showToast(result.success, 'success');
            form.reset();
        } else if (result.error) {
            showToast(result.error, 'error');
        }
        setUpdating(null);
    };

    const handleDeleteAccount = async () => {
        if (!confirmDelete) {
            setConfirmDelete(true);
            confirmTimer.current = setTimeout(() => setConfirmDelete(false), 3000);
            showToast('Tekrar tıklayarak hesap silmeyi onaylayın.', 'info');
            return;
        }
        if (confirmTimer.current) clearTimeout(confirmTimer.current);
        setConfirmDelete(false);
        setUpdating('delete');
        showToast('Hesap siliniyor...', 'loading');
        const result = await deleteAccount();
        if (result?.error) {
            showToast(result.error, 'error');
            setUpdating(null);
            return;
        }
        window.dispatchEvent(new Event('fv-auth-changed'));
        showToast('Hesabınız kalıcı olarak silindi.', 'info');
        router.replace('/');
        router.refresh();
    };

    const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const input = e.currentTarget;
        const file = e.target.files?.[0];
        if (!file || !user) return;

        if (!ALLOWED_AVATAR_TYPES.has(file.type)) {
            showToast('Yalnızca JPG, PNG veya WEBP dosyaları yükleyebilirsiniz.', 'error');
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
            const res = await fetch('/api/profile/avatar', {
                method: 'POST',
                body: fd,
            });
            const payload = (await res.json().catch(() => ({}))) as { ok?: boolean; avatarUrl?: string; error?: string };
            if (!res.ok || !payload.avatarUrl) {
                showToast(payload.error || 'Resim yüklenirken hata oluştu.', 'error');
                return;
            }

            setUser({ ...user, avatarUrl: payload.avatarUrl });
            window.dispatchEvent(new Event('fv-auth-changed'));
            showToast('Profil resmi güncellendi.', 'success');
        } catch {
            showToast('Resim yüklenirken hata oluştu.', 'error');
        } finally {
            setUpdating(null);
            input.value = '';
        }
    };

    if (loading || !user) return (
        <div className="profile-loader">
            <Loader2 className="animate-spin" size={40} color="var(--brand-primary)" />
            <style jsx>{`.profile-loader { display: flex; align-items: center; justify-content: center; min-height: 100vh; }`}</style>
        </div>
    );

    return (
        <div className="profile-page">
            {/* Hero Cover */}
            <div className="profile-hero">
                <div className="profile-hero__mesh" />
                <div className="profile-hero__content">
                    <div className="profile-card anim-in">
                        <div className="profile-avatar-wrap">
                            <div className="profile-avatar">
                                <Image src={user.avatarUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.fullName || user.email?.split('@')[0] || 'U')}&background=random&size=256`} alt="Avatar" width={120} height={120} unoptimized />
                                <div className="avatar-overlay" role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') fileInputRef.current?.click(); }} onClick={() => fileInputRef.current?.click()} aria-label="Profil fotoğrafını değiştir">
                                    {updating === 'avatar' ? <Loader2 className="animate-spin" /> : <Camera />}
                                </div>
                                <input
                                    type="file"
                                    ref={fileInputRef}
                                    onChange={handleAvatarUpload}
                                    accept="image/*"
                                    style={{ display: 'none' }}
                                    aria-label="Dosya seç"
                                />
                            </div>
                        </div>
                        <div className="profile-info">
                            <h1 className="profile-name">{user.fullName || 'İsimsiz Kullanıcı'}</h1>
                            <p className="profile-email">{user.email}</p>
                            <div className="profile-badges">
                                <span className="badge">{user.role === 'admin' ? 'Yönetici' : 'Üye'}</span>
                                <span className="badge badge--date">Kayıt: {new Date(user.createdAt).toLocaleDateString('tr-TR')}</span>
                            </div>
                        </div>
                        <div className="profile-actions">
                            <button onClick={async () => {
                                showToast('Çıkış yapıldı. Güle güle!', 'info');
                                await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
                                window.dispatchEvent(new Event('fv-auth-changed'));
                                setTimeout(() => { router.push('/'); router.refresh(); }, 500);
                            }} className="btn-logout">
                                <LogOut size={18} />
                                <span>Oturumu Kapat</span>
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <div className="profile-container">
                {/* Tabs */}
                <div className="profile-tabs anim-in anim-delay-1">
                    <button
                        className={`tab-btn ${activeTab === 'general' ? 'active' : ''}`}
                        onClick={() => setActiveTab('general')}
                    >
                        <User size={18} />
                        <span>Genel Bilgiler</span>
                    </button>
                    <button
                        className={`tab-btn ${activeTab === 'security' ? 'active' : ''}`}
                        onClick={() => setActiveTab('security')}
                    >
                        <Shield size={18} />
                        <span>Güvenlik</span>
                    </button>
                    <button
                        className={`tab-btn ${activeTab === 'danger' ? 'active' : ''}`}
                        onClick={() => setActiveTab('danger')}
                    >
                        <AlertTriangle size={18} />
                        <span>Hesap İşlemleri</span>
                    </button>
                </div>

                {/* Content */}
                <div className="profile-content anim-in anim-delay-2">
                    {activeTab === 'general' && (
                        <div className="tab-content">
                            <section className="settings-card">
                                <div className="card-header">
                                    <div className="card-icon"><User size={20} /></div>
                                    <div>
                                        <h3>Kişisel Bilgiler</h3>
                                        <p>Görünen adınızı ve profil bilgilerinizi güncelleyin.</p>
                                    </div>
                                </div>
                                <form onSubmit={handleUpdateName} className="settings-form">
                                    <div className="form-group">
                                        <label htmlFor="fullName">Ad Soyad</label>
                                        <input
                                            id="fullName"
                                            name="fullName"
                                            defaultValue={user.fullName || ''}
                                            placeholder="Adınız Soyadınız"
                                            aria-label="Ad Soyad"
                                            className="form-input"
                                            required
                                        />
                                    </div>
                                    <div className="form-actions">
                                        <button type="submit" className="btn-primary" disabled={updating === 'name'}>
                                            {updating === 'name' ? 'Kaydediliyor...' : 'Değişiklikleri Kaydet'}
                                        </button>
                                    </div>
                                </form>
                            </section>

                            <section className="settings-card">
                                <div className="card-header">
                                    <div className="card-icon"><Mail size={20} /></div>
                                    <div>
                                        <h3>İletişim Bilgileri</h3>
                                        <p>E-posta adresinizi buradan yönetebilirsiniz.</p>
                                    </div>
                                </div>
                                <form onSubmit={handleUpdateEmail} className="settings-form">
                                    <div className="form-group">
                                        <label htmlFor="email">E-posta Adresi</label>
                                        <input
                                            id="email"
                                            name="email"
                                            type="email"
                                            defaultValue={user.email}
                                            aria-label="E-posta Adresi"
                                            className="form-input"
                                            required
                                        />
                                    </div>
                                    <div className="form-actions">
                                        <button type="submit" className="btn-primary" disabled={updating === 'email'}>
                                            {updating === 'email' ? 'Gönderiliyor...' : 'E-postayı Güncelle'}
                                        </button>
                                    </div>
                                </form>
                            </section>
                        </div>
                    )}

                    {activeTab === 'security' && (
                        <div className="tab-content">
                            <section className="settings-card">
                                <div className="card-header">
                                    <div className="card-icon"><Lock size={20} /></div>
                                    <div>
                                        <h3>Şifre Güvenliği</h3>
                                        <p>Hesabınızın güvenliği için güçlü bir şifre kullanın.</p>
                                    </div>
                                </div>
                                <form onSubmit={handleUpdatePassword} className="settings-form">
                                    <div className="form-group">
                                        <label htmlFor="currentPassword">Mevcut Şifre</label>
                                        <input
                                            id="currentPassword"
                                            name="currentPassword"
                                            type="password"
                                            placeholder="Mevcut şifreniz"
                                            aria-label="Mevcut Şifre"
                                            className="form-input"
                                            required
                                        />
                                    </div>
                                    <div className="form-row">
                                        <div className="form-group">
                                            <label htmlFor="password">Yeni Şifre</label>
                                            <input
                                                id="password"
                                                name="password"
                                                type="password"
                                                placeholder="En az 8 karakter"
                                                aria-label="Yeni Şifre"
                                                className="form-input"
                                                minLength={8}
                                                required
                                            />
                                        </div>
                                        <div className="form-group">
                                            <label htmlFor="confirmPassword">Şifre Tekrar</label>
                                            <input
                                                id="confirmPassword"
                                                name="confirmPassword"
                                                type="password"
                                                placeholder="Şifrenizi tekrar girin"
                                                aria-label="Şifre Tekrar"
                                                className="form-input"
                                                minLength={8}
                                                required
                                            />
                                        </div>
                                    </div>
                                    <div className="form-actions">
                                        <button type="submit" className="btn-primary" disabled={updating === 'password'}>
                                            {updating === 'password' ? 'Güncelleniyor...' : 'Şifreyi Değiştir'}
                                        </button>
                                    </div>
                                </form>
                            </section>
                        </div>
                    )}

                    {activeTab === 'danger' && (
                        <div className="tab-content">
                            <section className="settings-card danger">
                                <div className="card-header">
                                    <div className="card-icon danger"><Trash2 size={20} /></div>
                                    <div>
                                        <h3>Hesabı Sil</h3>
                                        <p>Bu işlem geri alınamaz. Tüm favorileriniz ve verileriniz silinecektir.</p>
                                    </div>
                                </div>
                                <div className="form-actions">
                                    <button onClick={handleDeleteAccount} className="btn-danger" disabled={updating === 'delete'}>
                                        {updating === 'delete' ? 'Siliniyor...' : confirmDelete ? 'Emin misiniz? Tekrar tıklayın' : 'Hesabımı Kalıcı Olarak Sil'}
                                    </button>
                                </div>
                            </section>
                        </div>
                    )}
                </div>
            </div>

            <style jsx>{`
                .profile-page {
                    min-height: 100vh;
                    background: transparent;
                    padding-bottom: 6rem;
                }

                /* Hero */
                .profile-hero {
                    position: relative;
                    padding: 8rem 1.5rem 4rem;
                    display: flex;
                    justify-content: center;
                    overflow: hidden;
                }
                .profile-hero__mesh {
                    position: absolute;
                    top: -50%;
                    left: 50%;
                    transform: translateX(-50%);
                    width: 100%;
                    height: 100%;
                    background: radial-gradient(circle, rgba(255, 255, 255, 0.03) 0%, transparent 60%);
                    filter: blur(100px);
                    pointer-events: none;
                }
                .profile-hero__content {
                    position: relative;
                    z-index: 10;
                    width: 100%;
                    max-width: 900px;
                }

                /* Profile Card */
                .profile-card {
                    background: rgba(255, 255, 255, 0.04);
                    backdrop-filter: blur(30px);
                    border: 1px solid rgba(255, 255, 255, 0.08);
                    border-radius: 32px;
                    padding: 2.5rem;
                    display: flex;
                    align-items: center;
                    gap: 2rem;
                    box-shadow: 0 20px 40px rgba(0, 0, 0, 0.25);
                }

                .profile-avatar-wrap {
                    position: relative;
                    width: 120px;
                    height: 120px;
                    flex-shrink: 0;
                }
                .profile-avatar {
                    width: 100%;
                    height: 100%;
                    border-radius: 50%;
                    overflow: hidden;
                    background: #111111;
                    display: flex; align-items: center; justify-content: center;
                    font-size: 3rem; font-weight: 800; color: white;
                    box-shadow: 0 12px 40px rgba(0, 0, 0, 0.4);
                    position: relative;
                    border: 4px solid rgba(255, 255, 255, 0.1);
                }
                .profile-avatar img { 
                    width: 100%; 
                    height: 100%; 
                    object-fit: cover; 
                    display: block;
                }
                .avatar-overlay {
                    position: absolute; 
                    inset: 0;
                    background: rgba(0, 0, 0, 0.5);
                    backdrop-filter: blur(2px);
                    display: flex; align-items: center; justify-content: center;
                    color: white; opacity: 0; transition: all 0.3s ease; cursor: pointer;
                    border-radius: 50%;
                }
                .profile-avatar:hover .avatar-overlay { opacity: 1; }
                .avatar-overlay :global(svg) { width: 24px; height: 24px; }

                .profile-info { flex: 1; }
                .profile-name { font-size: 2rem; font-weight: 800; color: var(--fg-primary); line-height: 1.2; margin-bottom: 0.25rem; }
                .profile-email { font-size: 1rem; color: var(--fg-secondary); }
                
                .profile-badges { display: flex; gap: 0.75rem; margin-top: 1rem; }
                .badge { font-size: 0.75rem; font-weight: 700; padding: 4px 10px; border-radius: 8px; background: rgba(255, 255, 255, 0.08); color: var(--fg-primary); text-transform: uppercase; letter-spacing: 0.05em; border: 1px solid rgba(255, 255, 255, 0.1); }
                .badge--date { background: rgba(255, 255, 255, 0.04); color: var(--fg-muted); border-color: rgba(255, 255, 255, 0.06); }

                .btn-logout {
                    display: flex; align-items: center; gap: 8px;
                    padding: 0.75rem 1.25rem; border-radius: 14px;
                    background: rgba(255, 255, 255, 0.05); color: var(--fg-secondary);
                    font-weight: 600; font-size: 0.9rem;
                    border: 1px solid rgba(255, 255, 255, 0.1);
                    cursor: pointer; transition: all 0.2s;
                }
                .btn-logout:hover { background: rgba(255, 255, 255, 0.1); color: var(--fg-primary); }

                /* Main Content */
                .profile-container {
                    max-width: 900px;
                    margin: 0 auto;
                    padding: 0 1.5rem;
                }

                .profile-tabs {
                    display: flex; gap: 1rem; margin-bottom: 2rem;
                    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
                    padding-bottom: 1rem;
                }
                .tab-btn {
                    display: flex; align-items: center; gap: 8px;
                    background: transparent; border: none;
                    font-size: 0.95rem; font-weight: 600; color: var(--fg-muted);
                    padding: 0.5rem 1rem; border-radius: 12px;
                    cursor: pointer; transition: all 0.2s;
                }
                .tab-btn:hover { color: var(--fg-primary); background: rgba(255, 255, 255, 0.04); }
                .tab-btn.active { color: var(--fg-primary); background: rgba(255, 255, 255, 0.08); }

                .tab-content { display: flex; flex-direction: column; gap: 1.5rem; }

                /* Settings Card */
                .settings-card {
                    background: rgba(255, 255, 255, 0.04);
                    border: 1px solid rgba(255, 255, 255, 0.08);
                    border-radius: 24px;
                    padding: 2rem;
                }
                .settings-card.danger { border-color: rgba(239, 68, 68, 0.3); background: rgba(239, 68, 68, 0.03); }

                .card-header { display: flex; gap: 1rem; margin-bottom: 2rem; }
                .card-icon {
                    width: 48px; height: 48px; border-radius: 14px;
                    background: rgba(255, 255, 255, 0.06); color: var(--fg-primary);
                    display: flex; align-items: center; justify-content: center;
                    border: 1px solid rgba(255, 255, 255, 0.08);
                }
                .card-icon.danger { background: rgba(239, 68, 68, 0.1); color: #ef4444; border-color: rgba(239, 68, 68, 0.2); }
                
                .card-header h3 { font-size: 1.25rem; font-weight: 700; color: var(--fg-primary); margin-bottom: 0.25rem; }
                .card-header p { font-size: 0.95rem; color: var(--fg-muted); }

                .settings-form { display: flex; flex-direction: column; gap: 1.5rem; }
                .form-group { display: flex; flex-direction: column; gap: 0.6rem; }
                .form-group label { font-size: 0.85rem; font-weight: 600; color: var(--fg-secondary); text-transform: uppercase; letter-spacing: 0.05em; }
                .form-input {
                    padding: 0.9rem 1.2rem;
                    background: rgba(255, 255, 255, 0.03);
                    border: 1px solid rgba(255, 255, 255, 0.1);
                    border-radius: 14px;
                    color: var(--fg-primary); font-size: 1rem;
                    outline: none; transition: all 0.2s;
                }
                .form-input:focus { border-color: rgba(255, 255, 255, 0.3); background: rgba(255, 255, 255, 0.06); }
                
                .form-row { display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; }

                .form-actions { display: flex; justify-content: flex-end; margin-top: 0.5rem; }
                .btn-primary {
                    padding: 0.85rem 2rem; border-radius: 14px;
                    background: #ffffff; color: #000000;
                    font-weight: 700; font-size: 0.95rem;
                    border: none; cursor: pointer; transition: all 0.2s;
                    box-shadow: 0 4px 15px rgba(255, 255, 255, 0.1);
                }
                .btn-primary:hover { transform: translateY(-2px); box-shadow: 0 8px 25px rgba(255, 255, 255, 0.15); }
                .btn-primary:disabled { opacity: 0.5; cursor: not-allowed; transform: none; }

                .btn-danger {
                    padding: 0.85rem 2rem; border-radius: 14px;
                    background: #ef4444; color: white;
                    font-weight: 700; font-size: 0.95rem;
                    border: none; cursor: pointer; transition: all 0.2s;
                    box-shadow: 0 4px 15px rgba(239, 68, 68, 0.25);
                }
                .btn-danger:hover { transform: translateY(-2px); box-shadow: 0 8px 25px rgba(239, 68, 68, 0.35); }

                @keyframes fadeIn { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: none; } }
                .anim-in { animation: fadeIn 0.6s cubic-bezier(0.16, 1, 0.3, 1) both; }
                .anim-delay-1 { animation-delay: 0.1s; }
                .anim-delay-2 { animation-delay: 0.2s; }

                @media (max-width: 768px) {
                    .profile-card { flex-direction: column; text-align: center; padding: 2rem; }
                    .profile-info { width: 100%; }
                    .profile-badges { justify-content: center; }
                    .form-row { grid-template-columns: 1fr; }
                    .profile-tabs { overflow-x: auto; padding-bottom: 0.5rem; }
                    .tab-btn { white-space: nowrap; }
                }

                /* Light Mode Overrides */
                :global([data-theme='light']) .profile-card,
                :global([data-theme='light']) .settings-card,
                :global([data-theme='light']) .profile-sidebar {
                    background: #ffffff;
                    border-color: rgba(24, 24, 21, 0.11);
                    box-shadow: var(--shadow-md);
                }

                :global([data-theme='light']) .profile-hero__mesh {
                    display: none;
                }
                
                :global([data-theme='light']) .form-input {
                    background: #f8f7f4;
                    border-color: rgba(24, 24, 21, 0.14);
                    color: #141412;
                }
                
                :global([data-theme='light']) .form-input:focus {
                    background: #ffffff;
                    border-color: #141412;
                }

                :global([data-theme='light']) .profile-avatar {
                    background: #eae8e1;
                    color: #141412;
                    border-color: rgba(24, 24, 21, 0.12);
                    box-shadow: var(--shadow-md);
                }

                :global([data-theme='light']) .badge {
                    background: #eae8e1;
                    color: #141412;
                    border-color: rgba(24, 24, 21, 0.12);
                }

                :global([data-theme='light']) .profile-tabs {
                    border-bottom-color: rgba(24, 24, 21, 0.11);
                }

                :global([data-theme='light']) .tab-btn:hover {
                    background: #eae8e1;
                    color: #141412;
                }

                :global([data-theme='light']) .tab-btn.active {
                    background: #ffffff;
                    color: #141412;
                    box-shadow: var(--shadow-md);
                }

                :global([data-theme='light']) .card-icon {
                    background: #f3f2ee;
                    color: #141412;
                    border-color: rgba(24, 24, 21, 0.11);
                }

                :global([data-theme='light']) .btn-primary {
                    background: #141412;
                    color: #ffffff;
                    box-shadow: var(--shadow-md);
                }
                :global([data-theme='light']) .btn-primary:hover {
                    box-shadow: var(--shadow-lg);
                }

                :global([data-theme='light']) .btn-logout {
                    background: #f3f2ee;
                    border-color: rgba(24, 24, 21, 0.14);
                    color: #474641;
                }
                :global([data-theme='light']) .btn-logout:hover {
                    background: #eae8e1;
                    color: #141412;
                }

                :global([data-theme='light']) .settings-card.danger {
                    background: #fdecec;
                    border-color: rgba(185, 28, 28, 0.26);
                }
            `}</style>
        </div>
    );
}

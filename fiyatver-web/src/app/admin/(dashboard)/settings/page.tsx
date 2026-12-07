'use client';

import { useEffect, useState, useTransition } from 'react';
import {
  CheckCircle2,
  Clock,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import { purgeAllCachesAction } from '../actions';

export default function SettingsPage() {
  const [themeMode, setThemeMode] = useState<'light' | 'dark' | 'system'>(() => {
    if (typeof window === 'undefined') return 'light';
    const stored = window.localStorage.getItem('theme-mode');
    return stored === 'light' || stored === 'dark' ? stored : 'light';
  });
  const [notifications, setNotifications] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.localStorage.getItem('admin-notifications') !== 'false';
  });
  const [compactMode, setCompactMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('admin-compact') === 'true';
  });
  const [isPurging, startPurgeTransition] = useTransition();
  const [lastPurgedAt, setLastPurgedAt] = useState<string | null>(null);

  useEffect(() => {
    localStorage.setItem('admin-compact', String(compactMode));
    document.documentElement.setAttribute('data-admin-compact', String(compactMode));
  }, [compactMode]);

  useEffect(() => {
    localStorage.setItem('admin-notifications', String(notifications));
  }, [notifications]);

  const handleThemeChange = (mode: 'light' | 'dark' | 'system') => {
    setThemeMode(mode);
    if (mode === 'system') {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const resolved = prefersDark ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', resolved);
      localStorage.setItem('theme-mode', resolved);
    } else {
      document.documentElement.setAttribute('data-theme', mode);
      localStorage.setItem('theme-mode', mode);
    }
  };

  const handlePurgeCaches = () => {
    startPurgeTransition(async () => {
      const res = await purgeAllCachesAction();
      if (res?.ok && res.clearedAt) {
        setLastPurgedAt(
          new Date(res.clearedAt).toLocaleTimeString('tr-TR', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
        );
      }
    });
  };

  return (
    <div className="adm-page">
      {/* Header */}
      <header className="adm-page-head">
        <div>
          <h1 className="adm-title">Görünüm &amp; Yayın Ayarları</h1>
          <p className="adm-subtitle">
            Yönetim stüdyosunun çalışma temasını, tablo satır yoğunluğunu ve canlı sitedeki vitrin sayfalarının anlık yenilenmesini buradan kontrol edin.
          </p>
        </div>
      </header>

      <div className="st-grid">
        {/* 1. Theme & Studio Comfort */}
        <section className="adm-sheet">
          <div className="adm-sheet__head">
            <div>
              <h2 className="adm-sheet__title">
                <Palette size={16} /> Çalışma Ortamı &amp; Tema
              </h2>
              <p className="adm-sheet__sub">
                Aydınlık porselen stüdyo veya sıcak grafit koyu görünüm arasında geçiş yapın
              </p>
            </div>
          </div>

          <div className="adm-sheet__body st-stack">
            <div className="st-theme-row">
              {(
                [
                  { key: 'light', label: 'Açık Stüdyo', desc: 'Aydınlık taş ve beyaz kağıt', Icon: Sun },
                  { key: 'dark', label: 'Koyu Grafit', desc: 'Düşük ışıkta göz yormayan yüzey', Icon: Moon },
                  { key: 'system', label: 'Cihaz Ayarı', desc: 'Bilgisayarınızın temasına uyar', Icon: Monitor },
                ] as const
              ).map(({ key, label, desc, Icon }) => {
                const active = themeMode === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleThemeChange(key)}
                    className={`st-theme-card${active ? ' st-theme-card--on' : ''}`}
                  >
                    <Icon size={18} />
                    <strong>{label}</strong>
                    <span>{desc}</span>
                  </button>
                );
              })}
            </div>

            <div className="st-toggle-row">
              <div>
                <div className="st-toggle-title">Sıkıştırılmış Tablo Görünümü</div>
                <div className="st-toggle-sub">
                  Paketler, modeller ve üyeler tablolarında tek ekrana daha fazla satır sığdırır
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={compactMode}
                className={`adm-btn adm-btn--sm${compactMode ? ' adm-btn--accent' : ''}`}
                onClick={() => setCompactMode((v) => !v)}
              >
                {compactMode ? 'Açık' : 'Kapalı'}
              </button>
            </div>

            <div className="st-toggle-row">
              <div>
                <div className="st-toggle-title">Kaydetme Onay Bildirimleri</div>
                <div className="st-toggle-sub">
                  Satır içi fiyat ve katalog güncellemelerinden sonra görsel onay etiketi gösterir
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={notifications}
                className={`adm-btn adm-btn--sm${notifications ? ' adm-btn--accent' : ''}`}
                onClick={() => setNotifications((v) => !v)}
              >
                {notifications ? 'Açık' : 'Kapalı'}
              </button>
            </div>
          </div>
        </section>

        {/* 2. Live Storefront Refresh & Automation Schedule */}
        <div className="st-stack">
          <section className="adm-sheet">
            <div className="adm-sheet__head">
              <div>
                <h2 className="adm-sheet__title">
                  <SlidersHorizontal size={16} /> Canlı Vitrin Görünümünü Yenile
                </h2>
                <p className="adm-sheet__sub">
                  Ziyaretçilerin gördüğü tüm fiyat listelerini, kampanya sayfalarını ve arama sonuçlarını anında tazeler
                </p>
              </div>
            </div>

            <div className="adm-sheet__body st-stack">
              <p style={{ fontSize: '0.83rem', color: 'var(--adm-ink-2)', lineHeight: 1.55 }}>
                Yönetim stüdyosundan yaptığınız marka, model ve fiyat düzenlemeleri otomatik olarak yayına yansır. Dışarıdan toplu veri aktardığınızda tüm vitrin sayfalarını tek dokunuşla buradan yenileyebilirsiniz.
              </p>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={handlePurgeCaches}
                  disabled={isPurging}
                  className="adm-btn adm-btn--primary"
                >
                  <RefreshCw size={15} className={isPurging ? 'adm-spin' : ''} />
                  <span>
                    {isPurging ? 'Vitrin Sayfaları Yenileniyor...' : 'Tüm Vitrin Sayfalarını Şimdi Yenile'}
                  </span>
                </button>

                {lastPurgedAt && (
                  <span className="adm-pill adm-pill--emerald">
                    <CheckCircle2 size={12} /> Son yenileme: {lastPurgedAt}
                  </span>
                )}
              </div>
            </div>
          </section>

          <section className="adm-sheet">
            <div className="adm-sheet__head">
              <div>
                <h2 className="adm-sheet__title">
                  <Clock size={16} /> Otomatik Fiyat Takip &amp; Koruma Kuralları
                </h2>
                <p className="adm-sheet__sub">Arka planda çalışan günlük kontrol standartları</p>
              </div>
            </div>

            <div className="adm-sheet__body st-rules">
              <div className="st-rule">
                <span className="st-rule__lbl">Günlük Kontrol Saatleri</span>
                <strong className="st-rule__val">Her gün 08:30 ve 14:30</strong>
              </div>
              <div className="st-rule">
                <span className="st-rule__lbl">Hatalı Fiyat Koruması</span>
                <strong className="st-rule__val">
                  Aşırı sıçrama ve bozuk sıfır (0 ₺) kayıtları otomatik karantinaya alınır
                </strong>
              </div>
              <div className="st-rule">
                <span className="st-rule__lbl">Yönetim Erişimi</span>
                <strong className="st-rule__val" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <ShieldCheck size={14} style={{ color: 'var(--adm-accent)' }} />
                  Şifreli yönetici oturumu ve işlem kaydı koruması aktif
                </strong>
              </div>
            </div>
          </section>
        </div>
      </div>

      <style jsx>{`
        .st-grid {
          display: grid;
          grid-template-columns: 1.1fr 1fr;
          gap: 1.25rem;
          align-items: start;
        }
        .st-stack {
          display: flex;
          flex-direction: column;
          gap: 1rem;
        }
        .st-theme-row {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 0.65rem;
        }
        .st-theme-card {
          padding: 0.9rem;
          border-radius: 12px;
          border: 1px solid var(--adm-border);
          background: var(--adm-surface-2);
          color: var(--adm-ink);
          font-family: inherit;
          text-align: left;
          cursor: pointer;
          display: flex;
          flex-direction: column;
          gap: 0.3rem;
          transition: border-color 0.15s, background 0.15s;
        }
        .st-theme-card:hover {
          border-color: var(--adm-border-strong);
        }
        .st-theme-card--on {
          background: var(--adm-surface);
          border-color: var(--adm-accent);
        }
        .st-theme-card strong {
          font-size: 0.85rem;
          margin-top: 0.2rem;
        }
        .st-theme-card span {
          font-size: 0.72rem;
          color: var(--adm-ink-3);
          line-height: 1.35;
        }
        .st-toggle-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 1rem;
          padding: 0.85rem 0.95rem;
          border-radius: 12px;
          border: 1px solid var(--adm-border);
          background: var(--adm-surface-2);
        }
        .st-toggle-title {
          font-size: 0.85rem;
          font-weight: 700;
          color: var(--adm-ink);
        }
        .st-toggle-sub {
          font-size: 0.75rem;
          color: var(--adm-ink-3);
          margin-top: 2px;
        }
        .st-rules {
          display: flex;
          flex-direction: column;
          gap: 0.65rem;
        }
        .st-rule {
          display: flex;
          flex-direction: column;
          gap: 2px;
          padding-bottom: 0.65rem;
          border-bottom: 1px solid var(--adm-border);
        }
        .st-rule:last-child {
          padding-bottom: 0;
          border-bottom: none;
        }
        .st-rule__lbl {
          font-size: 0.74rem;
          color: var(--adm-ink-3);
          font-weight: 600;
        }
        .st-rule__val {
          font-size: 0.84rem;
          color: var(--adm-ink);
        }
        @media (max-width: 980px) {
          .st-grid {
            grid-template-columns: 1fr;
          }
        }
        @media (max-width: 560px) {
          .st-theme-row {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
}

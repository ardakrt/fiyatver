'use client';

import { useMemo, useState } from 'react';
import useSWR from 'swr';
import {
  AlertTriangle,
  History,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { clearLogs, fetchLogs } from './actions';

interface ActivityEntry {
  id: string;
  action: string;
  entity: string;
  entityId: string | null;
  entityName: string;
  details: string | null;
  userName: string | null;
  createdAtIso: string;
}

const ENTITY_LABELS: Record<string, string> = {
  brand: 'Marka',
  model: 'Model',
  trim: 'Donanım Paketi',
  price: 'Fiyat Kaydı',
  user: 'Üye Yetkisi',
  profile: 'Üye Yetkisi',
  cache: 'Vitrin Önbelleği',
  scraper: 'Fiyat Güncelleme',
};

const ACTION_LABELS: Record<string, { text: string; tone: 'emerald' | 'amber' | 'danger' }> = {
  create: { text: 'Yeni Eklendi', tone: 'emerald' },
  update: { text: 'Güncellendi', tone: 'amber' },
  delete: { text: 'Kaldırıldı', tone: 'danger' },
};

export default function LogsClient({ activities }: { activities: ActivityEntry[] }) {
  const [section, setSection] = useState<'activity' | 'system'>('activity');
  const [entityFilter, setEntityFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [logType, setLogType] = useState<'combined' | 'error'>('error');
  const [clearing, setClearing] = useState(false);

  const {
    data: sysLogs = [],
    isLoading,
    isValidating,
    mutate,
  } = useSWR<string[]>(
    section === 'system' ? ['admin-logs', logType] : null,
    async ([, type]: [string, 'combined' | 'error']) => {
      const response = await fetchLogs(type, 200);
      if (response.error) throw new Error(response.error);
      return response.data ?? [];
    },
    { revalidateOnFocus: false }
  );

  const filteredActivities = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activities.filter((a) => {
      const ent = a.entity.toLowerCase();
      if (entityFilter === 'price' && ent !== 'price') return false;
      if (entityFilter === 'catalog' && !['brand', 'model', 'trim'].includes(ent)) return false;
      if (entityFilter === 'user' && !['user', 'profile'].includes(ent)) return false;
      if (entityFilter === 'system' && !['cache', 'scraper'].includes(ent)) return false;

      if (q) {
        const hay = `${a.entityName} ${a.details || ''} ${a.userName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activities, entityFilter, search]);

  const loadingSys = isLoading || isValidating || clearing;

  const handleClearSysLogs = async () => {
    if (
      !confirm(
        `${logType === 'error' ? 'Hata' : 'Uygulama'} kayıtlarını temizlemek istediğinize emin misiniz?`
      )
    )
      return;
    setClearing(true);
    try {
      const result = await clearLogs(logType);
      if (result.success) {
        await mutate([], { revalidate: false });
      } else if (result.error) {
        alert(result.error);
      }
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="adm-page">
      {/* Header */}
      <header className="adm-page-head">
        <div>
          <h1 className="adm-title">İşlem Geçmişi &amp; Kayıtlar</h1>
          <p className="adm-subtitle">
            Katalog, fiyat ve yetki değişikliklerini kronolojik olarak takip edin; gerekirse arka plan uygulama uyarılarını inceleyin.
          </p>
        </div>

        <div className="adm-tabs" role="tablist" aria-label="Geçmiş bölümü">
          <button
            type="button"
            role="tab"
            aria-selected={section === 'activity'}
            className={`adm-tab${section === 'activity' ? ' adm-tab--active' : ''}`}
            onClick={() => setSection('activity')}
          >
            <History size={14} /> Yönetim İşlemleri ({activities.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={section === 'system'}
            className={`adm-tab${section === 'system' ? ' adm-tab--active' : ''}`}
            onClick={() => setSection('system')}
          >
            <AlertTriangle size={14} /> Sistem Tanı Kayıtları
          </button>
        </div>
      </header>

      {section === 'activity' ? (
        <>
          <div className="adm-toolbar">
            <div className="adm-toolbar__group" style={{ flex: 1 }}>
              <div className="adm-search">
                <Search size={15} />
                <input
                  type="text"
                  placeholder="Araç adı, işlem detayı veya yönetici ara..."
                  aria-label="İşlem geçmişinde ara"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="adm-search__input"
                />
                {search && (
                  <button
                    type="button"
                    className="adm-search__clear"
                    onClick={() => setSearch('')}
                    aria-label="Aramayı temizle"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              <div className="adm-tabs" role="tablist" aria-label="İşlem türü filtresi">
                {(
                  [
                    { key: 'ALL', label: 'Tümü' },
                    { key: 'price', label: 'Fiyat Değişiklikleri' },
                    { key: 'catalog', label: 'Marka / Model / Paket' },
                    { key: 'user', label: 'Üye & Yetki' },
                    { key: 'system', label: 'Vitrin & Senkronizasyon' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    role="tab"
                    aria-selected={entityFilter === t.key}
                    className={`adm-tab${entityFilter === t.key ? ' adm-tab--active' : ''}`}
                    onClick={() => setEntityFilter(t.key)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="adm-sheet adm-table-wrap">
            {filteredActivities.length === 0 ? (
              <div className="adm-empty">
                <p className="adm-empty__title">Gösterilecek yönetim kaydı bulunamadı</p>
                <p className="adm-empty__sub">
                  Yaptığınız fiyat, model ve yetki güncellemeleri otomatik olarak buraya kaydedilir.
                </p>
              </div>
            ) : (
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>İşlem</th>
                    <th>Alan</th>
                    <th>İlgili Kayıt &amp; Detay</th>
                    <th>İşlemi Yapan</th>
                    <th style={{ textAlign: 'right' }}>Tarih &amp; Saat</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredActivities.map((act) => {
                    const actMeta = ACTION_LABELS[act.action.toLowerCase()] ?? {
                      text: act.action,
                      tone: 'amber' as const,
                    };
                    const entityLabel = ENTITY_LABELS[act.entity.toLowerCase()] || act.entity;
                    const dt = new Date(act.createdAtIso);

                    return (
                      <tr key={act.id}>
                        <td>
                          <span className={`adm-pill adm-pill--${actMeta.tone}`}>
                            {actMeta.text}
                          </span>
                        </td>
                        <td>
                          <span style={{ fontWeight: 600, color: 'var(--adm-ink-2)' }}>
                            {entityLabel}
                          </span>
                        </td>
                        <td>
                          <div style={{ fontWeight: 700 }}>{act.entityName}</div>
                          {act.details && (
                            <div style={{ fontSize: '0.76rem', color: 'var(--adm-ink-3)' }}>
                              {act.details}
                            </div>
                          )}
                        </td>
                        <td style={{ color: 'var(--adm-ink-2)', fontSize: '0.82rem' }}>
                          {act.userName || 'Sistem Otomasyonu'}
                        </td>
                        <td style={{ textAlign: 'right', fontSize: '0.78rem', color: 'var(--adm-ink-3)' }}>
                          {dt.toLocaleDateString('tr-TR', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}{' '}
                          ·{' '}
                          {dt.toLocaleTimeString('tr-TR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </>
      ) : (
        <section className="adm-sheet">
          <div className="adm-sheet__head">
            <div className="adm-tabs">
              <button
                type="button"
                className={`adm-tab${logType === 'error' ? ' adm-tab--active' : ''}`}
                onClick={() => setLogType('error')}
              >
                Sadece Hata Uyarıları
              </button>
              <button
                type="button"
                className={`adm-tab${logType === 'combined' ? ' adm-tab--active' : ''}`}
                onClick={() => setLogType('combined')}
              >
                Tüm Uygulama Kayıtları
              </button>
            </div>

            <div style={{ display: 'flex', gap: '0.45rem' }}>
              <button
                type="button"
                className="adm-btn adm-btn--sm"
                onClick={() => void mutate()}
                disabled={loadingSys}
              >
                <RefreshCw size={13} className={loadingSys ? 'adm-spin' : ''} />
                <span>Yenile</span>
              </button>
              <button
                type="button"
                className="adm-btn adm-btn--sm adm-btn--danger"
                onClick={() => void handleClearSysLogs()}
                disabled={loadingSys || sysLogs.length === 0}
              >
                <Trash2 size={13} />
                <span>Kayıtları Temizle</span>
              </button>
            </div>
          </div>

          <div
            style={{
              maxHeight: '62vh',
              overflowY: 'auto',
              padding: '1rem 1.25rem',
              background: 'var(--adm-surface-2)',
              fontFamily: 'var(--font-mono), monospace',
              fontSize: '0.78rem',
              lineHeight: 1.6,
            }}
          >
            {loadingSys && sysLogs.length === 0 ? (
              <div style={{ color: 'var(--adm-ink-3)' }}>Kayıtlar okunuyor...</div>
            ) : sysLogs.length === 0 ? (
              <div className="adm-empty">
                <p className="adm-empty__title">Kayıtlı sistem hatası bulunmuyor</p>
                <p className="adm-empty__sub">Uygulama sorunsuz çalışıyor.</p>
              </div>
            ) : (
              sysLogs.map((line, i) => {
                const isErr = line.includes('ERROR:');
                const isWarn = line.includes('WARN:');
                return (
                  <div
                    key={i}
                    style={{
                      padding: '4px 0',
                      borderBottom: '1px solid var(--adm-border)',
                      color: isErr
                        ? 'var(--adm-danger)'
                        : isWarn
                          ? 'var(--adm-amber)'
                          : 'var(--adm-ink-2)',
                      wordBreak: 'break-word',
                    }}
                  >
                    {line}
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}
    </div>
  );
}

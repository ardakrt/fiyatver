'use client';

import { Fragment, useMemo, useState } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  ImageOff,
  RefreshCw,
  Search,
  Server,
  X,
  XCircle,
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';

export interface BrandAuditItem {
  id: string;
  name: string;
  slug: string;
  modelCount: number;
  trimCount: number;
  optionCount: number;
  campaignCount: number;
  latestPriceDate: string | null;
  daysSinceSync: number | null;
  status: 'ok' | 'warning' | 'error';
  issues: string[];
  missingPhotoModels: Array<{ id: string; name: string }>;
  unpricedModels: Array<{ id: string; name: string }>;
}

export interface CatalogAuditData {
  totalBrands: number;
  totalModels: number;
  totalTrims: number;
  okCount: number;
  warnCount: number;
  errCount: number;
  totalMissingImages: number;
  staleBrands: number;
  brands: BrandAuditItem[];
}

interface ServerMetrics {
  cpu: { pct: number; cores: number; model: string };
  memory: { totalMb: number; usedMb: number; freeMb: number; pct: number };
  uptime: { seconds: number };
}

type AuditFilter = 'ALL' | 'issues' | 'missing-photo' | 'ok';

function formatUptime(sec: number): string {
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (d > 0) return `${d} gün ${h} saat`;
  if (h > 0) return `${h} saat ${m} dk`;
  return `${m} dakika`;
}

export default function HealthClient({ data }: { data: CatalogAuditData }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<AuditFilter>('ALL');
  const [expandedSlug, setExpandedSlug] = useState<string | null>(null);

  const { data: metrics } = useSWR<ServerMetrics>(
    '/api/server-metrics',
    async (url: string) => {
      const res = await fetch(url);
      if (!res.ok) throw new Error('Failed');
      return res.json();
    },
    { refreshInterval: 15000, revalidateOnFocus: false }
  );

  const filteredBrands = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.brands.filter((b) => {
      if (filter === 'issues' && b.status === 'ok') return false;
      if (filter === 'missing-photo' && b.missingPhotoModels.length === 0) return false;
      if (filter === 'ok' && b.status !== 'ok') return false;
      if (q && !b.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data.brands, search, filter]);

  const completenessPct =
    data.totalBrands > 0 ? Math.round((data.okCount / data.totalBrands) * 100) : 100;

  const formatFreshness = (b: BrandAuditItem) => {
    if (!b.latestPriceDate) return 'Fiyat kaydı yok';
    const dateStr = new Date(b.latestPriceDate).toLocaleDateString('tr-TR', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    if (b.daysSinceSync === 0) return `Bugün (${dateStr})`;
    if (b.daysSinceSync === 1) return `Dün (${dateStr})`;
    return `${dateStr} (${b.daysSinceSync} gün önce)`;
  };

  return (
    <div className="adm-page">
      {/* Header */}
      <header className="adm-page-head">
        <div>
          <h1 className="adm-title">Katalog &amp; Veri Kalitesi Denetimi</h1>
          <p className="adm-subtitle">
            Her markanın model bütünlüğünü, eksik araç görsellerini, fiyatsız paketleri ve son resmi liste güncelliğini tek ekranda denetleyin.
          </p>
        </div>
        <div className="adm-head-actions">
          {data.totalMissingImages > 0 && (
            <Link href="/admin/models?filter=missing-image" className="adm-btn">
              <ImageOff size={15} />
              <span>Eksik Görseller ({data.totalMissingImages})</span>
            </Link>
          )}
          <Link href="/admin/scraper" className="adm-btn adm-btn--primary">
            <RefreshCw size={15} />
            <span>Fiyat Güncellemeye Git</span>
          </Link>
        </div>
      </header>

      {/* Summary Ledger */}
      <section className="adm-ledger">
        <div className="adm-ledger__cell">
          <span className="adm-ledger__label">Eksiksiz Markalar</span>
          <strong className="adm-ledger__value" style={{ color: 'var(--adm-accent)' }}>
            {data.okCount} / {data.totalBrands} (%{completenessPct})
          </strong>
          <span className="adm-ledger__detail">
            Görseli, modeli ve güncel fiyatı tam olan markalar
          </span>
        </div>
        <div className="adm-ledger__cell">
          <span className="adm-ledger__label">İyileştirme Bekleyen Marka</span>
          <strong className="adm-ledger__value">
            {data.warnCount + data.errCount} Marka
          </strong>
          <span className="adm-ledger__detail">
            {data.warnCount} kısmi eksik · {data.errCount} kritik veri eksiği
          </span>
        </div>
        <div className="adm-ledger__cell">
          <span className="adm-ledger__label">Eksik Araç Fotoğrafı</span>
          <strong className="adm-ledger__value">{data.totalMissingImages} Model</strong>
          <span className="adm-ledger__detail">
            Stüdyo görseli tamamlanmayı bekleyen modeller
          </span>
        </div>
        <div className="adm-ledger__cell">
          <span className="adm-ledger__label">Liste Güncelliği</span>
          <strong className="adm-ledger__value">
            {data.staleBrands === 0 ? 'Güncel' : `${data.staleBrands} Marka Eski`}
          </strong>
          <span className="adm-ledger__detail">
            {data.staleBrands === 0
              ? 'Tüm markalar son 7 gün içinde kontrol edildi'
              : '7 günden eski fiyat kaydı bulunan markalar'}
          </span>
        </div>
      </section>

      {/* Filter & Search Toolbar */}
      <div className="adm-toolbar">
        <div className="adm-toolbar__group" style={{ flex: 1 }}>
          <div className="adm-search">
            <Search size={15} />
            <input
              type="text"
              placeholder="Denetlenecek markayı ara..."
              aria-label="Marka ara"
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

          <div className="adm-tabs" role="tablist" aria-label="Denetim filtresi">
            {(
              [
                { key: 'ALL', label: `Tümü (${data.totalBrands})` },
                { key: 'issues', label: `Eksik Olanlar (${data.warnCount + data.errCount})` },
                { key: 'missing-photo', label: 'Fotoğrafı Eksikler' },
                { key: 'ok', label: `Sorunsuzlar (${data.okCount})` },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={filter === t.key}
                className={`adm-tab${filter === t.key ? ' adm-tab--active' : ''}`}
                onClick={() => setFilter(t.key)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Brand Completeness Table */}
      <div className="adm-sheet adm-table-wrap">
        {filteredBrands.length === 0 ? (
          <div className="adm-empty">
            <p className="adm-empty__title">Bu filtrede marka bulunmuyor</p>
          </div>
        ) : (
          <table className="adm-table">
            <thead>
              <tr>
                <th>Marka</th>
                <th>Model / Paket / Opsiyon</th>
                <th>Son Resmi Fiyat Tarihi</th>
                <th>Kalite Durumu</th>
                <th style={{ textAlign: 'right' }}>İncele &amp; Onar</th>
              </tr>
            </thead>
            <tbody>
              {filteredBrands.map((b) => {
                const isOpen = expandedSlug === b.slug;
                const hasDetails =
                  b.missingPhotoModels.length > 0 ||
                  b.unpricedModels.length > 0 ||
                  b.issues.length > 0;

                return (
                  <Fragment key={b.id}>
                    <tr>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                          <div style={{ width: 30, height: 30, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <BrandLogo name={b.name} slug={b.slug} />
                          </div>
                          <div>
                            <div style={{ fontWeight: 700 }}>{b.name}</div>
                            {b.campaignCount > 0 && (
                              <div style={{ fontSize: '0.72rem', color: 'var(--adm-accent)', fontWeight: 600 }}>
                                {b.campaignCount} aktif kampanyalı paket
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      <td>
                        <strong>{b.modelCount}</strong> model · <strong>{b.trimCount}</strong> paket
                        {b.optionCount > 0 && (
                          <span style={{ color: 'var(--adm-ink-3)', fontSize: '0.77rem' }}>
                            {' '}
                            · {b.optionCount} opsiyon
                          </span>
                        )}
                      </td>

                      <td style={{ fontSize: '0.8rem', color: 'var(--adm-ink-2)' }}>
                        {formatFreshness(b)}
                      </td>

                      <td>
                        {b.status === 'ok' ? (
                          <span className="adm-pill adm-pill--emerald">
                            <CheckCircle2 size={12} /> Eksiksiz &amp; Güncel
                          </span>
                        ) : b.status === 'warning' ? (
                          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                            {b.issues.map((issue, idx) => (
                              <span key={idx} className="adm-pill adm-pill--amber">
                                <AlertTriangle size={11} /> {issue}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                            {b.issues.map((issue, idx) => (
                              <span key={idx} className="adm-pill adm-pill--danger">
                                <XCircle size={11} /> {issue}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>

                      <td>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.4rem' }}>
                          <Link
                            href={`/admin/models?brand=${encodeURIComponent(b.slug)}`}
                            className="adm-btn adm-btn--sm"
                          >
                            Modeller
                          </Link>
                          {hasDetails && (
                            <button
                              type="button"
                              className="adm-btn adm-btn--sm"
                              onClick={() => setExpandedSlug(isOpen ? null : b.slug)}
                            >
                              <span>Detay</span>
                              {isOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>

                    {isOpen && hasDetails && (
                      <tr>
                        <td
                          colSpan={5}
                          style={{
                            background: 'var(--adm-surface-2)',
                            padding: '0.9rem 1.25rem',
                          }}
                        >
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                            {b.missingPhotoModels.length > 0 && (
                              <div>
                                <div style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                                  Stüdyo Görseli Eksik Modeller (Tıklayarak görsel ekleyin):
                                </div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                                  {b.missingPhotoModels.map((m) => (
                                    <Link
                                      key={m.id}
                                      href={`/admin/models/${m.id}`}
                                      className="adm-btn adm-btn--sm"
                                    >
                                      <Edit3 size={12} /> {b.name} {m.name}
                                    </Link>
                                  ))}
                                </div>
                              </div>
                            )}

                            {b.unpricedModels.length > 0 && (
                              <div>
                                <div style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                                  Fiyatı Girilmemiş Modeller:
                                </div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                                  {b.unpricedModels.map((m) => (
                                    <Link
                                      key={m.id}
                                      href={`/admin/trims?q=${encodeURIComponent(`${b.name} ${m.name}`)}`}
                                      className="adm-btn adm-btn--sm"
                                    >
                                      {b.name} {m.name} — Fiyatlara Git
                                    </Link>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Quiet Server Status Footer Strip */}
      {metrics && (
        <section
          className="adm-sheet"
          style={{
            padding: '0.85rem 1.25rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.82rem' }}>
            <Server size={15} style={{ color: 'var(--adm-accent)' }} />
            <strong>Altyapı Durumu:</strong>
            <span style={{ color: 'var(--adm-ink-2)' }}>Kesintisiz Çalışıyor</span>
          </div>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', fontSize: '0.78rem', color: 'var(--adm-ink-2)' }}>
            <span>Çalışma süresi: <strong>{formatUptime(metrics.uptime.seconds)}</strong></span>
            <span>·</span>
            <span>İşlemci yükü: <strong>%{metrics.cpu.pct}</strong></span>
            <span>·</span>
            <span>Bellek kullanımı: <strong>%{metrics.memory.pct}</strong></span>
          </div>
        </section>
      )}
    </div>
  );
}

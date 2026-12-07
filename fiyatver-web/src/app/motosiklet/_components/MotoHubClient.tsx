'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowUpRight,
  Bike,
  Filter,
  Search,
  SlidersHorizontal,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import FavoriteButton from '@/components/FavoriteButton';
import {
  MOTO_LICENSE_META,
  type MotoLicenseClass,
} from '@/lib/vehicle-specs';
import type { MotoCatalogSummary, MotoModelCard } from '@/lib/motorcycles';

const FMT = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  maximumFractionDigits: 0,
});

const BODY_ORDER = [
  'Scooter',
  'Naked',
  'Supersport',
  'Touring',
  'Enduro',
  'Cruiser',
  'Commuter',
  'Cross',
  'Moped',
  'ATV',
];

const BODY_SHORT: Record<string, string> = {
  Scooter: 'Scooter',
  Naked: 'Naked',
  Supersport: 'Supersport',
  Touring: 'Touring',
  Enduro: 'Enduro',
  Cruiser: 'Cruiser',
  Commuter: 'Commuter',
  Cross: 'Cross',
  Moped: 'Moped / Cub',
  ATV: 'ATV / UTV',
};

type SortMode = 'price_asc' | 'price_desc' | 'cc_desc' | 'discount' | 'alpha';
type OtvFilter = 'ALL' | '8' | '37' | 'EV';

export default function MotoHubClient({ catalog }: { catalog: MotoCatalogSummary }) {
  const [query, setQuery] = useState('');
  const [selectedBrand, setSelectedBrand] = useState<string>('ALL');
  const [licenseFilter, setLicenseFilter] = useState<'ALL' | MotoLicenseClass>('ALL');
  const [bodyFilter, setBodyFilter] = useState<string>('ALL');
  const [otvFilter, setOtvFilter] = useState<OtvFilter>('ALL');
  const [onlyCampaign, setOnlyCampaign] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>('price_asc');
  const [visibleCount, setVisibleCount] = useState(36);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const licenseCounts = useMemo(() => {
    const counts: Record<MotoLicenseClass, number> = { B: 0, A1: 0, A2: 0, A: 0 };
    for (const m of catalog.models) {
      counts[m.licenseClass]++;
    }
    return counts;
  }, [catalog.models]);

  const bodyCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of catalog.models) {
      map.set(m.bodyType, (map.get(m.bodyType) ?? 0) + 1);
    }
    return BODY_ORDER.filter((b) => (map.get(b) ?? 0) > 0).map((b) => ({
      key: b,
      label: BODY_SHORT[b] ?? b,
      count: map.get(b) ?? 0,
    }));
  }, [catalog.models]);

  const activeBrandObj = useMemo(
    () => (selectedBrand === 'ALL' ? null : catalog.brands.find((b) => b.slug === selectedBrand) ?? null),
    [catalog.brands, selectedBrand]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    const list = catalog.models.filter((m) => {
      if (selectedBrand !== 'ALL' && m.brandSlug !== selectedBrand) return false;
      if (licenseFilter !== 'ALL' && m.licenseClass !== licenseFilter) return false;
      if (bodyFilter !== 'ALL' && m.bodyType !== bodyFilter) return false;
      if (onlyCampaign && !m.hasCampaign) return false;
      if (otvFilter === '8' && m.otvPct !== 8) return false;
      if (otvFilter === '37' && m.otvPct !== 37) return false;
      if (otvFilter === 'EV' && m.fuel !== 'Elektrik') return false;
      if (q) {
        const hay = `${m.brandName} ${m.name} ${m.bodyLabel} ${m.engineCc ?? ''}cc ${m.licenseClass}`.toLocaleLowerCase('tr-TR');
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sortMode === 'price_asc') sorted.sort((a, b) => a.minPrice - b.minPrice);
    else if (sortMode === 'price_desc') sorted.sort((a, b) => b.minPrice - a.minPrice);
    else if (sortMode === 'cc_desc') sorted.sort((a, b) => (b.engineCc ?? 0) - (a.engineCc ?? 0) || a.minPrice - b.minPrice);
    else if (sortMode === 'discount') sorted.sort((a, b) => b.discountPct - a.discountPct || a.minPrice - b.minPrice);
    else sorted.sort((a, b) => `${a.brandName} ${a.name}`.localeCompare(`${b.brandName} ${b.name}`, 'tr'));

    return sorted;
  }, [catalog.models, query, selectedBrand, licenseFilter, bodyFilter, onlyCampaign, otvFilter, sortMode]);

  const hasActiveFilters =
    query.trim().length > 0 ||
    selectedBrand !== 'ALL' ||
    licenseFilter !== 'ALL' ||
    bodyFilter !== 'ALL' ||
    otvFilter !== 'ALL' ||
    onlyCampaign;

  const resetFilters = () => {
    setQuery('');
    setSelectedBrand('ALL');
    setLicenseFilter('ALL');
    setBodyFilter('ALL');
    setOtvFilter('ALL');
    setOnlyCampaign(false);
    setVisibleCount(36);
  };

  const shown = filtered.slice(0, visibleCount);

  return (
    <main className="mt-page">
      <div className="mt-wrap">
        {/* Editorial Masthead */}
        <header className="mt-mast">
          <div className="mt-mast__left">
            <span className="mt-kicker">TÜRKİYE RESMİ MOTOSİKLET ENDEKSİ · 2026</span>
            <h1 className="mt-title">Sıfır Motosiklet Fiyat Listeleri</h1>
            <p className="mt-lead">
              {catalog.brandCount} resmi distribütörün güncel anahtar teslim liste ve kampanya fiyatları.
              Ehliyet sınıfı (B, A1, A2, A), motor hacmi (cc) ve 2026 ÖTV dilimine (%8 / %37) göre anında filtreleyin.
            </p>
          </div>
          <div className="mt-mast__right">
            <Link href="/markalar" className="mt-ghost-btn">
              <span>Otomobil Listesine Geç</span>
              <ArrowUpRight size={14} />
            </Link>
          </div>
        </header>

        {/* 4-Cell Precision Ledger */}
        <dl className="mt-ledger" aria-label="Motosiklet piyasa özeti">
          <div className="mt-ledger__cell">
            <dt>Resmi Marka</dt>
            <dd>{catalog.brandCount}</dd>
            <span>Türkiye yetkili distribütörleri</span>
          </div>
          <div className="mt-ledger__cell">
            <dt>Aktif Model</dt>
            <dd>{catalog.modelCount}</dd>
            <span>{catalog.trimCount} fiyatlı versiyon</span>
          </div>
          <div className="mt-ledger__cell">
            <dt>Giriş Fiyatı</dt>
            <dd>{catalog.minPrice > 0 ? FMT.format(catalog.minPrice) : '—'}</dd>
            <span>Ortalama {catalog.avgPrice > 0 ? FMT.format(catalog.avgPrice) : '—'}</span>
          </div>
          <div className="mt-ledger__cell">
            <dt>Kampanyalı Model</dt>
            <dd className="mt-ledger__accent">{catalog.campaignCount}</dd>
            <span>Nakit indirimli resmi liste</span>
          </div>
        </dl>

        {/* Ehliyet Sınıfı Selector */}
        <section className="mt-license-bar" aria-label="Ehliyet sınıfına göre filtrele">
          <div className="mt-section-label">
            <span>EHLİYET SINIFINA GÖRE SEÇ</span>
            <small>2026 Karayolları mevzuatı</small>
          </div>
          <div className="mt-license-grid">
            <button
              type="button"
              className={`mt-lic-btn${licenseFilter === 'ALL' ? ' mt-lic-btn--on' : ''}`}
              onClick={() => {
                setLicenseFilter('ALL');
                setVisibleCount(36);
              }}
            >
              <div className="mt-lic-btn__top">
                <strong>Tüm Sınıflar</strong>
                <span>{catalog.modelCount}</span>
              </div>
              <p>50cc’den 1800cc’ye tüm katalog</p>
            </button>
            {(['B', 'A1', 'A2', 'A'] as MotoLicenseClass[]).map((code) => {
              const meta = MOTO_LICENSE_META[code];
              return (
                <button
                  key={code}
                  type="button"
                  className={`mt-lic-btn${licenseFilter === code ? ' mt-lic-btn--on' : ''}`}
                  onClick={() => {
                    setLicenseFilter(licenseFilter === code ? 'ALL' : code);
                    setVisibleCount(36);
                  }}
                >
                  <div className="mt-lic-btn__top">
                    <strong>{meta.label}</strong>
                    <span>{licenseCounts[code]}</span>
                  </div>
                  <p>{meta.desc}</p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Official Brand Rail */}
        <section className="mt-brands" aria-label="Motosiklet markaları">
          <div className="mt-section-label">
            <span>MARKA FİLTRESİ ({catalog.brandCount})</span>
            {activeBrandObj && (
              <Link href={`/motosiklet/${activeBrandObj.slug}`} className="mt-brand-page-link">
                {activeBrandObj.name} Tam Fiyat Listesi Sayfası <ArrowUpRight size={13} />
              </Link>
            )}
          </div>
          <div className="mt-brand-strip">
            <button
              type="button"
              className={`mt-brand-pill${selectedBrand === 'ALL' ? ' mt-brand-pill--on' : ''}`}
              onClick={() => {
                setSelectedBrand('ALL');
                setVisibleCount(36);
              }}
            >
              <span>Tümü</span>
              <em>{catalog.modelCount}</em>
            </button>
            {catalog.brands.map((b) => (
              <button
                key={b.slug}
                type="button"
                className={`mt-brand-pill${selectedBrand === b.slug ? ' mt-brand-pill--on' : ''}`}
                onClick={() => {
                  setSelectedBrand(selectedBrand === b.slug ? 'ALL' : b.slug);
                  setVisibleCount(36);
                }}
              >
                <span>{b.name}</span>
                <em>{b.modelCount}</em>
              </button>
            ))}
          </div>
        </section>

        {/* Search, Body Type, ÖTV & Sort Toolbar */}
        <section className="mt-toolbar" aria-label="Detaylı arama ve sıralama">
          <div className="mt-search">
            <Search size={15} />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleCount(36);
              }}
              placeholder="Model, marka veya cc ara... (PCX, NMAX, MT-07, Duke, Dominar)"
              aria-label="Motosiklet ara"
            />
            {query && (
              <button type="button" className="mt-clear-x" onClick={() => setQuery('')} aria-label="Aramayı temizle">
                <X size={14} />
              </button>
            )}
          </div>

          <div className="mt-controls">
            <div className="mt-select-wrap">
              <Filter size={13} />
              <select
                value={bodyFilter}
                onChange={(e) => {
                  setBodyFilter(e.target.value);
                  setVisibleCount(36);
                }}
                aria-label="Motosiklet tipi"
              >
                <option value="ALL">Tüm Tipler</option>
                {bodyCounts.map((b) => (
                  <option key={b.key} value={b.key}>
                    {b.label} ({b.count})
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-select-wrap">
              <Sparkles size={13} />
              <select
                value={otvFilter}
                onChange={(e) => {
                  setOtvFilter(e.target.value as OtvFilter);
                  setVisibleCount(36);
                }}
                aria-label="ÖTV Dilimi"
              >
                <option value="ALL">Tüm ÖTV Dilimleri</option>
                <option value="8">%8 ÖTV (≤250cc)</option>
                <option value="37">%37 ÖTV (&gt;250cc)</option>
                <option value="EV">Elektrikli (%3 ÖTV)</option>
              </select>
            </div>

            <div className="mt-select-wrap">
              <SlidersHorizontal size={13} />
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                aria-label="Sıralama"
              >
                <option value="price_asc">Fiyat: En Uygun</option>
                <option value="price_desc">Fiyat: En Yüksek</option>
                <option value="cc_desc">Motor Hacmi: Yüksek CC</option>
                <option value="discount">Önce İndirimliler</option>
                <option value="alpha">Alfabetik (A–Z)</option>
              </select>
            </div>

            {catalog.campaignCount > 0 && (
              <button
                type="button"
                className={`mt-camp-toggle${onlyCampaign ? ' mt-camp-toggle--on' : ''}`}
                onClick={() => {
                  setOnlyCampaign((v) => !v);
                  setVisibleCount(36);
                }}
              >
                <Tag size={13} />
                <span>Kampanyalı ({catalog.campaignCount})</span>
              </button>
            )}
          </div>
        </section>

        {/* Result Header */}
        <div className="mt-result-bar">
          <span>
            <strong>{filtered.length}</strong> model listeleniyor
            {activeBrandObj ? ` · ${activeBrandObj.name}` : ''}
            {licenseFilter !== 'ALL' ? ` · ${MOTO_LICENSE_META[licenseFilter].label}` : ''}
          </span>
          {hasActiveFilters && (
            <button type="button" className="mt-reset-inline" onClick={resetFilters}>
              Filtreleri Temizle
            </button>
          )}
        </div>

        {/* Catalog Grid */}
        {shown.length === 0 ? (
          <div className="mt-empty">
            <Bike size={38} strokeWidth={1.3} />
            <h2>Seçili kriterlere uygun motosiklet bulunamadı</h2>
            <p>Filtreleri sıfırlayarak tüm {catalog.modelCount} resmi modeli görüntüleyebilirsiniz.</p>
            <button type="button" className="mt-primary-btn" onClick={resetFilters}>
              Tüm Modelleri Göster
            </button>
          </div>
        ) : (
          <>
            <div className="mt-grid">
              {shown.map((m, idx) => (
                <MotoCard
                  key={m.id}
                  model={m}
                  priority={idx < 6}
                  broken={Boolean(brokenImages[m.id])}
                  onBroken={() => setBrokenImages((prev) => ({ ...prev, [m.id]: true }))}
                />
              ))}
            </div>

            {visibleCount < filtered.length && (
              <div className="mt-more">
                <button
                  type="button"
                  className="mt-more-btn"
                  onClick={() => setVisibleCount((c) => c + 36)}
                >
                  Daha Fazla Model Göster ({filtered.length - visibleCount} model daha)
                </button>
              </div>
            )}
          </>
        )}

        {/* Direct Brand Index Footer for SEO */}
        <section className="mt-brand-index" aria-label="Marka fiyat listesi dizini">
          <div className="mt-section-label">
            <span>RESMİ MARKA FİYAT LİSTELERİ</span>
            <small>Her markanın tam tablo ve donanım sayfası</small>
          </div>
          <div className="mt-brand-index__grid">
            {catalog.brands.map((b) => (
              <Link key={b.slug} href={`/motosiklet/${b.slug}`} className="mt-brand-tile">
                <div>
                  <strong>{b.name}</strong>
                  <span>{b.modelCount} model · {b.trimCount} versiyon</span>
                </div>
                <div className="mt-brand-tile__right">
                  {b.minPrice ? <small>{FMT.format(b.minPrice)}’den</small> : null}
                  <ArrowUpRight size={14} />
                </div>
              </Link>
            ))}
          </div>
        </section>
      </div>

      <style jsx global>{`
        .mt-page {
          min-height: 100vh;
          padding: 6.75rem 1.25rem 5rem;
          font-variant-numeric: tabular-nums;
        }
        .mt-wrap {
          max-width: 1240px;
          margin: 0 auto;
        }
        .mt-mast {
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 1.5rem;
          flex-wrap: wrap;
          padding-bottom: 1.5rem;
          border-bottom: 1px solid var(--border-subtle);
        }
        .mt-kicker {
          display: inline-block;
          font-size: 0.72rem;
          font-weight: 700;
          letter-spacing: 0.1em;
          color: var(--fg-muted);
          margin-bottom: 0.45rem;
        }
        .mt-title {
          margin: 0;
          font-size: clamp(1.9rem, 3.4vw, 2.65rem);
          font-weight: 800;
          letter-spacing: -0.035em;
          line-height: 1.08;
          color: var(--fg-primary);
        }
        .mt-lead {
          margin: 0.6rem 0 0;
          max-width: 66ch;
          font-size: 0.94rem;
          line-height: 1.55;
          color: var(--fg-secondary);
        }
        .mt-ghost-btn {
          display: inline-flex;
          align-items: center;
          gap: 0.4rem;
          padding: 0.6rem 1rem;
          border-radius: 10px;
          border: 1px solid var(--border-subtle);
          background: var(--bg-glass);
          color: var(--fg-primary);
          font-size: 0.82rem;
          font-weight: 600;
          text-decoration: none;
          transition: border-color 0.15s;
        }
        .mt-ghost-btn:hover {
          border-color: var(--border-highlight);
        }
        .mt-ledger {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          margin: 0 0 1.75rem;
          border-bottom: 1px solid var(--border-subtle);
        }
        .mt-ledger__cell {
          padding: 1.15rem 1.25rem 1.15rem 0;
          border-right: 1px solid var(--border-subtle);
          margin-right: 1.25rem;
        }
        .mt-ledger__cell:last-child {
          border-right: none;
          margin-right: 0;
          padding-right: 0;
        }
        .mt-ledger__cell dt {
          font-size: 0.73rem;
          font-weight: 600;
          color: var(--fg-muted);
          margin-bottom: 0.25rem;
        }
        .mt-ledger__cell dd {
          margin: 0;
          font-size: 1.45rem;
          font-weight: 800;
          letter-spacing: -0.025em;
          color: var(--fg-primary);
        }
        .mt-ledger__accent {
          color: #10b981 !important;
        }
        .mt-ledger__cell span {
          display: block;
          margin-top: 0.2rem;
          font-size: 0.74rem;
          color: var(--fg-muted);
        }
        .mt-section-label {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 1rem;
          margin-bottom: 0.65rem;
        }
        .mt-section-label span {
          font-size: 0.71rem;
          font-weight: 700;
          letter-spacing: 0.08em;
          color: var(--fg-muted);
        }
        .mt-section-label small {
          font-size: 0.74rem;
          color: var(--fg-muted);
        }
        .mt-brand-page-link {
          display: inline-flex;
          align-items: center;
          gap: 0.25rem;
          font-size: 0.78rem;
          font-weight: 700;
          color: var(--fg-primary);
          text-decoration: none;
        }
        .mt-brand-page-link:hover {
          text-decoration: underline;
        }
        .mt-license-bar {
          margin-bottom: 1.5rem;
        }
        .mt-license-grid {
          display: grid;
          grid-template-columns: repeat(5, minmax(0, 1fr));
          gap: 0.6rem;
        }
        .mt-lic-btn {
          text-align: left;
          padding: 0.78rem 0.9rem;
          border-radius: 12px;
          border: 1px solid var(--border-subtle);
          background: var(--bg-glass);
          color: var(--fg-primary);
          cursor: pointer;
          transition: border-color 0.15s, background 0.15s;
        }
        .mt-lic-btn:hover {
          border-color: var(--border-highlight);
        }
        .mt-lic-btn--on {
          background: var(--fg-primary);
          color: var(--bg-void);
          border-color: var(--fg-primary);
        }
        .mt-lic-btn__top {
          display: flex;
          align-items: baseline;
          justify-content: space-between;
          gap: 0.4rem;
          margin-bottom: 0.25rem;
        }
        .mt-lic-btn__top strong {
          font-size: 0.84rem;
          font-weight: 700;
        }
        .mt-lic-btn__top span {
          font-size: 0.75rem;
          font-weight: 700;
          opacity: 0.72;
        }
        .mt-lic-btn p {
          margin: 0;
          font-size: 0.71rem;
          line-height: 1.35;
          opacity: 0.7;
        }
        .mt-brands {
          margin-bottom: 1.35rem;
        }
        .mt-brand-strip {
          display: flex;
          flex-wrap: wrap;
          gap: 0.42rem;
        }
        .mt-brand-pill {
          display: inline-flex;
          align-items: center;
          gap: 0.4rem;
          padding: 0.42rem 0.78rem;
          border-radius: 9px;
          border: 1px solid var(--border-subtle);
          background: var(--bg-glass);
          color: var(--fg-secondary);
          font-size: 0.79rem;
          font-weight: 600;
          cursor: pointer;
          transition: border-color 0.15s, background 0.15s, color 0.15s;
        }
        .mt-brand-pill:hover {
          border-color: var(--border-highlight);
          color: var(--fg-primary);
        }
        .mt-brand-pill em {
          font-style: normal;
          font-size: 0.71rem;
          opacity: 0.65;
        }
        .mt-brand-pill--on {
          background: var(--fg-primary);
          color: var(--bg-void);
          border-color: var(--fg-primary);
        }
        .mt-brand-pill--on em {
          opacity: 0.8;
        }
        .mt-toolbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 0.75rem;
          flex-wrap: wrap;
          padding: 0.85rem 0;
          border-top: 1px solid var(--border-subtle);
          border-bottom: 1px solid var(--border-subtle);
        }
        .mt-search {
          flex: 1;
          min-width: 260px;
          display: flex;
          align-items: center;
          gap: 0.55rem;
          height: 40px;
          padding: 0 0.85rem;
          border-radius: 10px;
          border: 1px solid var(--border-subtle);
          background: var(--bg-surface);
          color: var(--fg-muted);
        }
        .mt-search input {
          width: 100%;
          border: none;
          outline: none;
          background: transparent;
          color: var(--fg-primary);
          font-size: 0.84rem;
        }
        .mt-clear-x {
          border: none;
          background: transparent;
          color: var(--fg-muted);
          cursor: pointer;
          display: inline-flex;
          padding: 2px;
        }
        .mt-controls {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          flex-wrap: wrap;
        }
        .mt-select-wrap {
          display: inline-flex;
          align-items: center;
          gap: 0.35rem;
          height: 40px;
          padding: 0 0.65rem;
          border-radius: 10px;
          border: 1px solid var(--border-subtle);
          background: var(--bg-surface);
          color: var(--fg-muted);
        }
        .mt-select-wrap select {
          border: none;
          outline: none;
          background: transparent;
          color: var(--fg-primary);
          font-size: 0.8rem;
          font-weight: 600;
          cursor: pointer;
        }
        .mt-select-wrap select option {
          background: var(--bg-void);
          color: var(--fg-primary);
        }
        .mt-camp-toggle {
          display: inline-flex;
          align-items: center;
          gap: 0.35rem;
          height: 40px;
          padding: 0 0.8rem;
          border-radius: 10px;
          border: 1px solid var(--border-subtle);
          background: var(--bg-surface);
          color: var(--fg-secondary);
          font-size: 0.8rem;
          font-weight: 600;
          cursor: pointer;
        }
        .mt-camp-toggle--on {
          border-color: rgba(16, 185, 129, 0.45);
          background: rgba(16, 185, 129, 0.14);
          color: #10b981;
        }
        .mt-result-bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin: 1rem 0 1.15rem;
          font-size: 0.82rem;
          color: var(--fg-secondary);
        }
        .mt-result-bar strong {
          color: var(--fg-primary);
        }
        .mt-reset-inline {
          border: none;
          background: transparent;
          color: var(--fg-primary);
          font-size: 0.8rem;
          font-weight: 700;
          text-decoration: underline;
          cursor: pointer;
        }
        .mt-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 1rem;
        }
        .mt-card {
          display: flex;
          flex-direction: column;
          border-radius: 14px;
          border: 1px solid var(--border-subtle);
          background: var(--bg-glass);
          overflow: hidden;
          transition: border-color 0.16s, transform 0.16s;
        }
        .mt-card:hover {
          border-color: var(--border-highlight);
          transform: translateY(-2px);
        }
        .mt-card__head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 0.5rem;
          padding: 0.78rem 0.9rem 0.5rem;
        }
        .mt-card__brand-row {
          display: flex;
          align-items: center;
          gap: 0.4rem;
          min-width: 0;
        }
        .mt-card__brand {
          font-size: 0.74rem;
          font-weight: 700;
          letter-spacing: 0.03em;
          text-transform: uppercase;
          color: var(--fg-secondary);
        }
        .mt-lic-tag {
          display: inline-flex;
          align-items: center;
          padding: 1px 6px;
          border-radius: 5px;
          font-size: 0.67rem;
          font-weight: 800;
          border: 1px solid var(--border-subtle);
          color: var(--fg-primary);
          background: var(--bg-surface);
        }
        .mt-lic-tag--B {
          border-color: rgba(16, 185, 129, 0.35);
          color: #10b981;
          background: rgba(16, 185, 129, 0.1);
        }
        .mt-lic-tag--A1 {
          border-color: rgba(59, 130, 246, 0.35);
          color: #60a5fa;
          background: rgba(59, 130, 246, 0.1);
        }
        .mt-lic-tag--A2 {
          border-color: rgba(245, 158, 11, 0.35);
          color: #f59e0b;
          background: rgba(245, 158, 11, 0.1);
        }
        .mt-lic-tag--A {
          border-color: rgba(239, 68, 68, 0.35);
          color: #f87171;
          background: rgba(239, 68, 68, 0.1);
        }
        .mt-card__stage {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
          height: 176px;
          margin: 0 0.85rem;
          border-radius: 10px;
          background: #f5f6f8;
          border: 1px solid rgba(15, 23, 42, 0.06);
          overflow: hidden;
          text-decoration: none;
          color: #64748b;
        }
        [data-theme='light'] .mt-card__stage {
          background: #f3f4f6;
          border-color: rgba(15, 23, 42, 0.08);
        }
        .mt-card__disc {
          position: absolute;
          top: 8px;
          left: 8px;
          z-index: 2;
          padding: 2px 7px;
          border-radius: 6px;
          background: #059669;
          color: #fff;
          font-size: 0.69rem;
          font-weight: 800;
        }
        .mt-card__body {
          display: flex;
          flex-direction: column;
          gap: 0.35rem;
          padding: 0.85rem 0.9rem 0.95rem;
          flex: 1;
        }
        .mt-card__name {
          font-size: 1rem;
          font-weight: 800;
          letter-spacing: -0.015em;
          color: var(--fg-primary);
          text-decoration: none;
          line-height: 1.25;
        }
        .mt-card__name:hover {
          text-decoration: underline;
          text-underline-offset: 3px;
        }
        .mt-card__specs {
          font-size: 0.76rem;
          color: var(--fg-muted);
          display: flex;
          align-items: center;
          gap: 0.35rem;
          flex-wrap: wrap;
        }
        .mt-card__foot {
          margin-top: auto;
          padding-top: 0.7rem;
          border-top: 1px solid var(--border-subtle);
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 0.6rem;
        }
        .mt-card__price-box {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .mt-card__old {
          font-size: 0.74rem;
          color: var(--fg-muted);
          text-decoration: line-through;
        }
        .mt-card__price {
          font-size: 1.15rem;
          font-weight: 800;
          letter-spacing: -0.02em;
          color: var(--fg-primary);
        }
        .mt-card__cta {
          display: inline-flex;
          align-items: center;
          gap: 0.25rem;
          font-size: 0.76rem;
          font-weight: 700;
          color: var(--fg-secondary);
          text-decoration: none;
          padding: 0.35rem 0.65rem;
          border-radius: 8px;
          border: 1px solid var(--border-subtle);
          white-space: nowrap;
        }
        .mt-card__cta:hover {
          color: var(--fg-primary);
          border-color: var(--border-highlight);
        }
        .mt-more {
          display: flex;
          justify-content: center;
          margin-top: 1.75rem;
        }
        .mt-more-btn,
        .mt-primary-btn {
          padding: 0.68rem 1.35rem;
          border-radius: 10px;
          border: 1px solid var(--fg-primary);
          background: var(--fg-primary);
          color: var(--bg-void);
          font-size: 0.84rem;
          font-weight: 700;
          cursor: pointer;
        }
        .mt-empty {
          padding: 4rem 1.5rem;
          text-align: center;
          border-radius: 14px;
          border: 1px solid var(--border-subtle);
          background: var(--bg-glass);
          color: var(--fg-secondary);
        }
        .mt-empty h2 {
          margin: 0.75rem 0 0.35rem;
          font-size: 1.1rem;
          color: var(--fg-primary);
        }
        .mt-empty p {
          margin: 0 0 1rem;
          font-size: 0.86rem;
        }
        .mt-brand-index {
          margin-top: 3.25rem;
          padding-top: 2rem;
          border-top: 1px solid var(--border-subtle);
        }
        .mt-brand-index__grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 0.65rem;
        }
        .mt-brand-tile {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 0.75rem;
          padding: 0.85rem 1rem;
          border-radius: 11px;
          border: 1px solid var(--border-subtle);
          background: var(--bg-glass);
          text-decoration: none;
          color: var(--fg-primary);
          transition: border-color 0.15s;
        }
        .mt-brand-tile:hover {
          border-color: var(--border-highlight);
        }
        .mt-brand-tile strong {
          display: block;
          font-size: 0.9rem;
          font-weight: 700;
        }
        .mt-brand-tile span {
          font-size: 0.73rem;
          color: var(--fg-muted);
        }
        .mt-brand-tile__right {
          display: flex;
          align-items: center;
          gap: 0.35rem;
          color: var(--fg-secondary);
          white-space: nowrap;
        }
        .mt-brand-tile__right small {
          font-size: 0.74rem;
          font-weight: 600;
        }
        @media (max-width: 1024px) {
          .mt-license-grid {
            grid-template-columns: repeat(3, minmax(0, 1fr));
          }
          .mt-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .mt-brand-index__grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
        @media (max-width: 720px) {
          .mt-ledger {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .mt-ledger__cell {
            border-right: none;
            margin-right: 0;
            padding: 0.85rem 0.5rem 0.85rem 0;
            border-bottom: 1px solid var(--border-subtle);
          }
          .mt-license-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .mt-grid {
            grid-template-columns: 1fr;
          }
          .mt-brand-index__grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </main>
  );
}

function MotoCard({
  model,
  priority,
  broken,
  onBroken,
}: {
  model: MotoModelCard;
  priority: boolean;
  broken: boolean;
  onBroken: () => void;
}) {
  const href = `/motosiklet/${model.brandSlug}/${model.slug}`;
  const specParts = [
    model.engineCc ? `${model.engineCc} cc` : model.fuel === 'Elektrik' ? 'Elektrikli' : null,
    model.powerHp ? `${model.powerHp} BG` : null,
    model.gear,
    `%${model.otvPct} ÖTV`,
  ].filter(Boolean);

  return (
    <article className="mt-card">
      <div className="mt-card__head">
        <div className="mt-card__brand-row">
          <span className="mt-card__brand">{model.brandName}</span>
          <span className={`mt-lic-tag mt-lic-tag--${model.licenseClass}`} title={MOTO_LICENSE_META[model.licenseClass].desc}>
            {model.licenseClass}
          </span>
          <span className="mt-lic-tag">{BODY_SHORT[model.bodyType] ?? model.bodyLabel}</span>
        </div>
        <FavoriteButton modelId={model.id} />
      </div>

      <Link
        href={href}
        className="mt-card__stage"
        style={{ position: 'relative', overflow: 'hidden' }}
      >
        {model.hasCampaign && model.discountPct >= 1 && (
          <span className="mt-card__disc">-%{model.discountPct.toFixed(0)}</span>
        )}
        {model.imageUrl && !broken ? (
          <Image
            src={model.imageUrl}
            alt={`${model.brandName} ${model.name}`}
            fill
            sizes="(max-width: 720px) 100vw, (max-width: 1024px) 50vw, 380px"
            priority={priority}
            style={{ objectFit: 'contain', padding: '12px' }}
            unoptimized
            onError={onBroken}
          />
        ) : (
          <Bike size={42} strokeWidth={1.2} opacity={0.45} />
        )}
      </Link>

      <div className="mt-card__body">
        <Link href={href} className="mt-card__name">
          {model.brandName} {model.name}
        </Link>
        <div className="mt-card__specs">{specParts.join(' · ')}</div>

        <div className="mt-card__foot">
          <div className="mt-card__price-box">
            {model.campaignPrice && model.listPrice > model.campaignPrice && (
              <span className="mt-card__old">{FMT.format(model.listPrice)}</span>
            )}
            <strong className="mt-card__price">{FMT.format(model.minPrice)}</strong>
          </div>
          <Link href={href} className="mt-card__cta">
            <span>{model.trimCount > 1 ? `${model.trimCount} Versiyon` : 'İncele'}</span>
            <ArrowUpRight size={13} />
          </Link>
        </div>
      </div>
    </article>
  );
}

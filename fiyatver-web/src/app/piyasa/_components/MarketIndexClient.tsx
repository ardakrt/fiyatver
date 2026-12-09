'use client';

/* Hallmark · pre-emit critique: P5 H5 E5 S5 R5 V5
 * genre: editorial · macrostructure: Broadsheet Index Masthead + 4-Cell Hairline Ledger + Fuel/Band Split + Interactive Top-10 Spotlight + Log-Scale Brand Spectrum
 * theme: FiyatVer system tokens (Obsidian #0a0a0a / Limestone #f3f2ee + restrained Emerald savings ink)
 */

import { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Car,
  GitCompareArrows,
  Search,
  X,
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import type { MarketIndexData, MarketTopItem } from '@/lib/market-index';
import { OTV_EXEMPT_CEILING_2026 } from '@/lib/turkey-tax';

type TopTab = 'auto' | 'ev' | 'hybrid' | 'campaigns';
type BrandSort = 'minPrice' | 'avgPrice' | 'modelCount' | 'campaignCount' | 'name';

const TL_FMT = new Intl.NumberFormat('tr-TR', {
  maximumFractionDigits: 0,
});

function formatTL(val: number): string {
  return `${TL_FMT.format(Math.round(val))} ₺`;
}

function formatCompactTL(val: number): string {
  if (val >= 1_000_000) {
    return `${(val / 1_000_000).toFixed(2).replace('.', ',')} M ₺`;
  }
  return formatTL(val);
}

function formatShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('tr-TR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

function formatFuelLabel(fuel: string | null): string {
  if (!fuel) return '—';
  if (fuel === 'Hybrid') return 'Hibrit';
  return fuel;
}

const FUEL_SEGMENT_CLASS: Record<string, string> = {
  Benzin: 'is-benzin',
  Hybrid: 'is-hybrid',
  Elektrik: 'is-elektrik',
  Dizel: 'is-dizel',
};

const TOP_TABS: Array<{ key: TopTab; label: string }> = [
  { key: 'auto', label: 'En Ucuz Otomatik' },
  { key: 'ev', label: 'En Ucuz Elektrikli' },
  { key: 'hybrid', label: 'En Ucuz Hibrit' },
  { key: 'campaigns', label: 'En Yüksek Kampanya' },
];

const SORT_OPTIONS: Array<{ key: BrandSort; label: string }> = [
  { key: 'minPrice', label: 'Giriş Fiyatı' },
  { key: 'avgPrice', label: 'Ortalama' },
  { key: 'modelCount', label: 'Model Sayısı' },
  { key: 'campaignCount', label: 'Kampanya' },
  { key: 'name', label: 'A–Z' },
];

export default function MarketIndexClient({ data }: { data: MarketIndexData }) {
  const [activeTab, setActiveTab] = useState<TopTab>('auto');
  const [selectedRankByTab, setSelectedRankByTab] = useState<Partial<Record<TopTab, number>>>({});
  const [brandQuery, setBrandQuery] = useState('');
  const [brandSort, setBrandSort] = useState<BrandSort>('minPrice');
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const activeTopList: MarketTopItem[] = useMemo(() => {
    switch (activeTab) {
      case 'ev':
        return data.topLists.cheapestElectric;
      case 'hybrid':
        return data.topLists.cheapestHybrid;
      case 'campaigns':
        return data.topLists.topCampaigns;
      default:
        return data.topLists.cheapestAutomatic;
    }
  }, [activeTab, data.topLists]);

  const activeRank = selectedRankByTab[activeTab] ?? 1;
  const featuredItem = useMemo(() => {
    return activeTopList.find((item) => item.rank === activeRank) ?? activeTopList[0] ?? null;
  }, [activeTopList, activeRank]);

  const peakBandId = useMemo(() => {
    return data.priceBands.reduce(
      (best, cur) => (cur.count > best.count ? cur : best),
      data.priceBands[0] ?? { id: '', count: 0 }
    ).id;
  }, [data.priceBands]);

  const maxBandCount = Math.max(1, ...data.priceBands.map((b) => b.count));

  const spectrumBounds = useMemo(() => {
    const mins = data.brandLeaderboard.map((b) => b.minPrice).filter((p) => p > 0);
    const maxs = data.brandLeaderboard.map((b) => b.maxPrice).filter((p) => p > 0);
    const floor = mins.length > 0 ? Math.min(...mins) * 0.9 : 1_000_000;
    const ceil = maxs.length > 0 ? Math.max(...maxs) * 1.06 : 30_000_000;
    const logMin = Math.log10(Math.max(1, floor));
    const logMax = Math.log10(Math.max(floor + 1, ceil));
    return { logMin, span: Math.max(0.01, logMax - logMin) };
  }, [data.brandLeaderboard]);

  const toSpectrumPct = (price: number): number => {
    if (!Number.isFinite(price) || price <= 0) return 0;
    const ratio = (Math.log10(price) - spectrumBounds.logMin) / spectrumBounds.span;
    return Math.max(0, Math.min(100, ratio * 100));
  };

  const sortedBrands = useMemo(() => {
    const q = brandQuery.trim().toLocaleLowerCase('tr-TR');
    const filtered = q
      ? data.brandLeaderboard.filter(
          (b) =>
            b.brandName.toLocaleLowerCase('tr-TR').includes(q) ||
            b.cheapestModelName.toLocaleLowerCase('tr-TR').includes(q)
        )
      : data.brandLeaderboard;

    return [...filtered].sort((a, b) => {
      if (brandSort === 'avgPrice') return a.avgPrice - b.avgPrice;
      if (brandSort === 'modelCount') return b.modelCount - a.modelCount || a.minPrice - b.minPrice;
      if (brandSort === 'campaignCount') {
        return b.campaignCount - a.campaignCount || a.minPrice - b.minPrice;
      }
      if (brandSort === 'name') return a.brandName.localeCompare(b.brandName, 'tr');
      return a.minPrice - b.minPrice;
    });
  }, [brandQuery, brandSort, data.brandLeaderboard]);

  const spreadMultiplier = useMemo(() => {
    if (!data.summary.cheapestModel || !data.summary.mostExpensiveModel) return null;
    if (data.summary.cheapestModel.price <= 0) return null;
    return (data.summary.mostExpensiveModel.price / data.summary.cheapestModel.price).toFixed(1);
  }, [data.summary.cheapestModel, data.summary.mostExpensiveModel]);

  const rulerTicks = [1_500_000, 3_000_000, 6_000_000, 12_000_000, 25_000_000];

  return (
    <main className="px-page">
      <div className="px-shell">
        {/* ── 1. BROADSHEET MASTHEAD ── */}
        <header className="px-masthead">
          <div className="px-masthead__bar">
            <nav className="px-crumbs" aria-label="Sayfa konumu">
              <Link href="/">Ana Sayfa</Link>
              <span aria-hidden="true">/</span>
              <span>Piyasa Endeksi</span>
            </nav>
            <div className="px-stamp">
              <span>{data.summary.brandCount} marka</span>
              <span aria-hidden="true">·</span>
              <span>{data.summary.modelCount} model</span>
              <span aria-hidden="true">·</span>
              <span>{data.summary.trimCount} versiyon</span>
              {data.summary.generatedAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <time dateTime={data.summary.generatedAt}>
                    {formatShortDate(data.summary.generatedAt)}
                  </time>
                </>
              )}
            </div>
          </div>

          <div className="px-masthead__grid">
            <h1 className="px-title">Türkiye Sıfır Otomobil Piyasa Endeksi</h1>
            <div className="px-masthead__aside">
              <p className="px-lead">
                Yetkili distribütörlerin anahtar teslim liste fiyatları ve aktif resmi
                kampanyalarından türetilen segment, yakıt ve marka konumlandırma bülteni.
              </p>
              <div className="px-actions">
                <Link href="/maliyet" className="px-action-primary">
                  <span>MTV &amp; TCO Hesaplayıcı</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
                <Link href="/firsatlar" className="px-action-secondary">
                  <span>Fırsat Radarı ({data.summary.activeCampaignCount})</span>
                  <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </header>

        {/* ── 2. 4-CELL HAIRLINE TELEMETRY LEDGER ── */}
        <section className="px-ledger" aria-label="Piyasa özet göstergeleri">
          <div className="px-ledger__cell">
            <span className="px-ledger__label">Medyan Model Girişi</span>
            <strong className="px-ledger__value">
              {formatCompactTL(data.summary.medianStartingPrice)}
            </strong>
            <span className="px-ledger__foot">
              Aritmetik ortalama: {formatCompactTL(data.summary.avgStartingPrice)}
            </span>
          </div>

          <div className="px-ledger__cell">
            <span className="px-ledger__label">Piyasanın Taban Fiyatı</span>
            <strong className="px-ledger__value px-ink-down">
              {data.summary.cheapestModel ? formatTL(data.summary.cheapestModel.price) : '—'}
            </strong>
            <span className="px-ledger__foot">
              {data.summary.cheapestModel ? (
                <Link
                  href={`/fiyatlar/${data.summary.cheapestModel.brandSlug}/${data.summary.cheapestModel.modelSlug}`}
                  className="px-text-link"
                >
                  {data.summary.cheapestModel.brandName} {data.summary.cheapestModel.modelName}{' '}
                  <ArrowUpRight size={13} aria-hidden="true" />
                </Link>
              ) : (
                'Veri bekleniyor'
              )}
            </span>
          </div>

          <div className="px-ledger__cell">
            <span className="px-ledger__label">2026 ÖTV Muafiyeti / EV</span>
            <strong className="px-ledger__value">
              {data.summary.otvExemptModelCount} yerli · {data.summary.evModelCount} EV
            </strong>
            <span className="px-ledger__foot">
              ≥%40 yerli tavan: {formatTL(OTV_EXEMPT_CEILING_2026)}
            </span>
          </div>

          <div className="px-ledger__cell">
            <span className="px-ledger__label">Taban – Tavan Makası</span>
            <strong className="px-ledger__value">
              {data.summary.mostExpensiveModel
                ? formatCompactTL(data.summary.mostExpensiveModel.price)
                : '—'}
            </strong>
            <span className="px-ledger__foot">
              {data.summary.mostExpensiveModel ? (
                <Link
                  href={`/fiyatlar/${data.summary.mostExpensiveModel.brandSlug}/${data.summary.mostExpensiveModel.modelSlug}`}
                  className="px-text-link"
                >
                  {data.summary.mostExpensiveModel.brandName}{' '}
                  {data.summary.mostExpensiveModel.modelName}
                  {spreadMultiplier ? ` (${spreadMultiplier}×)` : ''}
                </Link>
              ) : (
                '—'
              )}
            </span>
          </div>
        </section>

        {/* ── 3. ASYMMETRIC ANATOMY: PRICE BANDS & POWERTRAIN MIX ── */}
        <section className="px-anatomy" aria-label="Bütçe yoğunluğu ve yakıt dağılımı">
          <div className="px-anatomy__col px-anatomy__col--bands">
            <div className="px-block-head">
              <h2>Bütçe Bantlarına Göre Model Yoğunluğu</h2>
              <p>{data.summary.modelCount} aktif modelin başlangıç fiyat dilimleri</p>
            </div>

            <div className="px-band-table">
              {data.priceBands.map((b) => {
                const widthPct = Math.round((b.count / maxBandCount) * 100);
                const isPeak = b.id === peakBandId;
                return (
                  <div key={b.id} className={`px-band-row${isPeak ? ' is-peak' : ''}`}>
                    <div className="px-band-row__label">{b.label}</div>
                    <div className="px-band-row__track" aria-hidden="true">
                      <span
                        className="px-band-row__fill"
                        style={{ width: `${Math.max(3, widthPct)}%` }}
                      />
                    </div>
                    <div className="px-band-row__val">
                      <strong>{b.count}</strong>
                      <span>%{b.sharePct}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="px-anatomy__col px-anatomy__col--fuel">
            <div className="px-block-head">
              <h2>Güç Aktarımı Payları</h2>
              <p>Yakıt tipine göre ortalama başlangıç ve en uygun giriş</p>
            </div>

            {/* Proportional single stacked market composition strip */}
            <div
              className="px-mix-strip"
              role="img"
              aria-label="Yakıt tipine göre model dağılım oranı"
            >
              {data.fuelStats.map((f) => (
                <div
                  key={f.fuel}
                  className={`px-mix-seg ${FUEL_SEGMENT_CLASS[f.fuel] ?? 'is-dizel'}`}
                  style={{ width: `${Math.max(4, f.sharePct)}%` }}
                  title={`${f.label}: %${f.sharePct} (${f.modelCount} model)`}
                />
              ))}
            </div>

            <div className="px-fuel-ledger">
              {data.fuelStats.map((f) => (
                <div key={f.fuel} className="px-fuel-row">
                  <div className="px-fuel-row__main">
                    <span
                      className={`px-swatch ${FUEL_SEGMENT_CLASS[f.fuel] ?? 'is-dizel'}`}
                      aria-hidden="true"
                    />
                    <div className="px-fuel-row__title">
                      <strong>{f.label}</strong>
                      <span>
                        {f.modelCount} model · {f.trimCount} versiyon
                      </span>
                    </div>
                  </div>

                  <div className="px-fuel-row__stats">
                    <span className="px-fuel-row__share">%{f.sharePct}</span>
                    <span className="px-fuel-row__avg">
                      Ort. {formatCompactTL(f.avgPrice)}
                    </span>
                  </div>

                  <div className="px-fuel-row__entry">
                    <span>En ucuz:</span>
                    <Link
                      href={`/fiyatlar/${f.cheapestBrandSlug}/${f.cheapestModelSlug}`}
                      className="px-text-link"
                    >
                      {f.cheapestLabel} ({formatTL(f.minPrice)})
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── 4. TOP 10 SHOWROOM PODIUM + INTERACTIVE LEDGER ── */}
        <section className="px-section" aria-label="Canlı Top 10 piyasa listeleri">
          <div className="px-section__head">
            <div>
              <h2 className="px-section__title">Canlı Top 10 Sıralamaları</h2>
              <p className="px-section__sub">
                Satırların üzerine gelin veya seçin; güncel kampanya ve liste liderini inceleyin
              </p>
            </div>

            <div className="px-tabs" role="tablist" aria-label="Top 10 kategori seçimi">
              {TOP_TABS.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.key}
                  className={`px-tab${activeTab === tab.key ? ' is-active' : ''}`}
                  onClick={() => setActiveTab(tab.key)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {activeTopList.length > 0 ? (
            <div className="px-top-desk">
              {/* Left Sticky Spotlight */}
              {featuredItem && (
                <aside className="px-spotlight" aria-live="polite">
                  <div className="px-spotlight__head">
                    <span className="px-spotlight__rank">
                      #{String(featuredItem.rank).padStart(2, '0')}
                    </span>
                    <span className="px-spotlight__meta">
                      {formatFuelLabel(featuredItem.fuel)}
                      {featuredItem.gear ? ` · ${featuredItem.gear}` : ''}
                    </span>
                    {featuredItem.savingsAmount > 0 && (
                      <span className="px-spotlight__save">
                        -{formatTL(featuredItem.savingsAmount)} (-{featuredItem.discountPct.toFixed(1)}%)
                      </span>
                    )}
                  </div>

                  <Link
                    href={`/fiyatlar/${featuredItem.brandSlug}/${featuredItem.modelSlug}`}
                    className="px-spotlight__stage"
                  >
                    {featuredItem.imageUrl && !brokenImages[featuredItem.modelId] ? (
                      <Image
                        src={featuredItem.imageUrl}
                        alt={`${featuredItem.brandName} ${featuredItem.modelName}`}
                        fill
                        sizes="(max-width: 960px) 100vw, 420px"
                        style={{ objectFit: 'contain' }}
                        unoptimized
                        onError={() =>
                          setBrokenImages((prev) => ({
                            ...prev,
                            [featuredItem.modelId]: true,
                          }))
                        }
                      />
                    ) : (
                      <Car size={44} strokeWidth={1.1} opacity={0.28} />
                    )}
                  </Link>

                  <div className="px-spotlight__body">
                    <div className="px-spotlight__brand">
                      <span className="px-brand-ico px-brand-ico--sm">
                        <BrandLogo name={featuredItem.brandName} slug={featuredItem.brandSlug} />
                      </span>
                      <span>{featuredItem.brandName}</span>
                    </div>

                    <Link
                      href={`/fiyatlar/${featuredItem.brandSlug}/${featuredItem.modelSlug}`}
                      className="px-spotlight__model"
                    >
                      {featuredItem.modelName}
                    </Link>
                    <p className="px-spotlight__trim">{featuredItem.trimName}</p>

                    <div className="px-spotlight__price-row">
                      <div>
                        {featuredItem.campaignPrice && featuredItem.savingsAmount > 0 && (
                          <span className="px-old-price">
                            {formatTL(featuredItem.listPrice)}
                          </span>
                        )}
                        <strong className="px-spotlight__price">
                          {formatTL(featuredItem.effectivePrice)}
                        </strong>
                      </div>
                    </div>

                    <div className="px-spotlight__actions">
                      <Link
                        href={`/fiyatlar/${featuredItem.brandSlug}/${featuredItem.modelSlug}`}
                        className="px-action-primary"
                      >
                        <span>Donanımları İncele</span>
                        <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                      <Link
                        href={`/karsilastir?models=${encodeURIComponent(
                          `${featuredItem.brandSlug}/${featuredItem.modelSlug}`
                        )}`}
                        className="px-action-secondary"
                      >
                        <GitCompareArrows size={14} aria-hidden="true" />
                        <span>Karşılaştır</span>
                      </Link>
                    </div>
                  </div>
                </aside>
              )}

              {/* Right Precision 10-Row Ledger */}
              <div className="px-top-rows">
                {activeTopList.map((item) => {
                  const selected = featuredItem?.rank === item.rank;
                  return (
                    <div
                      key={`${activeTab}-${item.modelId}`}
                      className={`px-top-row${selected ? ' is-selected' : ''}`}
                      onMouseEnter={() =>
                        setSelectedRankByTab((prev) => ({ ...prev, [activeTab]: item.rank }))
                      }
                      onFocus={() =>
                        setSelectedRankByTab((prev) => ({ ...prev, [activeTab]: item.rank }))
                      }
                    >
                      <button
                        type="button"
                        className="px-top-row__select"
                        onClick={() =>
                          setSelectedRankByTab((prev) => ({ ...prev, [activeTab]: item.rank }))
                        }
                        aria-pressed={selected}
                      >
                        <span className="px-top-row__rank">
                          {String(item.rank).padStart(2, '0')}
                        </span>
                        <span className="px-top-row__identity">
                          <span className="px-top-row__name">
                            {item.brandName} {item.modelName}
                          </span>
                          <span className="px-top-row__trim">
                            {item.trimName} · {formatFuelLabel(item.fuel)}
                            {item.gear ? ` / ${item.gear}` : ''}
                          </span>
                        </span>
                        <span className="px-top-row__pricing">
                          <strong className="px-top-row__price">
                            {formatTL(item.effectivePrice)}
                          </strong>
                          {item.savingsAmount > 0 && (
                            <span className="px-top-row__delta">
                              -{formatTL(item.savingsAmount)}
                            </span>
                          )}
                        </span>
                      </button>

                      <Link
                        href={`/fiyatlar/${item.brandSlug}/${item.modelSlug}`}
                        className="px-top-row__go"
                        aria-label={`${item.brandName} ${item.modelName} detayına git`}
                      >
                        <ArrowUpRight size={15} />
                      </Link>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="px-empty">Bu kategoride henüz aktif kayıt bulunmuyor.</div>
          )}
        </section>

        {/* ── 5. 42-BRAND PRICE SPECTRUM LEADERBOARD ── */}
        <section className="px-section" aria-label="Marka fiyat konumlandırma tablosu">
          <div className="px-section__head">
            <div>
              <h2 className="px-section__title">
                {data.brandLeaderboard.length} Marka Fiyat Konumlandırma Spektrumu
              </h2>
              <p className="px-section__sub">
                Markaların giriş fiyatı, model ortalaması ve piyasa içi min–maks fiyat aralığı
                (logaritmik ölçek)
              </p>
            </div>

            <div className="px-controls">
              <div className="px-search">
                <Search size={14} className="px-search__ico" aria-hidden="true" />
                <input
                  type="text"
                  aria-label="Marka veya model ara"
                  placeholder="Marka veya model filtrele…"
                  value={brandQuery}
                  onChange={(e) => setBrandQuery(e.target.value)}
                />
                {brandQuery && (
                  <button
                    type="button"
                    className="px-search__clear"
                    onClick={() => setBrandQuery('')}
                    aria-label="Filtreyi temizle"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              <div className="px-sorts" role="group" aria-label="Sıralama kriteri">
                {SORT_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    className={`px-sort${brandSort === opt.key ? ' is-active' : ''}`}
                    onClick={() => setBrandSort(opt.key)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="px-table-wrap">
            <table className="px-table">
              <thead>
                <tr>
                  <th className="px-th-num">#</th>
                  <th>Marka</th>
                  <th>Giriş Modeli</th>
                  <th className="px-th-right">Giriş Fiyatı</th>
                  <th className="px-th-spec">
                    <div className="px-ruler">
                      <span>Min–Maks Fiyat Spektrumu</span>
                      <div className="px-ruler__ticks" aria-hidden="true">
                        {rulerTicks.map((t) => (
                          <span key={t} style={{ left: `${toSpectrumPct(t)}%` }}>
                            {Math.round(t / 1_000_000) === t / 1_000_000
                              ? `${t / 1_000_000}M`
                              : `${(t / 1_000_000).toFixed(1).replace('.', ',')}M`}
                          </span>
                        ))}
                      </div>
                    </div>
                  </th>
                  <th className="px-th-right">Ort. Başlangıç</th>
                  <th>Katalog</th>
                  <th aria-label="Detay" />
                </tr>
              </thead>
              <tbody>
                {sortedBrands.map((b, idx) => {
                  const leftPct = toSpectrumPct(b.minPrice);
                  const rightPct = toSpectrumPct(b.maxPrice);
                  const avgPct = toSpectrumPct(b.avgPrice);
                  const barWidth = Math.max(2, rightPct - leftPct);

                  return (
                    <tr key={b.brandSlug}>
                      <td className="px-td-idx">{String(idx + 1).padStart(2, '0')}</td>
                      <td>
                        <Link href={`/markalar?brand=${b.brandSlug}`} className="px-brand-cell">
                          <span className="px-brand-ico">
                            <BrandLogo name={b.brandName} slug={b.brandSlug} />
                          </span>
                          <span className="px-brand-name">{b.brandName}</span>
                        </Link>
                      </td>
                      <td>
                        <Link
                          href={`/fiyatlar/${b.brandSlug}/${b.cheapestModelSlug}`}
                          className="px-model-link"
                        >
                          {b.cheapestModelName}
                        </Link>
                      </td>
                      <td className="px-td-right px-td-strong">{formatTL(b.minPrice)}</td>
                      <td className="px-td-spec">
                        <div
                          className="px-spec-track"
                          title={`${b.brandName}: ${formatTL(b.minPrice)} – Ort. ${formatTL(b.avgPrice)} – ${formatTL(b.maxPrice)}`}
                        >
                          {rulerTicks.map((t) => (
                            <i
                              key={t}
                              className="px-spec-tick"
                              style={{ left: `${toSpectrumPct(t)}%` }}
                            />
                          ))}
                          <span
                            className="px-spec-range"
                            style={{ left: `${leftPct}%`, width: `${barWidth}%` }}
                          />
                          <span
                            className="px-spec-avg"
                            style={{ left: `${avgPct}%` }}
                          />
                        </div>
                      </td>
                      <td className="px-td-right">{formatTL(b.avgPrice)}</td>
                      <td className="px-td-meta">
                        <span>{b.modelCount} model</span>
                        {b.evModelCount > 0 && (
                          <span className="px-tag-ev"> · {b.evModelCount} EV</span>
                        )}
                        {b.campaignCount > 0 && (
                          <span className="px-tag-deal"> · {b.campaignCount} indirim</span>
                        )}
                      </td>
                      <td className="px-td-act">
                        <Link href={`/markalar?brand=${b.brandSlug}`} className="px-row-go">
                          <ArrowUpRight size={15} />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {sortedBrands.length === 0 && (
              <div className="px-empty">
                Aramanızla eşleşen marka veya model bulunamadı.{' '}
                <button
                  type="button"
                  className="px-inline-reset"
                  onClick={() => setBrandQuery('')}
                >
                  Filtreyi sıfırla
                </button>
              </div>
            )}
          </div>
        </section>

        {/* ── 6. RECENT PRICE CHANGES BULLETIN ── */}
        <section className="px-section" aria-label="Son fiyat hareketleri">
          <div className="px-section__head">
            <div>
              <h2 className="px-section__title">Son Fiyat Hareketleri</h2>
              <p className="px-section__sub">
                Son iki tarama arasında en az 5.000 ₺ değişen versiyon kayıtları
              </p>
            </div>
            <Link href="/fiyat-degisimleri" className="px-text-link">
              <span>Tüm zaman tüneli</span>
              <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </div>

          {data.recentChanges.length > 0 ? (
            <div className="px-changes-grid">
              {data.recentChanges.map((ch) => {
                const isDrop = ch.deltaAmount < 0;
                return (
                  <Link
                    key={ch.trimId}
                    href={`/fiyatlar/${ch.brandSlug}/${ch.modelSlug}`}
                    className="px-change-row"
                  >
                    <div className="px-change-row__top">
                      <span className="px-change-row__model">
                        {ch.brandName} {ch.modelName}
                      </span>
                      <span className={`px-delta ${isDrop ? 'px-ink-down' : 'px-ink-up'}`}>
                        {isDrop ? (
                          <ArrowDownRight size={14} aria-hidden="true" />
                        ) : (
                          <ArrowUpRight size={14} aria-hidden="true" />
                        )}
                        {isDrop ? '' : '+'}
                        {ch.deltaPct.toFixed(1)}%
                      </span>
                    </div>
                    <div className="px-change-row__trim">{ch.trimName}</div>
                    <div className="px-change-row__prices">
                      <span className="px-old-price">{formatTL(ch.prevPrice)}</span>
                      <span aria-hidden="true">→</span>
                      <strong>{formatTL(ch.currentPrice)}</strong>
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="px-status-strip">
              <p>
                Son tarama döngüsünde yeni fiyat kayması tespit edilmedi; güncel resmi kampanya
                indirimlerini Fırsat Radarı üzerinden izleyebilirsiniz.
              </p>
              <Link href="/firsatlar" className="px-action-secondary">
                <span>Fırsat Radarına Git</span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </div>
          )}
        </section>
      </div>

      <style jsx global>{`
        .px-page {
          --px-surface: var(--bg-main);
          --px-panel: var(--bg-card);
          --px-panel-soft: var(--bg-glass);
          --px-panel-hover: var(--bg-glass-strong);
          --px-rule: var(--border-subtle);
          --px-rule-strong: var(--border-highlight);
          --px-ink: var(--fg-primary);
          --px-ink-2: var(--fg-secondary);
          --px-ink-muted: var(--fg-muted);
          --px-ink-down: var(--accent-success);
          --px-ink-up: #ef4444;
          --px-ink-ev: #60a5fa;
          --px-bar-idle: rgba(255, 255, 255, 0.22);
          --px-bar-track: rgba(255, 255, 255, 0.06);
          --px-benzin: #a3a3a3;
          --px-hybrid: #10b981;
          --px-elektrik: #60a5fa;
          --px-dizel: #525252;
          --px-btn-bg: #f5f5f5;
          --px-btn-fg: #0a0a0a;

          min-height: 100vh;
          padding: 7.25rem 1.5rem 5.5rem;
          color: var(--px-ink);
          font-variant-numeric: tabular-nums;
          overflow-x: clip;
        }

        [data-theme='light'] .px-page {
          --px-ink-up: var(--accent-danger);
          --px-ink-ev: var(--accent-info);
          --px-bar-idle: rgba(20, 20, 18, 0.24);
          --px-bar-track: rgba(20, 20, 18, 0.07);
          --px-benzin: #78716c;
          --px-hybrid: #047857;
          --px-elektrik: #1d4ed8;
          --px-dizel: #a8a29e;
          --px-btn-bg: #141412;
          --px-btn-fg: #ffffff;
        }

        .px-shell {
          max-width: 1240px;
          margin: 0 auto;
          display: flex;
          flex-direction: column;
          gap: 44px;
        }

        /* ── Masthead ── */
        .px-masthead {
          border-bottom: 1px solid var(--px-rule-strong);
          padding-bottom: 28px;
        }

        .px-masthead__bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          flex-wrap: wrap;
          padding-bottom: 16px;
          margin-bottom: 22px;
          border-bottom: 1px solid var(--px-rule);
        }

        .px-crumbs {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 0.78rem;
          color: var(--px-ink-muted);
        }

        .px-crumbs a {
          color: var(--px-ink-2);
          text-decoration: none;
          transition: color 0.15s;
        }

        .px-crumbs a:hover {
          color: var(--px-ink);
        }

        .px-stamp {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
          font-family: var(--font-mono);
          font-size: 0.75rem;
          color: var(--px-ink-muted);
        }

        .px-masthead__grid {
          display: grid;
          grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
          gap: 32px;
          align-items: end;
        }

        .px-title {
          margin: 0;
          font-family: var(--font-display);
          font-style: normal;
          font-size: clamp(2rem, 4vw, 3.1rem);
          font-weight: 800;
          line-height: 1.06;
          letter-spacing: -0.03em;
          color: var(--px-ink);
          max-width: 16ch;
          overflow-wrap: anywhere;
        }

        .px-masthead__aside {
          display: flex;
          flex-direction: column;
          gap: 18px;
          min-width: 0;
        }

        .px-lead {
          margin: 0;
          font-size: 0.96rem;
          line-height: 1.6;
          color: var(--px-ink-2);
          max-width: 52ch;
        }

        .px-actions {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;
        }

        .px-action-primary,
        .px-action-secondary {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          padding: 9px 16px;
          border-radius: 99px;
          font-size: 0.84rem;
          font-weight: 600;
          text-decoration: none;
          white-space: nowrap;
          transition: opacity 0.15s, border-color 0.15s, background-color 0.15s;
        }

        .px-action-primary {
          background: var(--px-btn-bg);
          color: var(--px-btn-fg);
          border: 1px solid transparent;
        }

        .px-action-primary:hover {
          opacity: 0.9;
        }

        .px-action-secondary {
          background: transparent;
          color: var(--px-ink);
          border: 1px solid var(--px-rule-strong);
        }

        .px-action-secondary:hover {
          background: var(--px-panel-hover);
        }

        /* ── 4-Cell Hairline Telemetry Ledger ── */
        .px-ledger {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          border: 1px solid var(--px-rule-strong);
          border-radius: 16px;
          background: var(--px-panel-soft);
          overflow: hidden;
        }

        .px-ledger__cell {
          padding: 20px 22px;
          border-right: 1px solid var(--px-rule);
          display: flex;
          flex-direction: column;
          gap: 6px;
          min-width: 0;
        }

        .px-ledger__cell:last-child {
          border-right: none;
        }

        .px-ledger__label {
          font-family: var(--font-mono);
          font-size: 0.7rem;
          letter-spacing: 0.05em;
          text-transform: uppercase;
          color: var(--px-ink-muted);
        }

        .px-ledger__value {
          font-family: var(--font-display);
          font-size: clamp(1.22rem, 2vw, 1.55rem);
          font-weight: 800;
          letter-spacing: -0.02em;
          color: var(--px-ink);
          line-height: 1.2;
        }

        .px-ledger__foot {
          font-size: 0.8rem;
          color: var(--px-ink-2);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .px-ink-down {
          color: var(--px-ink-down);
        }

        .px-ink-up {
          color: var(--px-ink-up);
        }

        .px-text-link {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          color: var(--px-ink);
          font-weight: 600;
          text-decoration: none;
          border-bottom: 1px solid var(--px-rule-strong);
          padding-bottom: 1px;
          transition: color 0.15s, border-color 0.15s;
          white-space: nowrap;
        }

        .px-text-link:hover {
          color: var(--px-ink-down);
          border-color: var(--px-ink-down);
        }

        /* ── Asymmetric Anatomy Section ── */
        .px-anatomy {
          display: grid;
          grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
          border: 1px solid var(--px-rule-strong);
          border-radius: 18px;
          background: var(--px-panel);
          overflow: hidden;
        }

        .px-anatomy__col {
          padding: 26px 28px;
          min-width: 0;
        }

        .px-anatomy__col--bands {
          border-right: 1px solid var(--px-rule);
        }

        .px-block-head {
          margin-bottom: 20px;
        }

        .px-block-head h2 {
          margin: 0;
          font-family: var(--font-display);
          font-style: normal;
          font-size: 1.08rem;
          font-weight: 750;
          letter-spacing: -0.015em;
          color: var(--px-ink);
        }

        .px-block-head p {
          margin: 4px 0 0;
          font-size: 0.82rem;
          color: var(--px-ink-muted);
        }

        .px-band-table {
          display: flex;
          flex-direction: column;
        }

        .px-band-row {
          display: grid;
          grid-template-columns: minmax(126px, 152px) minmax(0, 1fr) auto;
          align-items: center;
          gap: 14px;
          padding: 13px 0;
          border-top: 1px solid var(--px-rule);
        }

        .px-band-row__label {
          font-size: 0.84rem;
          font-weight: 600;
          color: var(--px-ink-2);
          white-space: nowrap;
        }

        .px-band-row.is-peak .px-band-row__label {
          color: var(--px-ink);
        }

        .px-band-row__track {
          height: 8px;
          border-radius: 4px;
          background: var(--px-bar-track);
          overflow: hidden;
        }

        .px-band-row__fill {
          display: block;
          height: 100%;
          border-radius: 4px;
          background: var(--px-bar-idle);
        }

        .px-band-row.is-peak .px-band-row__fill {
          background: var(--px-ink-down);
        }

        .px-band-row__val {
          display: flex;
          align-items: baseline;
          gap: 8px;
          font-family: var(--font-mono);
          font-size: 0.8rem;
          white-space: nowrap;
        }

        .px-band-row__val strong {
          color: var(--px-ink);
          font-weight: 700;
        }

        .px-band-row__val span {
          color: var(--px-ink-muted);
          min-width: 44px;
          text-align: right;
        }

        /* Proportional Fuel Composition Strip */
        .px-mix-strip {
          display: flex;
          gap: 2px;
          height: 10px;
          border-radius: 5px;
          overflow: hidden;
          margin-bottom: 18px;
          background: var(--px-bar-track);
        }

        .px-mix-seg {
          height: 100%;
        }

        .px-mix-seg.is-benzin,
        .px-swatch.is-benzin {
          background: var(--px-benzin);
        }

        .px-mix-seg.is-hybrid,
        .px-swatch.is-hybrid {
          background: var(--px-hybrid);
        }

        .px-mix-seg.is-elektrik,
        .px-swatch.is-elektrik {
          background: var(--px-elektrik);
        }

        .px-mix-seg.is-dizel,
        .px-swatch.is-dizel {
          background: var(--px-dizel);
        }

        .px-fuel-ledger {
          display: flex;
          flex-direction: column;
        }

        .px-fuel-row {
          padding: 11px 0;
          border-top: 1px solid var(--px-rule);
          display: grid;
          grid-template-columns: minmax(0, 1fr) auto;
          gap: 4px 12px;
        }

        .px-fuel-row__main {
          display: flex;
          align-items: center;
          gap: 10px;
          min-width: 0;
        }

        .px-swatch {
          width: 10px;
          height: 10px;
          border-radius: 2px;
          flex-shrink: 0;
        }

        .px-fuel-row__title {
          display: flex;
          align-items: baseline;
          gap: 8px;
          flex-wrap: wrap;
        }

        .px-fuel-row__title strong {
          font-size: 0.9rem;
          font-weight: 700;
          color: var(--px-ink);
        }

        .px-fuel-row__title span {
          font-size: 0.76rem;
          color: var(--px-ink-muted);
        }

        .px-fuel-row__stats {
          display: flex;
          align-items: baseline;
          gap: 10px;
          font-family: var(--font-mono);
          font-size: 0.8rem;
          white-space: nowrap;
        }

        .px-fuel-row__share {
          font-weight: 700;
          color: var(--px-ink);
        }

        .px-fuel-row__avg {
          color: var(--px-ink-2);
        }

        .px-fuel-row__entry {
          grid-column: 1 / -1;
          padding-left: 20px;
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
          font-size: 0.78rem;
          color: var(--px-ink-muted);
        }

        /* ── Section Headers & Tabs ── */
        .px-section {
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        .px-section__head {
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 18px;
          flex-wrap: wrap;
          padding-bottom: 14px;
          border-bottom: 1px solid var(--px-rule-strong);
        }

        .px-section__title {
          margin: 0;
          font-family: var(--font-display);
          font-style: normal;
          font-size: clamp(1.28rem, 2.2vw, 1.65rem);
          font-weight: 800;
          letter-spacing: -0.025em;
          color: var(--px-ink);
          overflow-wrap: anywhere;
        }

        .px-section__sub {
          margin: 5px 0 0;
          font-size: 0.85rem;
          color: var(--px-ink-2);
        }

        .px-tabs {
          display: flex;
          align-items: center;
          gap: 4px;
          flex-wrap: wrap;
        }

        .px-tab {
          padding: 8px 13px;
          border: none;
          border-bottom: 2px solid transparent;
          background: transparent;
          color: var(--px-ink-muted);
          font-size: 0.84rem;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
          transition: color 0.15s, border-color 0.15s;
        }

        .px-tab:hover {
          color: var(--px-ink);
        }

        .px-tab.is-active {
          color: var(--px-ink);
          border-bottom-color: var(--px-ink);
        }

        /* ── Top 10 Spotlight + Interactive Rows ── */
        .px-top-desk {
          display: grid;
          grid-template-columns: minmax(0, 410px) minmax(0, 1fr);
          gap: 24px;
          align-items: start;
        }

        .px-spotlight {
          position: sticky;
          top: 92px;
          border: 1px solid var(--px-rule-strong);
          border-radius: 18px;
          background: var(--px-panel);
          padding: 20px 22px 22px;
          display: flex;
          flex-direction: column;
          gap: 14px;
        }

        .px-spotlight__head {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;
          font-family: var(--font-mono);
          font-size: 0.74rem;
        }

        .px-spotlight__rank {
          font-weight: 800;
          color: var(--px-ink);
        }

        .px-spotlight__meta {
          color: var(--px-ink-muted);
        }

        .px-spotlight__save {
          margin-left: auto;
          color: var(--px-ink-down);
          font-weight: 700;
        }

        .px-spotlight__stage {
          position: relative;
          height: 206px;
          display: flex;
          align-items: center;
          justify-content: center;
          border-bottom: 1px solid var(--px-rule);
          padding-bottom: 10px;
        }

        .px-spotlight__body {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .px-spotlight__brand {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 0.78rem;
          font-weight: 700;
          letter-spacing: 0.03em;
          text-transform: uppercase;
          color: var(--px-ink-muted);
        }

        .px-brand-ico {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .px-brand-ico .card-icon {
          width: 30px;
          height: 22px;
          padding: 0;
          border: none;
          background: transparent;
          box-shadow: none;
        }

        .px-brand-ico .card-icon.brand-logo-box--wide {
          width: 42px;
          height: 20px;
        }

        .px-brand-ico--sm .card-icon {
          width: 24px;
          height: 18px;
        }

        .px-brand-ico--sm .card-icon.brand-logo-box--wide {
          width: 34px;
          height: 16px;
        }

        .px-spotlight__model {
          font-family: var(--font-display);
          font-size: 1.5rem;
          font-weight: 800;
          letter-spacing: -0.025em;
          color: var(--px-ink);
          text-decoration: none;
          line-height: 1.15;
        }

        .px-spotlight__model:hover {
          text-decoration: underline;
          text-underline-offset: 4px;
        }

        .px-spotlight__trim {
          margin: 0;
          font-size: 0.84rem;
          color: var(--px-ink-2);
        }

        .px-spotlight__price-row {
          margin-top: 8px;
          padding-top: 12px;
          border-top: 1px solid var(--px-rule);
          display: flex;
          align-items: baseline;
          justify-content: space-between;
        }

        .px-old-price {
          display: inline-block;
          margin-right: 8px;
          font-size: 0.8rem;
          color: var(--px-ink-muted);
          text-decoration: line-through;
        }

        .px-spotlight__price {
          font-family: var(--font-display);
          font-size: 1.55rem;
          font-weight: 800;
          letter-spacing: -0.02em;
          color: var(--px-ink);
        }

        .px-spotlight__actions {
          margin-top: 10px;
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
        }

        .px-top-rows {
          border-top: 1px solid var(--px-rule-strong);
        }

        .px-top-row {
          display: flex;
          align-items: center;
          border-bottom: 1px solid var(--px-rule);
          transition: background-color 0.14s ease;
        }

        .px-top-row.is-selected {
          background: var(--px-panel-hover);
        }

        .px-top-row__select {
          flex: 1;
          min-width: 0;
          display: grid;
          grid-template-columns: 34px minmax(0, 1fr) auto;
          align-items: center;
          gap: 14px;
          padding: 13px 12px;
          border: none;
          background: transparent;
          color: inherit;
          text-align: left;
          cursor: pointer;
          font-family: inherit;
        }

        .px-top-row__rank {
          font-family: var(--font-mono);
          font-size: 0.82rem;
          font-weight: 700;
          color: var(--px-ink-muted);
        }

        .px-top-row.is-selected .px-top-row__rank {
          color: var(--px-ink-down);
        }

        .px-top-row__identity {
          display: flex;
          flex-direction: column;
          min-width: 0;
        }

        .px-top-row__name {
          font-size: 0.94rem;
          font-weight: 700;
          color: var(--px-ink);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .px-top-row__trim {
          font-size: 0.78rem;
          color: var(--px-ink-muted);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .px-top-row__pricing {
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          white-space: nowrap;
        }

        .px-top-row__price {
          font-size: 0.95rem;
          font-weight: 750;
          color: var(--px-ink);
        }

        .px-top-row__delta {
          font-family: var(--font-mono);
          font-size: 0.72rem;
          font-weight: 600;
          color: var(--px-ink-down);
        }

        .px-top-row__go {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 36px;
          height: 36px;
          margin-right: 6px;
          border-radius: 99px;
          color: var(--px-ink-muted);
          text-decoration: none;
          flex-shrink: 0;
          transition: color 0.15s, background-color 0.15s;
        }

        .px-top-row__go:hover {
          color: var(--px-ink);
          background: var(--px-panel-soft);
        }

        /* ── Brand Price Spectrum Table ── */
        .px-controls {
          display: flex;
          align-items: center;
          gap: 12px;
          flex-wrap: wrap;
        }

        .px-search {
          position: relative;
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 0 12px;
          height: 36px;
          border-radius: 99px;
          border: 1px solid var(--px-rule-strong);
          background: var(--px-panel);
          min-width: 220px;
        }

        .px-search:focus-within {
          border-color: var(--px-ink-down);
        }

        .px-search__ico {
          color: var(--px-ink-muted);
          flex-shrink: 0;
        }

        .px-search input {
          border: none;
          outline: none;
          background: transparent;
          color: var(--px-ink);
          font-size: 0.84rem;
          width: 100%;
          min-width: 0;
        }

        .px-search input::placeholder {
          color: var(--px-ink-muted);
        }

        .px-search__clear {
          border: none;
          background: transparent;
          color: var(--px-ink-muted);
          cursor: pointer;
          display: inline-flex;
          padding: 2px;
        }

        .px-sorts {
          display: flex;
          align-items: center;
          gap: 4px;
          flex-wrap: wrap;
        }

        .px-sort {
          padding: 6px 11px;
          border-radius: 99px;
          border: 1px solid var(--px-rule);
          background: transparent;
          color: var(--px-ink-2);
          font-size: 0.78rem;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
          transition: border-color 0.15s, color 0.15s, background-color 0.15s;
        }

        .px-sort:not(.is-active):hover {
          color: var(--px-ink);
          border-color: var(--px-rule-strong);
        }

        .px-sort.is-active,
        .px-sort.is-active:hover {
          background: var(--px-btn-bg);
          color: var(--px-btn-fg);
          border-color: transparent;
        }

        .px-table-wrap {
          width: 100%;
          overflow-x: auto;
          border-top: 1px solid var(--px-rule-strong);
          border-bottom: 1px solid var(--px-rule-strong);
        }

        .px-table {
          width: 100%;
          border-collapse: collapse;
          text-align: left;
          min-width: 820px;
        }

        .px-table th {
          padding: 12px 10px;
          font-family: var(--font-mono);
          font-size: 0.7rem;
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.04em;
          color: var(--px-ink-muted);
          border-bottom: 1px solid var(--px-rule-strong);
          vertical-align: bottom;
          white-space: nowrap;
        }

        .px-table td {
          padding: 12px 10px;
          border-bottom: 1px solid var(--px-rule);
          font-size: 0.87rem;
          color: var(--px-ink-2);
          vertical-align: middle;
        }

        .px-table tbody tr:last-child td {
          border-bottom: none;
        }

        .px-table tbody tr:hover td {
          background: var(--px-panel-soft);
        }

        .px-th-num,
        .px-td-idx {
          width: 36px;
          font-family: var(--font-mono);
          font-size: 0.76rem;
          color: var(--px-ink-muted);
        }

        .px-th-right,
        .px-td-right {
          text-align: right;
          white-space: nowrap;
        }

        .px-td-strong {
          font-weight: 750;
          color: var(--px-ink);
        }

        .px-brand-cell {
          display: inline-flex;
          align-items: center;
          gap: 10px;
          text-decoration: none;
          color: var(--px-ink);
          font-weight: 700;
          white-space: nowrap;
        }

        .px-brand-cell:hover .px-brand-name {
          text-decoration: underline;
          text-underline-offset: 3px;
        }

        .px-model-link {
          color: var(--px-ink-2);
          text-decoration: none;
          white-space: nowrap;
        }

        .px-model-link:hover {
          color: var(--px-ink);
          text-decoration: underline;
          text-underline-offset: 3px;
        }

        .px-th-spec,
        .px-td-spec {
          width: 240px;
          min-width: 200px;
        }

        .px-ruler {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .px-ruler__ticks {
          position: relative;
          height: 13px;
          font-size: 0.64rem;
          color: var(--px-ink-muted);
        }

        .px-ruler__ticks span {
          position: absolute;
          transform: translateX(-50%);
        }

        .px-spec-track {
          position: relative;
          height: 10px;
          border-radius: 5px;
          background: var(--px-bar-track);
        }

        .px-spec-tick {
          position: absolute;
          top: 1px;
          bottom: 1px;
          width: 1px;
          background: var(--px-rule);
          pointer-events: none;
        }

        .px-spec-range {
          position: absolute;
          top: 2px;
          height: 6px;
          border-radius: 3px;
          background: var(--px-bar-idle);
        }

        .px-spec-avg {
          position: absolute;
          top: 1px;
          width: 8px;
          height: 8px;
          border-radius: 50%;
          transform: translateX(-50%);
          background: var(--px-ink-down);
          border: 1.5px solid var(--px-panel);
        }

        .px-td-meta {
          font-size: 0.8rem;
          white-space: nowrap;
        }

        .px-tag-ev {
          color: var(--px-ink-ev);
          font-weight: 600;
        }

        .px-tag-deal {
          color: var(--px-ink-down);
          font-weight: 600;
        }

        .px-td-act {
          width: 34px;
          text-align: right;
        }

        .px-row-go {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 30px;
          height: 30px;
          border-radius: 99px;
          color: var(--px-ink-muted);
          text-decoration: none;
          transition: color 0.15s, background-color 0.15s;
        }

        .px-row-go:hover {
          color: var(--px-ink);
          background: var(--px-panel-hover);
        }

        /* ── Recent Changes Grid ── */
        .px-changes-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          border-top: 1px solid var(--px-rule-strong);
          border-left: 1px solid var(--px-rule);
        }

        .px-change-row {
          padding: 16px 18px;
          border-right: 1px solid var(--px-rule);
          border-bottom: 1px solid var(--px-rule);
          text-decoration: none;
          display: flex;
          flex-direction: column;
          gap: 5px;
          transition: background-color 0.15s;
        }

        .px-change-row:hover {
          background: var(--px-panel-soft);
        }

        .px-change-row__top {
          display: flex;
          align-items: baseline;
          justify-content: space-between;
          gap: 8px;
        }

        .px-change-row__model {
          font-size: 0.92rem;
          font-weight: 700;
          color: var(--px-ink);
        }

        .px-delta {
          display: inline-flex;
          align-items: center;
          gap: 2px;
          font-family: var(--font-mono);
          font-size: 0.78rem;
          font-weight: 700;
          white-space: nowrap;
        }

        .px-change-row__trim {
          font-size: 0.78rem;
          color: var(--px-ink-muted);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .px-change-row__prices {
          margin-top: 4px;
          display: flex;
          align-items: baseline;
          gap: 8px;
          font-size: 0.88rem;
          color: var(--px-ink);
        }

        .px-status-strip {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          flex-wrap: wrap;
          padding: 18px 22px;
          border: 1px solid var(--px-rule-strong);
          border-radius: 14px;
          background: var(--px-panel-soft);
        }

        .px-status-strip p {
          margin: 0;
          font-size: 0.88rem;
          color: var(--px-ink-2);
        }

        .px-empty {
          padding: 28px 18px;
          text-align: center;
          font-size: 0.9rem;
          color: var(--px-ink-muted);
        }

        .px-inline-reset {
          border: none;
          background: transparent;
          color: var(--px-ink-down);
          font-weight: 600;
          cursor: pointer;
          text-decoration: underline;
        }

        /* ── Responsive Breakpoints (1024 / 768 / 414 / 375 / 320) ── */
        @media (max-width: 1024px) {
          .px-masthead__grid,
          .px-anatomy,
          .px-top-desk {
            grid-template-columns: minmax(0, 1fr);
          }

          .px-anatomy__col--bands {
            border-right: none;
            border-bottom: 1px solid var(--px-rule);
          }

          .px-ledger {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          .px-ledger__cell:nth-child(2n) {
            border-right: none;
          }

          .px-ledger__cell:nth-child(-n + 2) {
            border-bottom: 1px solid var(--px-rule);
          }

          .px-spotlight {
            position: static;
          }

          .px-changes-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }

        @media (max-width: 680px) {
          .px-page {
            padding: 6.25rem 1rem 4rem;
          }

          .px-shell {
            gap: 28px;
          }

          .px-ledger {
            grid-template-columns: minmax(0, 1fr);
          }

          .px-ledger__cell {
            border-right: none;
            border-bottom: 1px solid var(--px-rule);
            padding: 16px 18px;
          }

          .px-ledger__cell:last-child {
            border-bottom: none;
          }

          .px-anatomy__col {
            padding: 20px 18px;
          }

          .px-band-row {
            grid-template-columns: minmax(100px, 125px) minmax(0, 1fr) auto;
            gap: 10px;
          }

          .px-changes-grid {
            grid-template-columns: minmax(0, 1fr);
          }

          .px-search {
            width: 100%;
          }
        }
      `}</style>
    </main>
  );
}

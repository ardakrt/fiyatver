'use client';

/* Hallmark · pre-emit critique: P5 H5 E5 S5 R5 V5
 * genre: editorial · macrostructure: Asymmetric Search Masthead + Brand Marquee + Compact 4-Car Fırsat Desk + 4-Column Tool Index
 * theme: FiyatVer system tokens (dark obsidian / light paper + restrained emerald savings ink)
 */

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowRight,
  ArrowUpRight,
  Car,
  GitCompareArrows,
  Search,
  X,
} from 'lucide-react';
import useSWR, { preload } from 'swr';
import { BrandLogo } from '@/components/BrandLogo';
import { useSearch } from '@/hooks/useSearch';
import { BrandLogoStrip } from './BrandLogoStrip';
import type { DealItem, DealsOverview } from '@/lib/deals';
import { calculateTurkeyTaxBreakdown, OTV_EXEMPT_CEILING_2026 } from '@/lib/turkey-tax';

interface Brand {
  id: string;
  name: string;
  slug: string;
  _count?: { models: number };
}

interface SearchModelResult {
  id: string;
  type: string;
  label: string;
  sub?: string;
  href: string;
  modelName: string;
  modelSlug: string;
  brandName: string;
  brandSlug: string;
}

interface HomeClientProps {
  initialBrands: Brand[];
  totalTrims: number;
  deals: DealsOverview;
}

type HomeDealTab = 'campaigns' | 'otv' | 'budget' | 'drops';

const PRICE_FMT = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  maximumFractionDigits: 0,
});

const QUICK_BRAND_SLUGS = ['togg', 'renault', 'fiat', 'toyota', 'volkswagen', 'bmw'] as const;
const BRAND_SEARCH_KEYS: (keyof Brand)[] = ['name'];

function HighlightedText({ text, query }: { text: string; query: string }) {
  if (!query.trim()) return <>{text}</>;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));

  return (
    <>
      {parts.map((part, i) =>
        part.toLowerCase() === query.toLowerCase() ? (
          <mark key={i} className="hm-mark">
            {part}
          </mark>
        ) : (
          part
        )
      )}
    </>
  );
}

function pickDistinctTop(items: DealItem[], limit: number): Array<DealItem & { extraTrims: number }> {
  const byModel = new Map<string, DealItem & { extraTrims: number }>();
  for (const item of items) {
    const existing = byModel.get(item.modelId);
    if (!existing) {
      byModel.set(item.modelId, { ...item, extraTrims: 0 });
    } else {
      existing.extraTrims += 1;
    }
  }
  return Array.from(byModel.values()).slice(0, limit);
}

export function HomeClient({ initialBrands, totalTrims, deals }: HomeClientProps) {
  const router = useRouter();
  const [brands] = useState<Brand[]>(initialBrands);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const [searchFocused, setSearchFocused] = useState(false);
  const [dealTab, setDealTab] = useState<HomeDealTab>(
    deals.campaigns.length > 0 ? 'campaigns' : 'otv'
  );
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const brandSearch = useSearch<Brand>({
    items: brands,
    keys: BRAND_SEARCH_KEYS,
    threshold: 0.6,
    limit: 50,
    debounceMs: 0,
  });

  const prefetchCache = useRef<Set<string>>(new Set());
  const handleBrandHover = useCallback((slug: string) => {
    if (!prefetchCache.current.has(slug)) {
      prefetchCache.current.add(slug);
      void preload(`/api/models/${slug}`, (url: string) =>
        fetch(url).then((r) => r.json()).then((d) => (Array.isArray(d) ? d : [])).catch(() => [])
      );
      router.prefetch(`/markalar?brand=${encodeURIComponent(slug)}`);
    }
  }, [router]);

  const [debouncedQuery, setDebouncedQuery] = useState(() => {
    const q = brandSearch.query.trim();
    return q.length >= 2 ? q : '';
  });

  useEffect(() => {
    const trimmed = brandSearch.query.trim();
    const next = trimmed.length >= 2 ? trimmed : '';
    const tid = window.setTimeout(() => setDebouncedQuery(next), next ? 150 : 0);
    return () => window.clearTimeout(tid);
  }, [brandSearch.query]);

  const { data: searchModels, isLoading: searchModelsLoading } = useSWR(
    debouncedQuery ? `/api/search?q=${encodeURIComponent(debouncedQuery)}` : null,
    (url: string) => fetch(url).then((r) => r.json()),
    { revalidateOnFocus: false, dedupingInterval: 30_000, keepPreviousData: true }
  );

  const globalModelResults = useMemo(
    () =>
      Array.isArray(searchModels)
        ? searchModels.filter((item: SearchModelResult) => item.type === 'model')
        : [],
    [searchModels]
  );

  const globalModelLoading =
    searchModelsLoading ||
    (brandSearch.query.trim().length >= 2 && debouncedQuery !== brandSearch.query.trim());

  const filteredBrands = useMemo(
    () => brandSearch.results.map((r) => r.item),
    [brandSearch.results]
  );

  const totalModels = useMemo(
    () => brands.reduce((acc, b) => acc + (b._count?.models || 0), 0),
    [brands]
  );

  const quickBrands = useMemo(() => {
    const bySlug = new Map(brands.map((b) => [b.slug, b]));
    const picked: Brand[] = [];
    for (const s of QUICK_BRAND_SLUGS) {
      const found = bySlug.get(s);
      if (found) picked.push(found);
    }
    return picked.length >= 4 ? picked : brands.slice(0, 6);
  }, [brands]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const showSearchDropdown =
    searchFocused &&
    brandSearch.query.trim().length >= 1 &&
    (filteredBrands.length > 0 || globalModelResults.length > 0 || globalModelLoading);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandSearch.query.trim()) {
      router.push('/markalar');
      return;
    }
    router.push(`/markalar?q=${encodeURIComponent(brandSearch.query.trim())}`);
  };

  // Curated max-4 distinct models for the active tab (1 lead spotlight + 3 compact hairline rows)
  const curatedDeals = useMemo(() => {
    switch (dealTab) {
      case 'campaigns':
        return pickDistinctTop(deals.campaigns, 4);
      case 'otv':
        return pickDistinctTop(deals.otvExemptPicks, 4);
      case 'budget':
        return pickDistinctTop(deals.budgetPicks, 4);
      case 'drops':
        return pickDistinctTop(deals.priceDrops, 4);
    }
  }, [dealTab, deals]);

  const leadDeal = curatedDeals[0] ?? null;
  const sideDeals = curatedDeals.slice(1, 4);

  const leadTag =
    dealTab === 'campaigns'
      ? 'EN YÜKSEK RESMİ İNDİRİM'
      : dealTab === 'otv'
        ? 'ÖTV MUAFİYETİ BAŞLANGIÇ'
        : dealTab === 'drops'
          ? 'EN SERT FİYAT DÜŞÜŞÜ'
          : 'EN UYGUN SIFIR KİLOMETRE';

  const leadOtv = useMemo(() => {
    if (!leadDeal || dealTab !== 'otv') return null;
    return calculateTurkeyTaxBreakdown({
      grossPrice: leadDeal.effectivePrice,
      fuel: leadDeal.fuel,
      engine: leadDeal.engine,
      trimName: leadDeal.trimName,
      brandSlug: leadDeal.brandSlug,
      modelSlug: leadDeal.modelSlug,
    });
  }, [leadDeal, dealTab]);

  return (
    <div className="hm-page">
      {/* ── 1. ASYMMETRIC EDITORIAL MASTHEAD & LIVE SEARCH ── */}
      <section className="hm-hero">
        <div className="hm-inner hm-hero__grid">
          <div className="hm-hero__main">
            <h1 className="hm-title">
              Sıfır araç fiyatları ve güncel resmi fırsatlar
            </h1>
            <p className="hm-subtitle">
              Türkiye&apos;deki yetkili distribütörlerin anahtar teslim fiyat listelerini, resmi
              kampanyaları ve 2026 ÖTV/MTV maliyetlerini tek ekranda izleyin.
            </p>

            {/* Clean Architectural Search Field */}
            <div className="hm-search-wrap" ref={searchWrapRef}>
              <form className="hm-search" onSubmit={handleSearchSubmit}>
                <Search size={16} className="hm-search__ico" aria-hidden="true" />
                <input
                  type="text"
                  value={brandSearch.query}
                  onChange={(e) => brandSearch.setQuery(e.target.value)}
                  onFocus={() => setSearchFocused(true)}
                  placeholder="Marka veya model ara… (Togg, Corolla, Clio, BMW)"
                  aria-label="Marka veya model ara"
                />
                {brandSearch.query && (
                  <button
                    type="button"
                    className="hm-search__clear"
                    onClick={() => brandSearch.setQuery('')}
                    aria-label="Aramayı temizle"
                  >
                    <X size={14} />
                  </button>
                )}
                <button type="submit" className="hm-search__submit">
                  Ara
                </button>
              </form>

              {showSearchDropdown && (
                <div className="sr-dropdown hm-dropdown">
                  {filteredBrands.length > 0 && (
                    <>
                      <div className="sr-dropdown__header">Markalar</div>
                      {filteredBrands.slice(0, 5).map((brand) => (
                        <button
                          key={brand.id}
                          type="button"
                          className="sr-dropdown__item"
                          onMouseEnter={() => handleBrandHover(brand.slug)}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            router.push(`/markalar?brand=${brand.slug}`);
                            setSearchFocused(false);
                          }}
                        >
                          <BrandLogo name={brand.name} slug={brand.slug} />
                          <div className="sr-dropdown__item-info">
                            <span className="sr-dropdown__item-name">
                              <HighlightedText text={brand.name} query={brandSearch.query} />
                            </span>
                            <span className="sr-dropdown__item-meta">
                              {brand._count?.models || 0} model
                            </span>
                          </div>
                          <ArrowRight size={14} className="sr-dropdown__arrow" />
                        </button>
                      ))}
                    </>
                  )}

                  {globalModelResults.length > 0 && (
                    <>
                      <div className="sr-dropdown__header">Modeller</div>
                      {globalModelResults.slice(0, 5).map((result, i) => (
                        <button
                          key={result.id || `gm-${result.href || 'null'}-${i}`}
                          type="button"
                          className="sr-dropdown__item"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            if (result.brandSlug && result.modelSlug) {
                              router.push(`/fiyatlar/${result.brandSlug}/${result.modelSlug}`);
                            } else if (result.href) {
                              router.push(result.href);
                            }
                            setSearchFocused(false);
                          }}
                        >
                          <div className="sr-dropdown__model-icon">
                            <Car size={16} />
                          </div>
                          <div className="sr-dropdown__item-info">
                            <span className="sr-dropdown__item-name">
                              <HighlightedText
                                text={result.modelName || result.label || ''}
                                query={brandSearch.query}
                              />
                            </span>
                            <span className="sr-dropdown__item-meta">
                              {result.brandName || result.sub || ''}
                            </span>
                          </div>
                          <span className="sr-dropdown__badge">Fiyatı Gör</span>
                        </button>
                      ))}
                    </>
                  )}

                  {globalModelLoading && filteredBrands.length === 0 && (
                    <div className="sr-dropdown__loading">Aranıyor…</div>
                  )}
                </div>
              )}
            </div>

            <div className="hm-quick">
              <span className="hm-quick__label">Hızlı erişim:</span>
              {quickBrands.map((b) => (
                <Link
                  key={b.id}
                  href={`/markalar?brand=${b.slug}`}
                  className="hm-quick__link"
                  onMouseEnter={() => handleBrandHover(b.slug)}
                >
                  {b.name}
                </Link>
              ))}
              <Link href="/markalar" className="hm-quick__all">
                Tüm {brands.length} marka
                <ArrowUpRight size={12} aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Right Column: Hairline 2×2 Market Telemetry Block */}
          <aside className="hm-telemetry" aria-label="Canlı piyasa özeti">
            <dl className="hm-telemetry__grid">
              <div className="hm-telemetry__cell">
                <dt>Resmi marka</dt>
                <dd>{brands.length}</dd>
                <span className="hm-telemetry__sub">{totalModels} aktif model</span>
              </div>
              <div className="hm-telemetry__cell">
                <dt>Takip edilen donanım</dt>
                <dd>{totalTrims.toLocaleString('tr-TR')}</dd>
                <span className="hm-telemetry__sub">Günlük liste taraması</span>
              </div>
              <div className="hm-telemetry__cell">
                <dt>Aktif kampanya</dt>
                <dd>{deals.stats.campaignCount}</dd>
                <a href="#firsatlar" className="hm-telemetry__link">
                  Fırsatlara in ↓
                </a>
              </div>
              <div className="hm-telemetry__cell">
                <dt>En yüksek indirim</dt>
                <dd className="hm-telemetry__em">
                  {deals.stats.maxSavingsAmount > 0
                    ? PRICE_FMT.format(deals.stats.maxSavingsAmount)
                    : '—'}
                </dd>
                <span className="hm-telemetry__sub">
                  {deals.stats.otvExemptModelCount} ÖTV muafiyeti modeli
                </span>
              </div>
            </dl>
          </aside>
        </div>
      </section>

      {/* ── 2. 42 AUTHENTIC OEM BRAND LOGOS MARQUEE ── */}
      <div className="hm-brands-band">
        <BrandLogoStrip brands={brands} />
      </div>

      {/* ── 3. COMPACT CURATED FIRSATLAR DESK (MAX 4 CARS — ZERO PAGE BLOAT) ── */}
      <section id="firsatlar" className="hm-section" aria-label="Öne çıkan fırsatlar">
        <div className="hm-inner">
          <div className="hm-sec-head">
            <div className="hm-sec-head__left">
              <h2 className="hm-sec-title">Öne Çıkan Fırsatlar</h2>
              <div className="hm-tabs" role="tablist" aria-label="Fırsat kategorileri">
                <button
                  type="button"
                  role="tab"
                  aria-selected={dealTab === 'campaigns'}
                  className={`hm-tab${dealTab === 'campaigns' ? ' hm-tab--on' : ''}`}
                  onClick={() => setDealTab('campaigns')}
                >
                  <span>Kampanyalar</span>
                  <span className="hm-tab__cnt">{deals.campaigns.length}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={dealTab === 'otv'}
                  className={`hm-tab${dealTab === 'otv' ? ' hm-tab--on' : ''}`}
                  onClick={() => setDealTab('otv')}
                >
                  <span>ÖTV Muafiyeti</span>
                  <span className="hm-tab__cnt">{deals.otvExemptPicks.length}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={dealTab === 'budget'}
                  className={`hm-tab${dealTab === 'budget' ? ' hm-tab--on' : ''}`}
                  onClick={() => setDealTab('budget')}
                >
                  <span>En Uygun Sıfırlar</span>
                  <span className="hm-tab__cnt">{deals.budgetPicks.length}</span>
                </button>
                {deals.priceDrops.length > 0 && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={dealTab === 'drops'}
                    className={`hm-tab${dealTab === 'drops' ? ' hm-tab--on' : ''}`}
                    onClick={() => setDealTab('drops')}
                  >
                    <span>Fiyatı Düşenler</span>
                    <span className="hm-tab__cnt">{deals.priceDrops.length}</span>
                  </button>
                )}
              </div>
            </div>

            <Link href="/firsatlar" className="hm-all-link">
              <span>Tüm fırsat arşivi</span>
              <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </div>

          {dealTab === 'otv' && (
            <p className="hm-otv-caption">
              <strong>2026 kuralı:</strong> Yalnızca {PRICE_FMT.format(OTV_EXEMPT_CEILING_2026)}{' '}
              tavan fiyat altındaki ve Türkiye&apos;de en az %40 yerli katkı oranıyla üretilen
              modeller listelenir.
            </p>
          )}

          {leadDeal && (
            <div className="hm-desk">
              {/* Left: #1 Lead Deal Spotlight */}
              <article className="hm-lead-card">
                <div className="hm-lead-card__top">
                  <span className="hm-lead-card__tag">{leadTag}</span>
                  {leadDeal.savingsAmount > 0 && (
                    <span className="hm-delta">
                      -{PRICE_FMT.format(leadDeal.savingsAmount)} · %
                      {leadDeal.discountPct.toFixed(1)}
                    </span>
                  )}
                </div>

                <Link
                  href={`/fiyatlar/${leadDeal.brandSlug}/${leadDeal.modelSlug}`}
                  prefetch={true}
                  className="hm-lead-card__stage"
                  style={{ position: 'relative', overflow: 'hidden' }}
                >
                  {leadDeal.imageUrl && !brokenImages[leadDeal.modelId] ? (
                    <Image
                      src={leadDeal.imageUrl}
                      alt={`${leadDeal.brandName} ${leadDeal.modelName}`}
                      fill
                      sizes="(max-width: 900px) 100vw, 520px"
                      priority
                      style={{ objectFit: 'contain' }}
                      unoptimized
                      onError={() =>
                        setBrokenImages((prev) => ({ ...prev, [leadDeal.modelId]: true }))
                      }
                    />
                  ) : (
                    <Car size={48} strokeWidth={1} opacity={0.25} />
                  )}
                </Link>

                <div className="hm-lead-card__foot">
                  <div className="hm-lead-card__meta">
                    <span className="hm-mono-brand">
                      {leadDeal.brandName} ·{' '}
                      {[leadDeal.fuel === 'Hybrid' ? 'Hibrit' : leadDeal.fuel, leadDeal.gear]
                        .filter(Boolean)
                        .join(' / ')}
                    </span>
                    <Link
                      href={`/fiyatlar/${leadDeal.brandSlug}/${leadDeal.modelSlug}`}
                      className="hm-lead-card__model"
                    >
                      {leadDeal.modelName}
                    </Link>
                    <span className="hm-lead-card__trim">
                      {leadDeal.trimName}
                      {leadDeal.extraTrims > 0 ? ` · +${leadDeal.extraTrims} paket` : ''}
                    </span>
                  </div>

                  <div className="hm-lead-card__price-box">
                    {leadDeal.campaignPrice ? (
                      <>
                        <span className="hm-old">{PRICE_FMT.format(leadDeal.listPrice)}</span>
                        <strong className="hm-lead-card__price">
                          {PRICE_FMT.format(leadDeal.campaignPrice)}
                        </strong>
                      </>
                    ) : (
                      <strong className="hm-lead-card__price">
                        {PRICE_FMT.format(leadDeal.effectivePrice)}
                      </strong>
                    )}
                    {leadOtv?.otvExemptEstimatedPrice && (
                      <span className="hm-otv-est">
                        ÖTV&apos;siz ~{PRICE_FMT.format(leadOtv.otvExemptEstimatedPrice)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="hm-lead-card__actions">
                  <Link
                    href={`/fiyatlar/${leadDeal.brandSlug}/${leadDeal.modelSlug}`}
                    className="hm-btn-primary"
                  >
                    <span>Fiyat listesini incele</span>
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                  <Link
                    href={`/karsilastir?models=${encodeURIComponent(
                      `${leadDeal.brandSlug}/${leadDeal.modelSlug}`
                    )}`}
                    className="hm-btn-ghost"
                  >
                    <GitCompareArrows size={14} aria-hidden="true" />
                    <span>Karşılaştır</span>
                  </Link>
                </div>
              </article>

              {/* Right: 3 Compact Hairline Rows (keeps page tight & uncluttered) */}
              <div className="hm-side-list">
                {sideDeals.map((item) => {
                  const rowTax =
                    dealTab === 'otv'
                      ? calculateTurkeyTaxBreakdown({
                          grossPrice: item.effectivePrice,
                          fuel: item.fuel,
                          engine: item.engine,
                          trimName: item.trimName,
                          brandSlug: item.brandSlug,
                          modelSlug: item.modelSlug,
                        })
                      : null;

                  return (
                    <Link
                      key={`${dealTab}-${item.trimId}`}
                      href={`/fiyatlar/${item.brandSlug}/${item.modelSlug}`}
                      prefetch={true}
                      className="hm-side-row"
                    >
                      <div
                        className="hm-side-row__thumb"
                        style={{ position: 'relative', overflow: 'hidden' }}
                      >
                        {item.imageUrl && !brokenImages[item.modelId] ? (
                          <Image
                            src={item.imageUrl}
                            alt={`${item.brandName} ${item.modelName}`}
                            fill
                            sizes="116px"
                            style={{ objectFit: 'contain' }}
                            unoptimized
                            onError={() =>
                              setBrokenImages((prev) => ({ ...prev, [item.modelId]: true }))
                            }
                          />
                        ) : (
                          <Car size={28} strokeWidth={1.1} opacity={0.25} />
                        )}
                      </div>

                      <div className="hm-side-row__info">
                        <span className="hm-mono-brand">{item.brandName}</span>
                        <strong className="hm-side-row__model">{item.modelName}</strong>
                        <span className="hm-side-row__trim">
                          {item.trimName}
                          {item.extraTrims > 0 ? ` · +${item.extraTrims} paket` : ''}
                        </span>
                      </div>

                      <div className="hm-side-row__price-col">
                        {dealTab === 'otv' && rowTax?.otvExemptEstimatedPrice ? (
                          <>
                            <span className="hm-delta">
                              ÖTV&apos;siz ~{PRICE_FMT.format(rowTax.otvExemptEstimatedPrice)}
                            </span>
                            <strong className="hm-side-row__price">
                              {PRICE_FMT.format(item.effectivePrice)}
                            </strong>
                            <span className="hm-side-row__spec">
                              {[item.fuel === 'Hybrid' ? 'Hibrit' : item.fuel, item.gear]
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                          </>
                        ) : item.savingsAmount > 0 ? (
                          <>
                            <span className="hm-delta">
                              -{PRICE_FMT.format(item.savingsAmount)} · %
                              {item.discountPct.toFixed(1)}
                            </span>
                            <strong className="hm-side-row__price">
                              {PRICE_FMT.format(item.campaignPrice ?? item.effectivePrice)}
                            </strong>
                            <span className="hm-old">{PRICE_FMT.format(item.listPrice)}</span>
                          </>
                        ) : (
                          <>
                            <strong className="hm-side-row__price">
                              {PRICE_FMT.format(item.effectivePrice)}
                            </strong>
                            <span className="hm-side-row__spec">
                              {[item.fuel === 'Hybrid' ? 'Hibrit' : item.fuel, item.gear]
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                          </>
                        )}
                      </div>

                      <ArrowUpRight size={15} className="hm-side-row__arrow" aria-hidden="true" />
                    </Link>
                  );
                })}

                <Link href="/firsatlar" className="hm-side-more">
                  <span>
                    {dealTab === 'campaigns'
                      ? `Tüm ${deals.campaigns.length} kampanyalı paketi ve filtreleri aç`
                      : dealTab === 'otv'
                        ? `Tüm ${deals.otvExemptPicks.length} ÖTV muafiyeti modelini gör`
                        : dealTab === 'drops'
                          ? `Tüm ${deals.priceDrops.length} fiyat düşüşünü incele`
                          : `Tüm ${deals.budgetPicks.length} ekonomik modeli incele`}
                  </span>
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ── 4. PRECISION TOOLS INDEX (4-COLUMN HAIRLINE BAND) ── */}
      <section className="hm-tools" aria-label="Karar ve hesaplama araçları">
        <div className="hm-inner">
          <div className="hm-tools__head">
            <h2 className="hm-sec-title">Karar &amp; Hesaplama Araçları</h2>
            <Link href="/arac-oner" className="hm-all-link">
              <span>Bütçene göre araç öner</span>
              <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </div>

          <div className="hm-tools__grid">
            <Link href="/markalar" className="hm-tool">
              <div className="hm-tool__top">
                <span className="hm-tool__num">{brands.length} Marka</span>
                <ArrowUpRight size={15} className="hm-tool__ico" aria-hidden="true" />
              </div>
              <h3>Markalar Kataloğu</h3>
              <p>
                {brands.length} markanın {totalModels} modeline ait güncel resmi distribütör fiyat
                listeleri ve donanım dökümü.
              </p>
            </Link>

            <Link href="/karsilastir" className="hm-tool">
              <div className="hm-tool__top">
                <span className="hm-tool__num">3 Araç</span>
                <ArrowUpRight size={15} className="hm-tool__ico" aria-hidden="true" />
              </div>
              <h3>Araç Karşılaştır</h3>
              <p>
                En fazla 3 aracı yan yana fiyat farkı, motor/vites, 2026 MTV ve 3 yıllık sahip olma
                maliyetiyle kıyaslayın.
              </p>
            </Link>

            <Link href="/maliyet" className="hm-tool">
              <div className="hm-tool__top">
                <span className="hm-tool__num">2026 Tarife</span>
                <ArrowUpRight size={15} className="hm-tool__ico" aria-hidden="true" />
              </div>
              <h3>2026 MTV &amp; TCO Hesabı</h3>
              <p>
                Elektrikli vs. benzinli/hibrit araçların 5 yıllık yakıt, şarj, bakım ve vergi
                amortisman hesabı.
              </p>
            </Link>

            <Link href="/piyasa" className="hm-tool">
              <div className="hm-tool__top">
                <span className="hm-tool__num">Top 10</span>
                <ArrowUpRight size={15} className="hm-tool__ico" aria-hidden="true" />
              </div>
              <h3>Piyasa Endeksi &amp; Raporlar</h3>
              <p>
                Türkiye sıfır km fiyat ortalamaları, yakıt payları, en ucuz otomatik/EV listeleri ve
                marka sıralaması.
              </p>
            </Link>
          </div>
        </div>
      </section>

      <style jsx global>{`
        .hm-page {
          --hm-em: #34d399;
          --hm-rule: rgba(255, 255, 255, 0.08);
          --hm-rule-strong: rgba(255, 255, 255, 0.18);
          --hm-surface: #101011;
          --hm-surface-hover: #141416;
          --hm-ink-2: #a3a3a3;
          --hm-ink-3: #7d7d7d;

          min-height: 100vh;
          overflow-x: clip;
        }

        [data-theme='light'] .hm-page {
          --hm-em: #047857;
          --hm-rule: rgba(24, 24, 21, 0.11);
          --hm-rule-strong: rgba(24, 24, 21, 0.22);
          --hm-surface: #ffffff;
          --hm-surface-hover: #f8f7f4;
          --hm-ink-2: #474641;
          --hm-ink-3: #6b6962;
        }

        [data-theme='light'] .hm-search {
          box-shadow: var(--shadow-md);
        }

        [data-theme='light'] .hm-lead-card,
        [data-theme='light'] .hm-side-list {
          box-shadow: var(--shadow-md);
        }

        [data-theme='light'] .hm-lead-card__stage {
          background: radial-gradient(ellipse 76% 58% at 50% 64%, #f1efe9 0%, transparent 74%);
          border-radius: 12px;
        }

        [data-theme='light'] .hm-side-row__thumb {
          background: radial-gradient(ellipse 84% 66% at 50% 64%, #f1efe9 0%, transparent 76%);
          border-radius: 8px;
        }

        [data-theme='light'] .hm-btn-ghost {
          background: #f8f7f4;
          border-color: rgba(24, 24, 21, 0.14);
        }

        [data-theme='light'] .hm-btn-ghost:hover {
          background: #eae8e1;
          border-color: rgba(24, 24, 21, 0.26);
        }

        [data-theme='light'] .hm-tool:hover {
          background: #ffffff;
          box-shadow: var(--shadow-md);
        }

        .hm-inner {
          max-width: 1200px;
          margin: 0 auto;
          padding: 0 1.5rem;
        }

        .hm-mark {
          background: rgba(16, 185, 129, 0.22);
          color: inherit;
          border-radius: 2px;
          padding: 0 2px;
        }

        /* ── 1. Hero Masthead ── */
        .hm-hero {
          padding: 7.75rem 0 3.25rem;
        }

        .hm-hero__grid {
          display: grid;
          grid-template-columns: minmax(0, 1.35fr) minmax(0, 0.85fr);
          gap: 2.5rem 3.5rem;
          align-items: end;
        }

        .hm-hero__main {
          min-width: 0;
        }

        .hm-title {
          font-family: var(--font-display);
          font-size: clamp(2.2rem, 4.4vw, 3.45rem);
          font-weight: 800;
          font-style: normal;
          letter-spacing: -0.035em;
          line-height: 1.05;
          color: var(--fg-primary);
          max-width: 16ch;
          overflow-wrap: anywhere;
        }

        .hm-subtitle {
          margin-top: 1rem;
          max-width: 54ch;
          font-size: 0.98rem;
          line-height: 1.6;
          color: var(--hm-ink-2);
        }

        .hm-search-wrap {
          position: relative;
          margin-top: 1.75rem;
          max-width: 580px;
        }

        .hm-search {
          display: flex;
          align-items: center;
          gap: 0.65rem;
          height: 50px;
          padding: 0 0.45rem 0 1rem;
          border-radius: 12px;
          border: 1px solid var(--hm-rule-strong);
          background: var(--hm-surface);
          transition: border-color 0.16s ease;
        }

        .hm-search:focus-within {
          border-color: var(--fg-primary);
        }

        .hm-search__ico {
          color: var(--hm-ink-3);
          flex-shrink: 0;
        }

        .hm-search input {
          flex: 1;
          min-width: 0;
          height: 100%;
          border: none;
          outline: none;
          background: transparent;
          color: var(--fg-primary);
          font-family: var(--font-body);
          font-size: 0.92rem;
        }

        .hm-search input::placeholder {
          color: var(--hm-ink-3);
        }

        .hm-search__clear {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 28px;
          height: 28px;
          border: none;
          background: transparent;
          color: var(--hm-ink-2);
          cursor: pointer;
        }

        .hm-search__submit {
          height: 36px;
          padding: 0 1.15rem;
          border-radius: 8px;
          border: none;
          background: var(--fg-primary);
          color: var(--bg-main);
          font-family: var(--font-body);
          font-size: 0.84rem;
          font-weight: 700;
          white-space: nowrap;
          cursor: pointer;
          transition: opacity 0.15s ease;
        }

        .hm-search__submit:hover {
          opacity: 0.88;
        }

        .hm-dropdown {
          background: var(--sr-dropdown-bg, #131313) !important;
          opacity: 1 !important;
        }

        .hm-quick {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 0.45rem 0.85rem;
          margin-top: 0.95rem;
          font-size: 0.8rem;
        }

        .hm-quick__label {
          color: var(--hm-ink-3);
        }

        .hm-quick__link {
          color: var(--hm-ink-2);
          text-decoration: none;
          font-weight: 500;
          white-space: nowrap;
          transition: color 0.15s ease;
        }

        .hm-quick__link:hover {
          color: var(--fg-primary);
        }

        .hm-quick__all {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          color: var(--hm-em);
          font-weight: 650;
          white-space: nowrap;
          text-decoration: none;
        }

        /* Right Hairline 2×2 Telemetry */
        .hm-telemetry {
          min-width: 0;
        }

        .hm-telemetry__grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          border-top: 1px solid var(--hm-rule);
          border-bottom: 1px solid var(--hm-rule);
        }

        .hm-telemetry__cell {
          padding: 1.15rem 1.1rem;
          display: flex;
          flex-direction: column;
          gap: 0.25rem;
          min-width: 0;
        }

        .hm-telemetry__cell:nth-child(odd) {
          padding-left: 0;
        }

        .hm-telemetry__cell:nth-child(even) {
          border-left: 1px solid var(--hm-rule);
          padding-right: 0;
        }

        .hm-telemetry__cell:nth-child(n + 3) {
          border-top: 1px solid var(--hm-rule);
        }

        .hm-telemetry__cell dt {
          font-size: 0.74rem;
          font-weight: 500;
          color: var(--hm-ink-3);
        }

        .hm-telemetry__cell dd {
          font-family: var(--font-mono);
          font-size: 1.38rem;
          font-weight: 750;
          font-variant-numeric: tabular-nums;
          letter-spacing: -0.025em;
          color: var(--fg-primary);
          line-height: 1.15;
        }

        .hm-telemetry__em {
          color: var(--hm-em) !important;
        }

        .hm-telemetry__sub {
          font-size: 0.74rem;
          color: var(--hm-ink-3);
        }

        .hm-telemetry__link {
          font-size: 0.74rem;
          font-weight: 600;
          color: var(--hm-em);
          text-decoration: none;
          width: fit-content;
        }

        .hm-telemetry__link:hover {
          text-decoration: underline;
          text-underline-offset: 3px;
        }

        /* ── 2. Brand Marquee Band ── */
        .hm-brands-band {
          border-top: 1px solid var(--hm-rule);
          border-bottom: 1px solid var(--hm-rule);
          padding: 0.5rem 0;
        }

        .hm-brands-band .lp-brand-strip {
          max-width: 1200px;
          margin: 0 auto;
          padding: 1.25rem 1.5rem;
        }

        .hm-brands-band .lp-brand-strip__label {
          display: none;
        }

        .hm-brands-band .logoloop--fade::before,
        .hm-brands-band .logoloop--fade::after {
          display: none;
        }

        .hm-brands-band .logoloop {
          -webkit-mask-image: linear-gradient(
            to right,
            transparent 0%,
            #000 3.5%,
            #000 96.5%,
            transparent 100%
          );
          mask-image: linear-gradient(
            to right,
            transparent 0%,
            #000 3.5%,
            #000 96.5%,
            transparent 100%
          );
        }

        /* ── 3. Compact Curated Fırsatlar Desk ── */
        .hm-section {
          padding: 3.75rem 0 2.5rem;
        }

        .hm-sec-head {
          display: flex;
          flex-wrap: wrap;
          align-items: flex-end;
          justify-content: space-between;
          gap: 1rem 2rem;
          border-bottom: 1px solid var(--hm-rule);
          padding-bottom: 0;
          margin-bottom: 1.5rem;
        }

        .hm-sec-head__left {
          display: flex;
          flex-wrap: wrap;
          align-items: baseline;
          gap: 0.75rem 2.25rem;
          min-width: 0;
        }

        .hm-sec-title {
          font-family: var(--font-display);
          font-size: clamp(1.35rem, 2.2vw, 1.7rem);
          font-weight: 800;
          font-style: normal;
          letter-spacing: -0.025em;
          color: var(--fg-primary);
          padding-bottom: 0.8rem;
          white-space: nowrap;
        }

        .hm-tabs {
          display: flex;
          align-items: center;
          gap: 1.35rem;
          overflow-x: auto;
          scrollbar-width: none;
        }

        .hm-tabs::-webkit-scrollbar {
          display: none;
        }

        .hm-tab {
          position: relative;
          display: inline-flex;
          align-items: center;
          gap: 0.42rem;
          padding: 0.35rem 0 0.85rem;
          border: none;
          background: transparent;
          color: var(--hm-ink-2);
          font-family: var(--font-body);
          font-size: 0.86rem;
          font-weight: 550;
          white-space: nowrap;
          cursor: pointer;
          transition: color 0.15s ease;
        }

        .hm-tab:hover {
          color: var(--fg-primary);
        }

        .hm-tab--on {
          color: var(--fg-primary);
          font-weight: 700;
        }

        .hm-tab--on::after {
          content: '';
          position: absolute;
          left: 0;
          right: 0;
          bottom: -1px;
          height: 2px;
          background: var(--fg-primary);
        }

        .hm-tab__cnt {
          font-family: var(--font-mono);
          font-size: 0.72rem;
          font-weight: 600;
          font-variant-numeric: tabular-nums;
          color: var(--hm-ink-3);
        }

        .hm-tab--on .hm-tab__cnt {
          color: var(--fg-primary);
        }

        .hm-all-link {
          display: inline-flex;
          align-items: center;
          gap: 0.3rem;
          padding-bottom: 0.85rem;
          font-size: 0.82rem;
          font-weight: 650;
          color: var(--hm-em);
          white-space: nowrap;
          text-decoration: none;
        }

        .hm-all-link:hover {
          text-decoration: underline;
          text-underline-offset: 3px;
        }

        .hm-otv-caption {
          margin: -0.65rem 0 1.25rem;
          font-size: 0.8rem;
          color: var(--hm-ink-2);
          line-height: 1.5;
        }

        .hm-otv-caption strong {
          color: var(--fg-primary);
        }

        /* 2-Column Balanced 4-Car Desk */
        .hm-desk {
          display: grid;
          grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
          gap: 1.25rem;
          align-items: stretch;
        }

        .hm-lead-card {
          display: flex;
          flex-direction: column;
          padding: 1.5rem 1.65rem;
          border-radius: 14px;
          border: 1px solid var(--hm-rule);
          background: var(--hm-surface);
          min-width: 0;
        }

        .hm-lead-card__top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 0.75rem;
        }

        .hm-lead-card__tag {
          font-family: var(--font-mono);
          font-size: 0.7rem;
          font-weight: 700;
          letter-spacing: 0.08em;
          color: var(--hm-ink-3);
        }

        .hm-delta {
          font-family: var(--font-mono);
          font-size: 0.76rem;
          font-weight: 700;
          font-variant-numeric: tabular-nums;
          color: var(--hm-em);
          white-space: nowrap;
        }

        .hm-lead-card__stage {
          position: relative;
          height: 205px;
          margin: 0.9rem 0 1rem;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .hm-lead-card__stage img {
          transition: transform 0.32s cubic-bezier(0.16, 1, 0.3, 1);
        }

        .hm-lead-card__stage:hover img {
          transform: scale(1.03);
        }

        .hm-lead-card__foot {
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 1rem;
          padding-top: 1rem;
          border-top: 1px solid var(--hm-rule);
        }

        .hm-lead-card__meta {
          display: flex;
          flex-direction: column;
          min-width: 0;
        }

        .hm-mono-brand {
          font-family: var(--font-mono);
          font-size: 0.7rem;
          font-weight: 700;
          letter-spacing: 0.07em;
          text-transform: uppercase;
          color: var(--hm-ink-3);
        }

        .hm-lead-card__model {
          margin-top: 0.18rem;
          font-family: var(--font-display);
          font-size: 1.45rem;
          font-weight: 800;
          letter-spacing: -0.02em;
          color: var(--fg-primary);
          text-decoration: none;
          line-height: 1.15;
        }

        .hm-lead-card__model:hover {
          text-decoration: underline;
          text-underline-offset: 3px;
        }

        .hm-lead-card__trim {
          margin-top: 0.2rem;
          font-size: 0.82rem;
          color: var(--hm-ink-2);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .hm-lead-card__price-box {
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          text-align: right;
          flex-shrink: 0;
        }

        .hm-old {
          font-family: var(--font-mono);
          font-size: 0.73rem;
          font-variant-numeric: tabular-nums;
          color: var(--hm-ink-3);
          text-decoration: line-through;
        }

        .hm-lead-card__price {
          font-family: var(--font-display);
          font-size: 1.45rem;
          font-weight: 800;
          font-variant-numeric: tabular-nums;
          letter-spacing: -0.02em;
          color: var(--fg-primary);
          line-height: 1.15;
        }

        .hm-otv-est {
          margin-top: 2px;
          font-family: var(--font-mono);
          font-size: 0.74rem;
          font-weight: 700;
          color: var(--hm-em);
        }

        .hm-lead-card__actions {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 0.55rem;
          margin-top: 1.15rem;
        }

        .hm-btn-primary {
          display: inline-flex;
          align-items: center;
          gap: 0.45rem;
          padding: 0.62rem 1.05rem;
          border-radius: 9px;
          background: var(--fg-primary);
          color: var(--bg-main);
          font-size: 0.82rem;
          font-weight: 700;
          white-space: nowrap;
          text-decoration: none;
          transition: opacity 0.15s ease;
        }

        .hm-btn-primary:hover {
          opacity: 0.88;
        }

        .hm-btn-ghost {
          display: inline-flex;
          align-items: center;
          gap: 0.4rem;
          padding: 0.6rem 0.92rem;
          border-radius: 9px;
          border: 1px solid var(--hm-rule);
          color: var(--fg-primary);
          font-size: 0.82rem;
          font-weight: 600;
          white-space: nowrap;
          text-decoration: none;
          transition: border-color 0.15s ease, background 0.15s ease;
        }

        .hm-btn-ghost:hover {
          border-color: var(--hm-rule-strong);
          background: var(--hm-surface-hover);
        }

        /* Right Side: 3 Compact Hairline Rows */
        .hm-side-list {
          display: flex;
          flex-direction: column;
          border-radius: 14px;
          border: 1px solid var(--hm-rule);
          background: var(--hm-surface);
          overflow: hidden;
          min-width: 0;
        }

        .hm-side-row {
          display: grid;
          grid-template-columns: 108px minmax(0, 1fr) auto 16px;
          gap: 0.95rem;
          align-items: center;
          padding: 1rem 1.2rem;
          border-bottom: 1px solid var(--hm-rule);
          text-decoration: none;
          flex: 1;
          transition: background 0.15s ease;
        }

        .hm-side-row:hover {
          background: var(--hm-surface-hover);
        }

        .hm-side-row__thumb {
          position: relative;
          width: 108px;
          height: 62px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .hm-side-row__info {
          display: flex;
          flex-direction: column;
          min-width: 0;
        }

        .hm-side-row__model {
          font-family: var(--font-display);
          font-size: 1.02rem;
          font-weight: 750;
          color: var(--fg-primary);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          margin-top: 1px;
        }

        .hm-side-row__trim {
          font-size: 0.78rem;
          color: var(--hm-ink-2);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          margin-top: 2px;
        }

        .hm-side-row__price-col {
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          text-align: right;
          gap: 1px;
          flex-shrink: 0;
        }

        .hm-side-row__price {
          font-family: var(--font-mono);
          font-size: 0.96rem;
          font-weight: 750;
          font-variant-numeric: tabular-nums;
          color: var(--fg-primary);
          white-space: nowrap;
        }

        .hm-side-row__spec {
          font-size: 0.72rem;
          color: var(--hm-ink-3);
          white-space: nowrap;
        }

        .hm-side-row__arrow {
          color: var(--hm-ink-3);
          transition: color 0.15s ease, transform 0.15s ease;
        }

        .hm-side-row:hover .hm-side-row__arrow {
          color: var(--fg-primary);
          transform: translate(2px, -2px);
        }

        .hm-side-more {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 0.75rem;
          padding: 0.9rem 1.2rem;
          font-size: 0.82rem;
          font-weight: 650;
          color: var(--fg-primary);
          text-decoration: none;
          transition: background 0.15s ease, color 0.15s ease;
        }

        .hm-side-more:hover {
          background: var(--hm-surface-hover);
          color: var(--hm-em);
        }

        /* ── 4. 4-Column Hairline Tools Index ── */
        .hm-tools {
          padding: 2.25rem 0 5rem;
        }

        .hm-tools__head {
          display: flex;
          flex-wrap: wrap;
          align-items: baseline;
          justify-content: space-between;
          gap: 1rem;
          margin-bottom: 0.5rem;
        }

        .hm-tools__grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          border-top: 1px solid var(--hm-rule);
          border-bottom: 1px solid var(--hm-rule);
        }

        .hm-tool {
          display: flex;
          flex-direction: column;
          padding: 1.5rem 1.35rem;
          text-decoration: none;
          min-width: 0;
          transition: background 0.16s ease;
        }

        .hm-tool + .hm-tool {
          border-left: 1px solid var(--hm-rule);
        }

        .hm-tool:first-child {
          padding-left: 0;
        }

        .hm-tool:last-child {
          padding-right: 0;
        }

        .hm-tool:hover {
          background: var(--hm-surface);
        }

        .hm-tool:first-child:hover {
          padding-left: 1rem;
          margin-left: -1rem;
        }

        .hm-tool:last-child:hover {
          padding-right: 1rem;
          margin-right: -1rem;
        }

        .hm-tool__top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 0.9rem;
        }

        .hm-tool__num {
          font-family: var(--font-mono);
          font-size: 0.72rem;
          font-weight: 700;
          color: var(--hm-ink-3);
        }

        .hm-tool__ico {
          color: var(--hm-ink-3);
          transition: color 0.15s ease, transform 0.15s ease;
        }

        .hm-tool:hover .hm-tool__ico {
          color: var(--hm-em);
          transform: translate(2px, -2px);
        }

        .hm-tool h3 {
          font-family: var(--font-display);
          font-size: 1.02rem;
          font-weight: 750;
          color: var(--fg-primary);
          margin-bottom: 0.45rem;
        }

        .hm-tool p {
          font-size: 0.83rem;
          line-height: 1.58;
          color: var(--hm-ink-2);
          margin: 0;
        }

        /* Focus visible */
        .hm-tab:focus-visible,
        .hm-search__submit:focus-visible,
        .hm-btn-primary:focus-visible,
        .hm-btn-ghost:focus-visible,
        .hm-side-row:focus-visible,
        .hm-tool:focus-visible,
        .hm-all-link:focus-visible {
          outline: 2px solid var(--accent-success);
          outline-offset: 2px;
        }

        /* ── Responsive ── */
        @media (max-width: 1024px) {
          .hm-hero__grid {
            grid-template-columns: minmax(0, 1fr);
            gap: 2rem;
          }

          .hm-title {
            max-width: none;
          }

          .hm-desk {
            grid-template-columns: minmax(0, 1fr);
          }

          .hm-tools__grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          .hm-tool:nth-child(odd) {
            padding-left: 0;
            border-left: none;
          }

          .hm-tool:nth-child(even) {
            padding-right: 0;
            border-left: 1px solid var(--hm-rule);
          }

          .hm-tool:nth-child(n + 3) {
            border-top: 1px solid var(--hm-rule);
          }
        }

        @media (max-width: 640px) {
          .hm-inner {
            padding: 0 1rem;
          }

          .hm-brands-band .lp-brand-strip {
            padding: 1rem 1rem;
          }

          .hm-hero {
            padding: 6rem 0 2.5rem;
          }

          .hm-section {
            padding: 2.75rem 0 2rem;
          }

          .hm-sec-head__left {
            width: 100%;
            gap: 0.25rem;
          }

          .hm-sec-title {
            padding-bottom: 0.35rem;
          }

          .hm-all-link {
            padding-bottom: 0.7rem;
          }

          .hm-lead-card {
            padding: 1.2rem;
          }

          .hm-lead-card__stage {
            height: 170px;
          }

          .hm-lead-card__foot {
            flex-direction: column;
            align-items: flex-start;
          }

          .hm-lead-card__price-box {
            align-items: flex-start;
            text-align: left;
          }

          .hm-side-row {
            grid-template-columns: 82px minmax(0, 1fr);
            gap: 0.75rem;
            padding: 0.9rem 1rem;
          }

          .hm-side-row__thumb {
            width: 82px;
            height: 48px;
          }

          .hm-side-row__price-col {
            grid-column: 1 / -1;
            flex-direction: row;
            flex-wrap: wrap;
            align-items: baseline;
            justify-content: space-between;
            text-align: left;
            padding-top: 0.45rem;
            border-top: 1px dashed var(--hm-rule);
          }

          .hm-side-row__arrow {
            display: none;
          }

          .hm-tools__grid {
            grid-template-columns: minmax(0, 1fr);
          }

          .hm-tool,
          .hm-tool:nth-child(even) {
            padding: 1.2rem 0;
            border-left: none;
          }

          .hm-tool + .hm-tool {
            border-top: 1px solid var(--hm-rule);
          }

          .hm-tool:first-child:hover,
          .hm-tool:last-child:hover {
            padding-left: 0;
            margin-left: 0;
            padding-right: 0;
            margin-right: 0;
          }
        }
      `}</style>
    </div>
  );
}

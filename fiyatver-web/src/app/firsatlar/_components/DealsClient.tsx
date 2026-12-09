'use client';

/* Hallmark · pre-emit critique: P5 H5 E5 S5 R5 V5
 * genre: editorial · macrostructure: Masthead + Editorial Spotlight + Hairline Showroom Grid / Spec Ledger
 * theme: FiyatVer system tokens (dark obsidian / light paper + restrained emerald savings ink)
 */

import { useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowRight,
  ArrowUpRight,
  Car,
  ChevronDown,
  GitCompareArrows,
  LayoutGrid,
  List,
  Search,
  X,
} from 'lucide-react';
import useSWR from 'swr';
import { useAuth } from '@/components/AuthProvider';
import { toCardThumbUrl } from '@/lib/media-thumb';
import FavoriteButton from '@/components/FavoriteButton';
import type { DealItem, DealsOverview } from '@/lib/deals';
import { calculateTurkeyTaxBreakdown, OTV_EXEMPT_CEILING_2026 } from '@/lib/turkey-tax';

type TabKey = 'campaigns' | 'otv' | 'budget' | 'drops';
type ViewMode = 'gallery' | 'ledger';

const PRICE_FMT = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  maximumFractionDigits: 0,
});

const FUEL_FILTERS = ['Tümü', 'Benzin', 'Dizel', 'Hybrid', 'Elektrik'] as const;
const GEAR_FILTERS = ['Tümü', 'Otomatik', 'Manuel'] as const;

interface GroupedDeal extends DealItem {
  extraTrimCount: number;
}

export default function DealsClient({ overview }: { overview: DealsOverview }) {
  const [activeTab, setActiveTab] = useState<TabKey>(
    overview.campaigns.length > 0 ? 'campaigns' : 'otv'
  );
  const [fuelFilter, setFuelFilter] = useState<string>('Tümü');
  const [gearFilter, setGearFilter] = useState<string>('Tümü');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'best' | 'price-asc' | 'price-desc'>('best');
  const [groupByModel, setGroupByModel] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>('gallery');
  const [visibleCount, setVisibleCount] = useState(24);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const { isAuthenticated } = useAuth();
  const { data: favData } = useSWR<{ favorites: Record<string, boolean> }>(
    isAuthenticated ? '/api/favorites/check?all=1' : null,
    (url: string) => fetch(url).then((r) => r.json()),
    { revalidateOnFocus: false, dedupingInterval: 30_000 }
  );
  const favMap = favData?.favorites ?? {};

  const sourceList: DealItem[] = useMemo(() => {
    switch (activeTab) {
      case 'campaigns':
        return overview.campaigns;
      case 'drops':
        return overview.priceDrops;
      case 'otv':
        return overview.otvExemptPicks;
      case 'budget':
        return overview.budgetPicks;
    }
  }, [activeTab, overview]);

  const supportsGrouping = activeTab === 'campaigns' || activeTab === 'drops';

  const filtered: GroupedDeal[] = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    const base = sourceList.filter((item) => {
      if (fuelFilter !== 'Tümü' && item.fuel !== fuelFilter) return false;
      if (gearFilter !== 'Tümü' && item.gear !== gearFilter) return false;
      if (q) {
        const hay = `${item.brandName} ${item.modelName} ${item.trimName}`.toLocaleLowerCase('tr-TR');
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted =
      sortBy === 'price-asc'
        ? [...base].sort((a, b) => a.effectivePrice - b.effectivePrice)
        : sortBy === 'price-desc'
          ? [...base].sort((a, b) => b.effectivePrice - a.effectivePrice)
          : base;

    if (supportsGrouping && groupByModel) {
      const grouped = new Map<string, GroupedDeal>();
      for (const item of sorted) {
        const existing = grouped.get(item.modelId);
        if (!existing) {
          grouped.set(item.modelId, { ...item, extraTrimCount: 0 });
        } else {
          existing.extraTrimCount += 1;
        }
      }
      return Array.from(grouped.values());
    }

    return sorted.map((item) => ({ ...item, extraTrimCount: 0 }));
  }, [sourceList, fuelFilter, gearFilter, query, sortBy, supportsGrouping, groupByModel]);

  const hasActiveFilters =
    fuelFilter !== 'Tümü' || gearFilter !== 'Tümü' || query.trim().length > 0;

  // Editorial Spotlight takes the #1 lead item in Gallery view when no filter narrows the set
  const showSpotlight = viewMode === 'gallery' && !hasActiveFilters && filtered.length > 0;
  const spotlightItem = showSpotlight ? filtered[0] : null;
  const gridSource = showSpotlight ? filtered.slice(1) : filtered;
  const visibleItems = useMemo(
    () => gridSource.slice(0, visibleCount),
    [gridSource, visibleCount]
  );

  const handleTabChange = (tab: TabKey) => {
    setActiveTab(tab);
    setVisibleCount(24);
  };

  const resetFilters = () => {
    setFuelFilter('Tümü');
    setGearFilter('Tümü');
    setQuery('');
  };

  const spotlightTag =
    activeTab === 'campaigns'
      ? 'EN YÜKSEK RESMİ İNDİRİM'
      : activeTab === 'otv'
        ? 'ÖTV MUAFİYETİ BAŞLANGIÇ'
        : activeTab === 'drops'
          ? 'EN SERT FİYAT DÜŞÜŞÜ'
          : 'EN UYGUN SIFIR KİLOMETRE';

  const spotlightTax = useMemo(() => {
    if (!spotlightItem || activeTab !== 'otv') return null;
    return calculateTurkeyTaxBreakdown({
      grossPrice: spotlightItem.effectivePrice,
      fuel: spotlightItem.fuel,
      engine: spotlightItem.engine,
      trimName: spotlightItem.trimName,
      brandSlug: spotlightItem.brandSlug,
      modelSlug: spotlightItem.modelSlug,
    });
  }, [spotlightItem, activeTab]);

  return (
    <div className="fr-page">
      <div className="fr-inner">
        {/* Asymmetric Editorial Masthead + Hairline Telemetry Strip */}
        <header className="fr-head">
          <div className="fr-head__title-col">
            <h1 className="fr-title">Fırsatlar</h1>
            <p className="fr-lead">
              Resmi distribütör kampanyaları, doğrulanmış fiyat indirimleri ve 2026 yerli ÖTV
              muafiyetine giren sıfır kilometre araçlar.
            </p>
          </div>

          <dl className="fr-ledger" aria-label="Piyasa özeti">
            <div className="fr-ledger__cell">
              <dt>Aktif kampanya</dt>
              <dd>{overview.stats.campaignCount}</dd>
            </div>
            <div className="fr-ledger__cell">
              <dt>En büyük indirim</dt>
              <dd className="fr-ledger__val--em">
                {overview.stats.maxSavingsAmount > 0
                  ? PRICE_FMT.format(overview.stats.maxSavingsAmount)
                  : '—'}
              </dd>
            </div>
            <div className="fr-ledger__cell">
              <dt>ÖTV muafiyeti</dt>
              <dd>{overview.stats.otvExemptModelCount} model</dd>
            </div>
            <div className="fr-ledger__cell">
              <dt>En düşük sıfır km</dt>
              <dd>
                {overview.stats.cheapestZeroKmPrice
                  ? PRICE_FMT.format(overview.stats.cheapestZeroKmPrice)
                  : '—'}
              </dd>
            </div>
          </dl>
        </header>

        {/* Architectural Underline Tab Rail */}
        <nav className="fr-tabs" role="tablist" aria-label="Fırsat kategorileri">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'campaigns'}
            className={`fr-tab${activeTab === 'campaigns' ? ' fr-tab--on' : ''}`}
            onClick={() => handleTabChange('campaigns')}
          >
            <span>Aktif Kampanyalar</span>
            <span className="fr-tab__num">{overview.campaigns.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'otv'}
            className={`fr-tab${activeTab === 'otv' ? ' fr-tab--on' : ''}`}
            onClick={() => handleTabChange('otv')}
          >
            <span>ÖTV Muafiyeti (%40+ Yerli)</span>
            <span className="fr-tab__num">{overview.otvExemptPicks.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'budget'}
            className={`fr-tab${activeTab === 'budget' ? ' fr-tab--on' : ''}`}
            onClick={() => handleTabChange('budget')}
          >
            <span>En Uygun Sıfırlar</span>
            <span className="fr-tab__num">{overview.budgetPicks.length}</span>
          </button>
          {overview.priceDrops.length > 0 && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'drops'}
              className={`fr-tab${activeTab === 'drops' ? ' fr-tab--on' : ''}`}
              onClick={() => handleTabChange('drops')}
            >
              <span>Fiyatı Düşenler</span>
              <span className="fr-tab__num">{overview.priceDrops.length}</span>
            </button>
          )}
        </nav>

        {/* Quiet Factual Notice for 2026 ÖTV Rule */}
        {activeTab === 'otv' && (
          <div className="fr-note" role="note">
            <span className="fr-note__code">2026 MEVZUATI</span>
            <p>
              Engelli ÖTV muafiyeti için aracın hem{' '}
              <strong>{PRICE_FMT.format(OTV_EXEMPT_CEILING_2026)}</strong> tavan fiyatın altında
              kalması hem de Türkiye&apos;de en az <strong>%40 yerli katkı oranı</strong> ile
              üretilmesi (10 yıl satış kısıtı) gerekir. İthal araçlar kapsam dışındadır; kesin
              uygunluk için bayiden yerlilik belgesi teyidi alınmalıdır.
            </p>
          </div>
        )}

        {/* Unified Utility & Filter Bar */}
        <div className="fr-toolbar">
          <div className="fr-search">
            <Search size={14} className="fr-search__ico" aria-hidden="true" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Marka, model veya donanım filtrele…"
              aria-label="Fırsat ara"
            />
            {query && (
              <button
                type="button"
                className="fr-search__clear"
                onClick={() => setQuery('')}
                aria-label="Aramayı temizle"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div className="fr-filters">
            <div className="fr-seg" role="group" aria-label="Yakıt filtresi">
              {FUEL_FILTERS.map((f) => (
                <button
                  key={f}
                  type="button"
                  className={`fr-seg__btn${fuelFilter === f ? ' fr-seg__btn--on' : ''}`}
                  onClick={() => setFuelFilter(f)}
                >
                  {f === 'Hybrid' ? 'Hibrit' : f}
                </button>
              ))}
            </div>

            <div className="fr-seg" role="group" aria-label="Şanzıman filtresi">
              {GEAR_FILTERS.map((g) => (
                <button
                  key={g}
                  type="button"
                  className={`fr-seg__btn${gearFilter === g ? ' fr-seg__btn--on' : ''}`}
                  onClick={() => setGearFilter(g)}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          <div className="fr-toolbar__right">
            {supportsGrouping && (
              <button
                type="button"
                className={`fr-toggle${groupByModel ? ' fr-toggle--on' : ''}`}
                onClick={() => {
                  setGroupByModel((v) => !v);
                  setVisibleCount(24);
                }}
                title="Aynı modelin birden fazla donanımını tek kartta topla"
              >
                {groupByModel ? 'Tekil model' : 'Tüm paketler'}
              </button>
            )}

            <div className="fr-select-wrap">
              <select
                className="fr-select"
                aria-label="Sıralama"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'best' | 'price-asc' | 'price-desc')}
              >
                <option value="best">
                  {activeTab === 'campaigns' ? 'En yüksek indirim' : 'Varsayılan sıralama'}
                </option>
                <option value="price-asc">Fiyat: Artan</option>
                <option value="price-desc">Fiyat: Azalan</option>
              </select>
              <ChevronDown size={13} className="fr-select-ico" aria-hidden="true" />
            </div>

            <div className="fr-view" role="group" aria-label="Görünüm biçimi">
              <button
                type="button"
                className={`fr-view__btn${viewMode === 'gallery' ? ' fr-view__btn--on' : ''}`}
                onClick={() => setViewMode('gallery')}
                aria-label="Galeri görünümü"
                title="Galeri görünümü"
              >
                <LayoutGrid size={14} />
              </button>
              <button
                type="button"
                className={`fr-view__btn${viewMode === 'ledger' ? ' fr-view__btn--on' : ''}`}
                onClick={() => setViewMode('ledger')}
                aria-label="Liste görünümü"
                title="Liste görünümü"
              >
                <List size={14} />
              </button>
            </div>
          </div>
        </div>

        {/* Result Count & Active Filter Reset Line */}
        <div className="fr-meta-row">
          <span className="fr-count">
            <strong>{filtered.length}</strong>{' '}
            {supportsGrouping && groupByModel ? 'model' : 'donanım'} listeleniyor
          </span>
          {hasActiveFilters && (
            <button type="button" className="fr-clear" onClick={resetFilters}>
              Filtreleri sıfırla
            </button>
          )}
        </div>

        {/* Empty State */}
        {filtered.length === 0 ? (
          <div className="fr-empty">
            <h2>Seçili kriterlerde araç bulunamadı</h2>
            <p>Yakıt, vites veya arama filtresini temizleyerek güncel listeye dönebilirsiniz.</p>
            <button type="button" className="fr-empty__btn" onClick={resetFilters}>
              Filtreleri temizle
            </button>
          </div>
        ) : (
          <>
            {/* Editorial #1 Lead Spotlight */}
            {spotlightItem && (
              <section className="fr-spot" aria-label="Öne çıkan fırsat">
                <Link
                  href={`/fiyatlar/${spotlightItem.brandSlug}/${spotlightItem.modelSlug}`}
                  className="fr-spot__stage"
                >
                  {spotlightItem.imageUrl && !brokenImages[spotlightItem.modelId] ? (
                    <Image
                      src={spotlightItem.imageUrl}
                      alt={`${spotlightItem.brandName} ${spotlightItem.modelName}`}
                      fill
                      sizes="(max-width: 860px) 100vw, 620px"
                      priority
                      style={{ objectFit: 'contain' }}
                      unoptimized
                      onError={() =>
                        setBrokenImages((prev) => ({
                          ...prev,
                          [spotlightItem.modelId]: true,
                        }))
                      }
                    />
                  ) : (
                    <Car size={56} strokeWidth={1} opacity={0.25} />
                  )}
                </Link>

                <div className="fr-spot__info">
                  <div className="fr-spot__top">
                    <span className="fr-spot__tag">{spotlightTag}</span>
                    <FavoriteButton
                      modelId={spotlightItem.modelId}
                      isInitialFavorite={!!favMap[spotlightItem.modelId]}
                    />
                  </div>

                  <div className="fr-spot__identity">
                    <span className="fr-spot__brand">{spotlightItem.brandName}</span>
                    <Link
                      href={`/fiyatlar/${spotlightItem.brandSlug}/${spotlightItem.modelSlug}`}
                      className="fr-spot__model"
                    >
                      {spotlightItem.modelName}
                    </Link>
                    <p className="fr-spot__trim">
                      {spotlightItem.trimName}
                      {spotlightItem.extraTrimCount > 0 && (
                        <span className="fr-spot__more-trims">
                          {' '}
                          · +{spotlightItem.extraTrimCount} kampanyalı paket daha
                        </span>
                      )}
                    </p>
                  </div>

                  <p className="fr-spot__specs">
                    {[
                      spotlightItem.fuel === 'Hybrid' ? 'Hibrit' : spotlightItem.fuel,
                      spotlightItem.gear,
                      spotlightItem.engine,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>

                  <div className="fr-spot__pricing">
                    {spotlightItem.campaignPrice ? (
                      <>
                        <div className="fr-spot__price-row">
                          <strong className="fr-spot__price">
                            {PRICE_FMT.format(spotlightItem.campaignPrice)}
                          </strong>
                          <span className="fr-delta">
                            -{PRICE_FMT.format(spotlightItem.savingsAmount)} · %
                            {spotlightItem.discountPct.toFixed(1)}
                          </span>
                        </div>
                        <span className="fr-spot__old">
                          Liste fiyatı: {PRICE_FMT.format(spotlightItem.listPrice)}
                        </span>
                      </>
                    ) : (
                      <div className="fr-spot__price-row">
                        <strong className="fr-spot__price">
                          {PRICE_FMT.format(spotlightItem.effectivePrice)}
                        </strong>
                        {activeTab === 'drops' && spotlightItem.priceDropAmount > 0 && (
                          <span className="fr-delta">
                            -{PRICE_FMT.format(spotlightItem.priceDropAmount)} düşüş
                          </span>
                        )}
                      </div>
                    )}

                    {spotlightTax?.otvExemptEstimatedPrice && (
                      <div className="fr-spot__otv">
                        <span>Tahmini ÖTV&apos;siz tutar</span>
                        <strong>{PRICE_FMT.format(spotlightTax.otvExemptEstimatedPrice)}</strong>
                      </div>
                    )}
                  </div>

                  <div className="fr-spot__actions">
                    <Link
                      href={`/fiyatlar/${spotlightItem.brandSlug}/${spotlightItem.modelSlug}`}
                      className="fr-btn-primary"
                    >
                      <span>Fiyat listesini incele</span>
                      <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                    <Link
                      href={`/karsilastir?models=${encodeURIComponent(
                        `${spotlightItem.brandSlug}/${spotlightItem.modelSlug}`
                      )}`}
                      className="fr-btn-ghost"
                    >
                      <GitCompareArrows size={14} aria-hidden="true" />
                      <span>Karşılaştır</span>
                    </Link>
                  </div>
                </div>
              </section>
            )}

            {/* Gallery Mode: Hairline Architectural Showroom Matrix */}
            {viewMode === 'gallery' ? (
              <div className="fr-grid">
                {visibleItems.map((item, i) => {
                  const tax =
                    activeTab === 'otv'
                      ? calculateTurkeyTaxBreakdown({
                          grossPrice: item.effectivePrice,
                          fuel: item.fuel,
                          engine: item.engine,
                          trimName: item.trimName,
                          brandSlug: item.brandSlug,
                          modelSlug: item.modelSlug,
                        })
                      : null;

                  const specLine = [
                    item.fuel === 'Hybrid' ? 'Hibrit' : item.fuel,
                    item.gear,
                  ]
                    .filter(Boolean)
                    .join(' · ');

                  return (
                    <article key={`${activeTab}-${item.trimId}`} className="fr-tile">
                      <div className="fr-tile__head">
                        <div className="fr-tile__signal">
                          {item.savingsAmount > 0 ? (
                            <span className="fr-delta">
                              -{PRICE_FMT.format(item.savingsAmount)} · %
                              {item.discountPct.toFixed(1)}
                            </span>
                          ) : activeTab === 'drops' && item.priceDropAmount > 0 ? (
                            <span className="fr-delta">
                              -{PRICE_FMT.format(item.priceDropAmount)}
                            </span>
                          ) : item.otvExemptEligible ? (
                            <span className="fr-tag-quiet">ÖTV Muafiyeti</span>
                          ) : (
                            <span className="fr-tag-quiet">Sıfır Liste</span>
                          )}
                        </div>
                        <FavoriteButton
                          modelId={item.modelId}
                          isInitialFavorite={!!favMap[item.modelId]}
                        />
                      </div>

                      <Link
                        href={`/fiyatlar/${item.brandSlug}/${item.modelSlug}`}
                        className="fr-tile__stage"
                      >
                        {item.imageUrl && !brokenImages[item.modelId] ? (
                          <Image
                            src={toCardThumbUrl(item.imageUrl) ?? item.imageUrl}
                            alt={`${item.brandName} ${item.modelName}`}
                            fill
                            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 380px"
                            loading={i < 6 ? 'eager' : 'lazy'}
                            style={{ objectFit: 'contain' }}
                            unoptimized
                            onError={() =>
                              setBrokenImages((prev) => ({ ...prev, [item.modelId]: true }))
                            }
                          />
                        ) : (
                          <Car size={44} strokeWidth={1} opacity={0.24} />
                        )}
                      </Link>

                      <div className="fr-tile__meta">
                        <div className="fr-tile__kicker">
                          <span className="fr-tile__brand">{item.brandName}</span>
                          {specLine && <span className="fr-tile__spec">{specLine}</span>}
                        </div>

                        <Link
                          href={`/fiyatlar/${item.brandSlug}/${item.modelSlug}`}
                          className="fr-tile__model"
                        >
                          {item.modelName}
                        </Link>

                        <p className="fr-tile__trim" title={item.trimName}>
                          {item.trimName}
                          {item.extraTrimCount > 0 && (
                            <span className="fr-tile__extra"> +{item.extraTrimCount} paket</span>
                          )}
                        </p>
                      </div>

                      {tax?.otvExemptEstimatedPrice && (
                        <div className="fr-tile__otv">
                          <span>Tahmini ÖTV&apos;siz</span>
                          <strong>{PRICE_FMT.format(tax.otvExemptEstimatedPrice)}</strong>
                        </div>
                      )}

                      <div className="fr-tile__foot">
                        <div className="fr-tile__price-col">
                          {item.campaignPrice ? (
                            <>
                              <span className="fr-tile__old">
                                {PRICE_FMT.format(item.listPrice)}
                              </span>
                              <strong className="fr-tile__price fr-tile__price--deal">
                                {PRICE_FMT.format(item.campaignPrice)}
                              </strong>
                            </>
                          ) : (
                            <strong className="fr-tile__price">
                              {PRICE_FMT.format(item.effectivePrice)}
                            </strong>
                          )}
                        </div>

                        <div className="fr-tile__actions">
                          <Link
                            href={`/karsilastir?models=${encodeURIComponent(
                              `${item.brandSlug}/${item.modelSlug}`
                            )}`}
                            className="fr-icon-link"
                            title="Karşılaştır"
                            aria-label={`${item.brandName} ${item.modelName} karşılaştır`}
                          >
                            <GitCompareArrows size={14} />
                          </Link>
                          <Link
                            href={`/fiyatlar/${item.brandSlug}/${item.modelSlug}`}
                            className="fr-detail-link"
                          >
                            <span>İncele</span>
                            <ArrowUpRight size={13} aria-hidden="true" />
                          </Link>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              /* Dense Spec-Ledger Mode */
              <div className="fr-rows" role="table" aria-label="Fırsat listesi">
                <div className="fr-rows__head" role="row">
                  <span role="columnheader">Araç</span>
                  <span role="columnheader">Donanım</span>
                  <span role="columnheader" className="fr-rows__num">
                    Liste / İndirim
                  </span>
                  <span role="columnheader" className="fr-rows__num">
                    Güncel Fiyat
                  </span>
                  <span role="columnheader" className="fr-rows__act">
                    İşlem
                  </span>
                </div>

                {visibleItems.map((item) => {
                  const tax =
                    activeTab === 'otv'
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
                    <div key={`${activeTab}-row-${item.trimId}`} className="fr-row" role="row">
                      <Link
                        href={`/fiyatlar/${item.brandSlug}/${item.modelSlug}`}
                        className="fr-row__car"
                        role="cell"
                      >
                        <span className="fr-row__thumb">
                          {item.imageUrl && !brokenImages[item.modelId] ? (
                            <Image
                              src={toCardThumbUrl(item.imageUrl) ?? item.imageUrl}
                              alt={`${item.brandName} ${item.modelName}`}
                              fill
                              sizes="112px"
                              style={{ objectFit: 'contain' }}
                              unoptimized
                              onError={() =>
                                setBrokenImages((prev) => ({ ...prev, [item.modelId]: true }))
                              }
                            />
                          ) : (
                            <Car size={24} strokeWidth={1.2} opacity={0.3} />
                          )}
                        </span>
                        <span className="fr-row__title">
                          <span className="fr-row__brand">{item.brandName}</span>
                          <strong>{item.modelName}</strong>
                        </span>
                      </Link>

                      <div className="fr-row__trim" role="cell">
                        <span className="fr-row__trim-name" title={item.trimName}>
                          {item.trimName}
                          {item.extraTrimCount > 0 && (
                            <em className="fr-row__extra"> (+{item.extraTrimCount})</em>
                          )}
                        </span>
                        <span className="fr-row__spec">
                          {[item.fuel === 'Hybrid' ? 'Hibrit' : item.fuel, item.gear]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </div>

                      <div className="fr-row__num" role="cell">
                        {item.savingsAmount > 0 ? (
                          <>
                            <span className="fr-row__old">{PRICE_FMT.format(item.listPrice)}</span>
                            <span className="fr-delta">
                              -{PRICE_FMT.format(item.savingsAmount)} (%{item.discountPct.toFixed(1)})
                            </span>
                          </>
                        ) : tax?.otvExemptEstimatedPrice ? (
                          <>
                            <span className="fr-row__spec">Tahmini ÖTV&apos;siz</span>
                            <span className="fr-delta">
                              {PRICE_FMT.format(tax.otvExemptEstimatedPrice)}
                            </span>
                          </>
                        ) : (
                          <span className="fr-row__spec">—</span>
                        )}
                      </div>

                      <div className="fr-row__num" role="cell">
                        <strong
                          className={`fr-row__price${item.campaignPrice ? ' fr-row__price--deal' : ''}`}
                        >
                          {PRICE_FMT.format(item.effectivePrice)}
                        </strong>
                      </div>

                      <div className="fr-row__act" role="cell">
                        <FavoriteButton
                          modelId={item.modelId}
                          isInitialFavorite={!!favMap[item.modelId]}
                        />
                        <Link
                          href={`/karsilastir?models=${encodeURIComponent(
                            `${item.brandSlug}/${item.modelSlug}`
                          )}`}
                          className="fr-icon-link"
                          title="Karşılaştır"
                          aria-label={`${item.brandName} ${item.modelName} karşılaştır`}
                        >
                          <GitCompareArrows size={14} />
                        </Link>
                        <Link
                          href={`/fiyatlar/${item.brandSlug}/${item.modelSlug}`}
                          className="fr-detail-link"
                        >
                          <span>İncele</span>
                          <ArrowUpRight size={13} />
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {visibleCount < gridSource.length && (
              <div className="fr-more">
                <button
                  type="button"
                  className="fr-more__btn"
                  onClick={() => setVisibleCount((c) => c + 24)}
                >
                  <span>Daha fazla göster</span>
                  <span className="fr-more__cnt">+{gridSource.length - visibleCount}</span>
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <style jsx global>{`
        .fr-page {
          --fr-em: #34d399;
          --fr-em-bg: rgba(16, 185, 129, 0.08);
          --fr-em-border: rgba(16, 185, 129, 0.24);
          --fr-rule: rgba(255, 255, 255, 0.08);
          --fr-rule-strong: rgba(255, 255, 255, 0.16);
          --fr-surface: #101011;
          --fr-surface-hover: #141416;
          --fr-ink-2: #a3a3a3;
          --fr-ink-3: #7d7d7d;

          min-height: 100vh;
          padding: 7.25rem 1.5rem 5.5rem;
          overflow-x: clip;
        }

        [data-theme='light'] .fr-page {
          --fr-em: #047857;
          --fr-em-bg: #e6f4ee;
          --fr-em-border: rgba(4, 120, 87, 0.24);
          --fr-rule: rgba(24, 24, 21, 0.11);
          --fr-rule-strong: rgba(24, 24, 21, 0.22);
          --fr-surface: #ffffff;
          --fr-surface-hover: #f8f7f4;
          --fr-ink-2: #474641;
          --fr-ink-3: #6b6962;
        }

        [data-theme='light'] .fr-spot,
        [data-theme='light'] .fr-grid,
        [data-theme='light'] .fr-rows {
          box-shadow: var(--shadow-md);
        }

        [data-theme='light'] .fr-spot__stage,
        [data-theme='light'] .fr-card__stage {
          background: radial-gradient(ellipse 76% 58% at 50% 64%, #f1efe9 0%, transparent 74%);
          border-radius: 10px;
        }

        [data-theme='light'] .fr-rows__head {
          background: #eae8e1;
          color: #474641;
        }

        [data-theme='light'] .fr-seg,
        [data-theme='light'] .fr-view {
          background: #eae8e1;
          border-color: rgba(24, 24, 21, 0.12);
        }

        [data-theme='light'] .fr-icon-link,
        [data-theme='light'] .fr-detail-link,
        [data-theme='light'] .fr-btn-ghost {
          background: #f8f7f4;
          border-color: rgba(24, 24, 21, 0.15);
          color: #141412;
        }

        [data-theme='light'] .fr-icon-link:hover,
        [data-theme='light'] .fr-btn-ghost:hover {
          background: #eae8e1;
          border-color: rgba(24, 24, 21, 0.28);
          color: #141412;
        }

        [data-theme='light'] .fr-detail-link:hover {
          background: #141412;
          border-color: #141412;
          color: #ffffff;
        }

        .fr-inner {
          max-width: 1200px;
          margin: 0 auto;
        }

        /* ── Masthead ── */
        .fr-head {
          display: grid;
          grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
          gap: 2rem 3rem;
          align-items: end;
          padding-bottom: 2.25rem;
        }

        .fr-head__title-col {
          min-width: 0;
        }

        .fr-title {
          font-family: var(--font-display);
          font-size: clamp(2.25rem, 4.4vw, 3.35rem);
          font-weight: 800;
          font-style: normal;
          letter-spacing: -0.032em;
          line-height: 1.04;
          color: var(--fg-primary);
          overflow-wrap: anywhere;
        }

        .fr-lead {
          margin-top: 0.85rem;
          max-width: 54ch;
          font-size: 0.96rem;
          line-height: 1.6;
          color: var(--fr-ink-2);
        }

        /* Hairline Telemetry Strip (replaces 4 rainbow KPI boxes) */
        .fr-ledger {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          border-top: 1px solid var(--fr-rule);
          border-bottom: 1px solid var(--fr-rule);
        }

        .fr-ledger__cell {
          padding: 0.9rem 0.95rem;
          display: flex;
          flex-direction: column;
          gap: 0.3rem;
          min-width: 0;
        }

        .fr-ledger__cell + .fr-ledger__cell {
          border-left: 1px solid var(--fr-rule);
        }

        .fr-ledger__cell:first-child {
          padding-left: 0;
        }

        .fr-ledger__cell:last-child {
          padding-right: 0;
        }

        .fr-ledger__cell dt {
          font-size: 0.72rem;
          font-weight: 500;
          color: var(--fr-ink-3);
          white-space: nowrap;
        }

        .fr-ledger__cell dd {
          font-family: var(--font-mono);
          font-size: 0.96rem;
          font-weight: 700;
          font-variant-numeric: tabular-nums;
          letter-spacing: -0.02em;
          color: var(--fg-primary);
          white-space: nowrap;
        }

        .fr-ledger__val--em {
          color: var(--fr-em) !important;
        }

        /* ── Underline Tab Rail ── */
        .fr-tabs {
          display: flex;
          align-items: center;
          gap: 1.75rem;
          border-bottom: 1px solid var(--fr-rule);
          overflow-x: auto;
          scrollbar-width: none;
        }

        .fr-tabs::-webkit-scrollbar {
          display: none;
        }

        .fr-tab {
          position: relative;
          display: inline-flex;
          align-items: center;
          gap: 0.5rem;
          padding: 0.85rem 0 0.95rem;
          background: transparent;
          border: none;
          color: var(--fr-ink-2);
          font-family: var(--font-body);
          font-size: 0.9rem;
          font-weight: 550;
          white-space: nowrap;
          cursor: pointer;
          transition: color 0.16s ease;
        }

        .fr-tab:hover {
          color: var(--fg-primary);
        }

        .fr-tab--on {
          color: var(--fg-primary);
          font-weight: 700;
        }

        .fr-tab--on::after {
          content: '';
          position: absolute;
          left: 0;
          right: 0;
          bottom: -1px;
          height: 2px;
          background: var(--fg-primary);
        }

        .fr-tab__num {
          font-family: var(--font-mono);
          font-size: 0.74rem;
          font-weight: 600;
          font-variant-numeric: tabular-nums;
          color: var(--fr-ink-3);
        }

        .fr-tab--on .fr-tab__num {
          color: var(--fg-primary);
        }

        /* ── Quiet ÖTV Notice ── */
        .fr-note {
          display: flex;
          align-items: baseline;
          gap: 1rem;
          margin-top: 1.25rem;
          padding: 0.9rem 1.1rem;
          border-radius: 10px;
          border: 1px solid var(--fr-rule);
          background: var(--fr-surface);
          font-size: 0.84rem;
          line-height: 1.6;
          color: var(--fr-ink-2);
        }

        .fr-note__code {
          font-family: var(--font-mono);
          font-size: 0.7rem;
          font-weight: 700;
          letter-spacing: 0.06em;
          color: var(--fr-em);
          white-space: nowrap;
          flex-shrink: 0;
        }

        .fr-note p {
          margin: 0;
        }

        .fr-note strong {
          color: var(--fg-primary);
          font-weight: 650;
        }

        /* ── Filter Toolbar ── */
        .fr-toolbar {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 0.65rem;
          margin-top: 1.35rem;
        }

        .fr-search {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          flex: 1 1 220px;
          min-width: 0;
          height: 38px;
          padding: 0 0.75rem;
          border-radius: 9px;
          border: 1px solid var(--fr-rule);
          background: var(--fr-surface);
          color: var(--fr-ink-3);
          transition: border-color 0.16s ease;
        }

        .fr-search:focus-within {
          border-color: var(--fr-rule-strong);
        }

        .fr-search__ico {
          flex-shrink: 0;
        }

        .fr-search input {
          width: 100%;
          min-width: 0;
          border: none;
          outline: none;
          background: transparent;
          color: var(--fg-primary);
          font-family: var(--font-body);
          font-size: 0.84rem;
        }

        .fr-search input::placeholder {
          color: var(--fr-ink-3);
        }

        .fr-search__clear {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border: none;
          background: transparent;
          color: var(--fr-ink-2);
          cursor: pointer;
          padding: 2px;
        }

        .fr-filters {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 0.5rem;
        }

        .fr-seg {
          display: inline-flex;
          align-items: center;
          height: 38px;
          padding: 3px;
          border-radius: 9px;
          border: 1px solid var(--fr-rule);
          background: var(--fr-surface);
          gap: 2px;
        }

        .fr-seg__btn {
          height: 100%;
          padding: 0 0.68rem;
          border-radius: 6px;
          border: none;
          background: transparent;
          color: var(--fr-ink-2);
          font-family: var(--font-body);
          font-size: 0.79rem;
          font-weight: 550;
          white-space: nowrap;
          cursor: pointer;
          transition: background 0.14s ease, color 0.14s ease;
        }

        .fr-seg__btn:not(.fr-seg__btn--on):hover {
          color: var(--fg-primary);
        }

        .fr-seg__btn.fr-seg__btn--on,
        .fr-seg__btn.fr-seg__btn--on:hover {
          background: var(--fg-primary);
          color: var(--bg-main);
          font-weight: 650;
        }

        .fr-toolbar__right {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          margin-left: auto;
        }

        .fr-toggle {
          height: 38px;
          padding: 0 0.85rem;
          border-radius: 9px;
          border: 1px solid var(--fr-rule);
          background: var(--fr-surface);
          color: var(--fr-ink-2);
          font-family: var(--font-body);
          font-size: 0.79rem;
          font-weight: 600;
          line-height: 1;
          white-space: nowrap;
          cursor: pointer;
          transition: border-color 0.15s ease, color 0.15s ease;
        }

        .fr-toggle:hover,
        .fr-toggle--on {
          border-color: var(--fr-rule-strong);
          color: var(--fg-primary);
        }

        .fr-select-wrap {
          position: relative;
          display: inline-flex;
          align-items: center;
          max-width: 100%;
        }

        .fr-select {
          height: 38px;
          padding: 0 2rem 0 0.78rem;
          border-radius: 9px;
          border: 1px solid var(--fr-rule);
          background: var(--fr-surface);
          color: var(--fg-primary);
          font-family: var(--font-body);
          font-size: 0.8rem;
          font-weight: 550;
          line-height: 1.2;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          max-width: 100%;
          appearance: none !important;
          -webkit-appearance: none !important;
          -moz-appearance: none !important;
          background-image: none !important;
          -moz-appearance: none;
          outline: none;
          cursor: pointer;
        }

        .fr-select-ico {
          position: absolute;
          right: 0.65rem;
          pointer-events: none;
          color: var(--fr-ink-3);
        }

        .fr-select option {
          background: var(--bg-card);
          color: var(--fg-primary);
        }

        .fr-view {
          display: inline-flex;
          height: 38px;
          padding: 3px;
          border-radius: 9px;
          border: 1px solid var(--fr-rule);
          background: var(--fr-surface);
          gap: 2px;
        }

        .fr-view__btn {
          width: 32px;
          height: 100%;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border: none;
          border-radius: 6px;
          background: transparent;
          color: var(--fr-ink-3);
          cursor: pointer;
          transition: background 0.14s ease, color 0.14s ease;
        }

        .fr-view__btn:not(.fr-view__btn--on):hover {
          color: var(--fg-primary);
        }

        .fr-view__btn.fr-view__btn--on,
        .fr-view__btn.fr-view__btn--on:hover {
          background: var(--fg-primary);
          color: var(--bg-main);
        }

        .fr-meta-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 1rem;
          margin: 1rem 0 1.25rem;
          font-size: 0.8rem;
          color: var(--fr-ink-3);
        }

        .fr-count strong {
          font-family: var(--font-mono);
          font-variant-numeric: tabular-nums;
          color: var(--fg-primary);
          font-weight: 700;
        }

        .fr-clear {
          border: none;
          background: transparent;
          color: var(--fr-em);
          font-family: var(--font-body);
          font-size: 0.8rem;
          font-weight: 600;
          cursor: pointer;
          text-decoration: underline;
          text-underline-offset: 3px;
        }

        /* ── Editorial #1 Spotlight ── */
        .fr-spot {
          display: grid;
          grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
          gap: 2rem 3rem;
          align-items: center;
          padding: 2rem 2.25rem;
          margin-bottom: 1.5rem;
          border-radius: 14px;
          border: 1px solid var(--fr-rule);
          background: var(--fr-surface);
        }

        .fr-spot__stage {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
          height: 270px;
          min-width: 0;
        }

        .fr-spot__stage img {
          transition: transform 0.35s cubic-bezier(0.16, 1, 0.3, 1);
        }

        .fr-spot__stage:hover img {
          transform: scale(1.03);
        }

        .fr-spot__info {
          display: flex;
          flex-direction: column;
          min-width: 0;
        }

        .fr-spot__top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 1rem;
          margin-bottom: 0.85rem;
        }

        .fr-spot__tag {
          font-family: var(--font-mono);
          font-size: 0.72rem;
          font-weight: 700;
          letter-spacing: 0.08em;
          color: var(--fr-em);
        }

        .fr-spot__identity {
          display: flex;
          flex-direction: column;
        }

        .fr-spot__brand {
          font-family: var(--font-mono);
          font-size: 0.74rem;
          font-weight: 600;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: var(--fr-ink-3);
        }

        .fr-spot__model {
          margin-top: 0.2rem;
          font-family: var(--font-display);
          font-size: clamp(1.65rem, 2.6vw, 2.15rem);
          font-weight: 800;
          letter-spacing: -0.025em;
          line-height: 1.12;
          color: var(--fg-primary);
          text-decoration: none;
        }

        .fr-spot__model:hover {
          text-decoration: underline;
          text-underline-offset: 4px;
        }

        .fr-spot__trim {
          margin-top: 0.35rem;
          font-size: 0.9rem;
          color: var(--fr-ink-2);
        }

        .fr-spot__more-trims {
          color: var(--fr-ink-3);
          font-size: 0.82rem;
        }

        .fr-spot__specs {
          margin-top: 0.65rem;
          font-size: 0.82rem;
          color: var(--fr-ink-3);
        }

        .fr-spot__pricing {
          margin-top: 1.35rem;
          padding-top: 1.15rem;
          border-top: 1px solid var(--fr-rule);
          display: flex;
          flex-direction: column;
          gap: 0.3rem;
        }

        .fr-spot__price-row {
          display: flex;
          flex-wrap: wrap;
          align-items: baseline;
          gap: 0.85rem;
        }

        .fr-spot__price {
          font-family: var(--font-display);
          font-size: clamp(1.65rem, 2.4vw, 2.05rem);
          font-weight: 800;
          font-variant-numeric: tabular-nums;
          letter-spacing: -0.025em;
          color: var(--fg-primary);
        }

        .fr-spot__old {
          font-family: var(--font-mono);
          font-size: 0.8rem;
          font-variant-numeric: tabular-nums;
          color: var(--fr-ink-3);
          text-decoration: line-through;
        }

        .fr-spot__otv {
          margin-top: 0.55rem;
          display: flex;
          justify-content: space-between;
          align-items: baseline;
          gap: 1rem;
          padding-top: 0.55rem;
          border-top: 1px dashed var(--fr-rule);
          font-size: 0.82rem;
          color: var(--fr-ink-2);
        }

        .fr-spot__otv strong {
          font-family: var(--font-mono);
          font-size: 0.96rem;
          font-weight: 700;
          color: var(--fr-em);
        }

        .fr-spot__actions {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 0.65rem;
          margin-top: 1.35rem;
        }

        .fr-btn-primary {
          display: inline-flex;
          align-items: center;
          gap: 0.5rem;
          padding: 0.68rem 1.15rem;
          border-radius: 9px;
          background: var(--fg-primary);
          color: var(--bg-main);
          font-size: 0.84rem;
          font-weight: 700;
          white-space: nowrap;
          text-decoration: none;
          transition: opacity 0.15s ease;
        }

        .fr-btn-primary:hover {
          opacity: 0.88;
        }

        .fr-btn-ghost {
          display: inline-flex;
          align-items: center;
          gap: 0.45rem;
          padding: 0.66rem 1rem;
          border-radius: 9px;
          border: 1px solid var(--fr-rule);
          background: transparent;
          color: var(--fg-primary);
          font-size: 0.84rem;
          font-weight: 600;
          white-space: nowrap;
          text-decoration: none;
          transition: border-color 0.15s ease, background 0.15s ease;
        }

        .fr-btn-ghost:hover {
          border-color: var(--fr-rule-strong);
          background: var(--fr-surface-hover);
        }

        /* Shared crisp monospace savings delta */
        .fr-delta {
          font-family: var(--font-mono);
          font-size: 0.78rem;
          font-weight: 700;
          font-variant-numeric: tabular-nums;
          letter-spacing: -0.01em;
          color: var(--fr-em);
          white-space: nowrap;
        }

        .fr-tag-quiet {
          font-family: var(--font-mono);
          font-size: 0.72rem;
          font-weight: 600;
          letter-spacing: 0.03em;
          color: var(--fr-ink-3);
          white-space: nowrap;
        }

        /* ── Showroom Gallery Grid ── */
        .fr-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 1rem;
        }

        .fr-tile {
          display: flex;
          flex-direction: column;
          padding: 1.15rem 1.25rem 1.1rem;
          border-radius: 14px;
          border: 1px solid var(--fr-rule);
          background: var(--fr-surface);
          min-width: 0;
          transition: border-color 0.18s ease, background 0.18s ease;
        }

        .fr-tile:hover {
          border-color: var(--fr-rule-strong);
          background: var(--fr-surface-hover);
        }

        .fr-tile__head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 0.5rem;
          min-height: 28px;
        }

        .fr-tile__signal {
          min-width: 0;
        }

        .fr-tile__stage {
          position: relative;
          height: 168px;
          margin: 0.35rem 0 0.75rem;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .fr-tile__stage img {
          transition: transform 0.28s cubic-bezier(0.16, 1, 0.3, 1);
        }

        .fr-tile:hover .fr-tile__stage img {
          transform: scale(1.03);
        }

        .fr-tile__meta {
          display: flex;
          flex-direction: column;
          min-width: 0;
          flex: 1;
        }

        .fr-tile__kicker {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 0.5rem;
        }

        .fr-tile__brand {
          font-family: var(--font-mono);
          font-size: 0.7rem;
          font-weight: 700;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: var(--fr-ink-3);
        }

        .fr-tile__spec {
          font-size: 0.74rem;
          color: var(--fr-ink-3);
          white-space: nowrap;
        }

        .fr-tile__model {
          margin-top: 0.22rem;
          font-family: var(--font-display);
          font-size: 1.15rem;
          font-weight: 750;
          letter-spacing: -0.015em;
          color: var(--fg-primary);
          text-decoration: none;
          line-height: 1.25;
        }

        .fr-tile__model:hover {
          text-decoration: underline;
          text-underline-offset: 3px;
        }

        .fr-tile__trim {
          margin-top: 0.22rem;
          font-size: 0.82rem;
          color: var(--fr-ink-2);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .fr-tile__extra {
          font-family: var(--font-mono);
          font-size: 0.72rem;
          color: var(--fr-ink-3);
        }

        .fr-tile__otv {
          margin-top: 0.75rem;
          padding-top: 0.6rem;
          border-top: 1px dashed var(--fr-rule);
          display: flex;
          justify-content: space-between;
          align-items: baseline;
          font-size: 0.76rem;
          color: var(--fr-ink-2);
        }

        .fr-tile__otv strong {
          font-family: var(--font-mono);
          font-size: 0.86rem;
          font-weight: 700;
          color: var(--fr-em);
        }

        .fr-tile__foot {
          margin-top: 1rem;
          padding-top: 0.85rem;
          border-top: 1px solid var(--fr-rule);
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 0.75rem;
        }

        .fr-tile__price-col {
          display: flex;
          flex-direction: column;
          gap: 2px;
          min-width: 0;
        }

        .fr-tile__old {
          font-family: var(--font-mono);
          font-size: 0.74rem;
          font-variant-numeric: tabular-nums;
          color: var(--fr-ink-3);
          text-decoration: line-through;
        }

        .fr-tile__price {
          font-family: var(--font-display);
          font-size: 1.22rem;
          font-weight: 800;
          font-variant-numeric: tabular-nums;
          letter-spacing: -0.02em;
          color: var(--fg-primary);
          line-height: 1.15;
        }

        .fr-tile__price--deal {
          color: var(--fg-primary);
        }

        .fr-tile__actions {
          display: inline-flex;
          align-items: center;
          gap: 0.4rem;
          flex-shrink: 0;
        }

        .fr-icon-link {
          width: 32px;
          height: 32px;
          border-radius: 8px;
          border: 1px solid var(--fr-rule);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          color: var(--fr-ink-2);
          text-decoration: none;
          transition: border-color 0.15s ease, color 0.15s ease;
        }

        .fr-icon-link:hover {
          border-color: var(--fr-rule-strong);
          color: var(--fg-primary);
        }

        .fr-detail-link {
          display: inline-flex;
          align-items: center;
          gap: 0.25rem;
          height: 32px;
          padding: 0 0.7rem;
          border-radius: 8px;
          border: 1px solid var(--fr-rule);
          color: var(--fg-primary);
          font-size: 0.78rem;
          font-weight: 650;
          white-space: nowrap;
          text-decoration: none;
          transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
        }

        .fr-detail-link:hover {
          background: var(--fg-primary);
          color: var(--bg-main);
          border-color: var(--fg-primary);
        }

        /* ── Dense Spec-Ledger Rows ── */
        .fr-rows {
          border-top: 1px solid var(--fr-rule);
          border-bottom: 1px solid var(--fr-rule);
        }

        .fr-rows__head,
        .fr-row {
          display: grid;
          grid-template-columns: minmax(220px, 1.4fr) minmax(170px, 1.1fr) minmax(155px, 0.9fr) minmax(135px, 0.8fr) auto;
          gap: 1rem;
          align-items: center;
        }

        .fr-rows__head {
          padding: 0.7rem 0.5rem;
          border-bottom: 1px solid var(--fr-rule);
          font-family: var(--font-mono);
          font-size: 0.7rem;
          font-weight: 600;
          letter-spacing: 0.05em;
          text-transform: uppercase;
          color: var(--fr-ink-3);
        }

        .fr-row {
          padding: 0.75rem 0.5rem;
          border-bottom: 1px solid var(--fr-rule);
          transition: background 0.14s ease;
        }

        .fr-row:last-child {
          border-bottom: none;
        }

        .fr-row:hover {
          background: var(--fr-surface);
        }

        .fr-row__car {
          display: flex;
          align-items: center;
          gap: 0.9rem;
          text-decoration: none;
          min-width: 0;
        }

        .fr-row__thumb {
          position: relative;
          width: 104px;
          height: 58px;
          flex-shrink: 0;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .fr-row__title {
          display: flex;
          flex-direction: column;
          min-width: 0;
        }

        .fr-row__brand {
          font-family: var(--font-mono);
          font-size: 0.68rem;
          font-weight: 700;
          letter-spacing: 0.06em;
          text-transform: uppercase;
          color: var(--fr-ink-3);
        }

        .fr-row__title strong {
          font-size: 0.96rem;
          font-weight: 750;
          color: var(--fg-primary);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .fr-row__trim {
          display: flex;
          flex-direction: column;
          gap: 2px;
          min-width: 0;
        }

        .fr-row__trim-name {
          font-size: 0.84rem;
          color: var(--fg-primary);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .fr-row__extra {
          font-style: normal;
          font-family: var(--font-mono);
          font-size: 0.72rem;
          color: var(--fr-ink-3);
        }

        .fr-row__spec {
          font-size: 0.76rem;
          color: var(--fr-ink-3);
        }

        .fr-rows__num,
        .fr-row__num {
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          text-align: right;
          gap: 2px;
        }

        .fr-row__old {
          font-family: var(--font-mono);
          font-size: 0.74rem;
          color: var(--fr-ink-3);
          text-decoration: line-through;
        }

        .fr-row__price {
          font-family: var(--font-mono);
          font-size: 0.98rem;
          font-weight: 750;
          font-variant-numeric: tabular-nums;
          color: var(--fg-primary);
          white-space: nowrap;
        }

        .fr-row__price--deal {
          color: var(--fg-primary);
        }

        .fr-rows__act,
        .fr-row__act {
          display: inline-flex;
          align-items: center;
          justify-content: flex-end;
          gap: 0.4rem;
        }

        /* ── Load More & Empty State ── */
        .fr-more {
          display: flex;
          justify-content: center;
          margin-top: 2.25rem;
        }

        .fr-more__btn {
          display: inline-flex;
          align-items: center;
          gap: 0.6rem;
          padding: 0.72rem 1.45rem;
          border-radius: 10px;
          border: 1px solid var(--fr-rule-strong);
          background: var(--fr-surface);
          color: var(--fg-primary);
          font-family: var(--font-body);
          font-size: 0.85rem;
          font-weight: 650;
          white-space: nowrap;
          cursor: pointer;
          transition: background 0.15s ease, border-color 0.15s ease;
        }

        .fr-more__btn:hover {
          background: var(--fr-surface-hover);
          border-color: var(--fg-primary);
        }

        .fr-more__cnt {
          font-family: var(--font-mono);
          font-size: 0.76rem;
          color: var(--fr-ink-3);
        }

        .fr-empty {
          padding: 4rem 1.5rem;
          text-align: center;
          border-top: 1px solid var(--fr-rule);
          border-bottom: 1px solid var(--fr-rule);
        }

        .fr-empty h2 {
          font-size: 1.15rem;
          font-weight: 700;
          color: var(--fg-primary);
        }

        .fr-empty p {
          margin-top: 0.45rem;
          font-size: 0.88rem;
          color: var(--fr-ink-2);
        }

        .fr-empty__btn {
          margin-top: 1.2rem;
          padding: 0.62rem 1.2rem;
          border-radius: 9px;
          border: none;
          background: var(--fg-primary);
          color: var(--bg-main);
          font-size: 0.84rem;
          font-weight: 700;
          cursor: pointer;
        }

        /* Focus visible across interactive elements */
        .fr-tab:focus-visible,
        .fr-seg__btn:focus-visible,
        .fr-toggle:focus-visible,
        .fr-select:focus-visible,
        .fr-view__btn:focus-visible,
        .fr-btn-primary:focus-visible,
        .fr-btn-ghost:focus-visible,
        .fr-icon-link:focus-visible,
        .fr-detail-link:focus-visible,
        .fr-more__btn:focus-visible {
          outline: 2px solid var(--accent-success);
          outline-offset: 2px;
        }

        /* ── Responsive Breakpoints (1024 / 860 / 640 / 375) ── */
        @media (max-width: 1024px) {
          .fr-head {
            grid-template-columns: minmax(0, 1fr);
            gap: 1.5rem;
          }

          .fr-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          .fr-rows__head,
          .fr-row {
            grid-template-columns: minmax(190px, 1.3fr) minmax(130px, 1fr) minmax(120px, 0.85fr) auto;
          }

          .fr-rows__head > :nth-child(3),
          .fr-row > :nth-child(3) {
            display: none;
          }
        }

        @media (max-width: 860px) {
          .fr-spot {
            grid-template-columns: minmax(0, 1fr);
            padding: 1.5rem;
            gap: 1.5rem;
          }

          .fr-spot__stage {
            height: 210px;
          }

          .fr-toolbar__right {
            margin-left: 0;
            width: 100%;
            justify-content: space-between;
          }
        }

        @media (max-width: 640px) {
          .fr-page {
            padding: 6rem 1rem 4rem;
          }

          .fr-ledger {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          .fr-ledger__cell:nth-child(odd) {
            padding-left: 0;
            border-left: none;
          }

          .fr-ledger__cell:nth-child(n + 3) {
            border-top: 1px solid var(--fr-rule);
          }

          .fr-note {
            flex-direction: column;
            gap: 0.45rem;
          }

          .fr-grid {
            grid-template-columns: minmax(0, 1fr);
          }

          .fr-filters {
            width: 100%;
            flex-direction: column;
            align-items: flex-start;
            gap: 0.45rem;
          }

          .fr-seg {
            max-width: 100%;
            overflow-x: auto;
            scrollbar-width: none;
          }

          .fr-seg::-webkit-scrollbar {
            display: none;
          }

          .fr-rows__head {
            display: none;
          }

          .fr-row {
            grid-template-columns: minmax(0, 1fr) auto;
            gap: 0.65rem;
            padding: 0.9rem 0.25rem;
          }

          .fr-row__trim {
            grid-column: 1 / -1;
            order: 3;
          }

          .fr-row__act {
            grid-column: 1 / -1;
            justify-content: flex-start;
            order: 4;
          }
        }
      `}</style>
    </div>
  );
}

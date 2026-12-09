'use client';

import { useState, useEffect, Suspense, useMemo, useRef, useCallback, useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import useSWR from 'swr';
import { useAuth } from '@/components/AuthProvider';
import { toCardThumbUrl } from '@/lib/media-thumb';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  ArrowUpRight,
  Bike,
  ChevronDown,
  Search,
  ShieldCheck,
  Tag,
  Zap,
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import FavoriteButton from '@/components/FavoriteButton';
import PriceChartButton from '@/components/PriceChartButton';
import { SearchInput } from '@/components/SearchInput';
import { useSearch } from '@/hooks/useSearch';
import { getBrandTheme } from '@/lib/brand-colors';
import {
  describeRouteLabel,
  getNavHistorySnapshot,
  getServerNavHistorySnapshot,
  subscribeNavHistory,
} from '@/lib/nav-history';
import { triggerRouteStart } from '@/lib/route-transition';
import {
  MOTO_LICENSE_META,
  type MotoLicenseClass,
} from '@/lib/vehicle-specs';
import type {
  MotoBrandSummary,
  MotoCatalogSummary,
  MotoModelCard,
} from '@/lib/motorcycles';

const PriceHistoryChart = dynamic(() => import('@/components/PriceHistoryChart'), {
  ssr: false,
  loading: () => (
    <div className="ph-chart ph-chart--loading">
      <span>Grafik hazırlanıyor...</span>
    </div>
  ),
});

interface FavoriteMapResponse {
  favorites: Record<string, boolean>;
}

type Step = 'brand' | 'model';
type BrandSort = 'name' | 'models-desc' | 'models-asc' | 'price-asc';
type ModelSort = 'name' | 'price-asc' | 'price-desc' | 'cc-desc' | 'discount';

const BRAND_SEARCH_KEYS: (keyof MotoBrandSummary)[] = ['name'];
const MODEL_SEARCH_KEYS: (keyof MotoModelCard)[] = ['name', 'brandName', 'bodyLabel'];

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
] as const;

const BODY_LABELS: Record<string, string> = {
  Scooter: 'Scooter',
  Naked: 'Naked',
  Supersport: 'Supersport',
  Touring: 'Touring / Adventure',
  Enduro: 'Enduro / Dual-Sport',
  Cruiser: 'Cruiser / Chopper',
  Commuter: 'Commuter / Klasik',
  Cross: 'Cross / Motokros',
  Moped: 'Moped / Cub',
  ATV: 'ATV / UTV',
};

const PRICE_FORMATTER = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  maximumFractionDigits: 0,
});

function HighlightedText({ text, query }: { text: string; query: string }) {
  if (!query.trim()) return <>{text}</>;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return (
    <>
      {parts.map((part, i) =>
        part.toLowerCase() === query.toLowerCase() ? (
          <mark
            key={i}
            style={{
              background: 'rgba(16,185,129,0.28)',
              color: 'inherit',
              borderRadius: 2,
              padding: '0 2px',
            }}
          >
            {part}
          </mark>
        ) : (
          part
        )
      )}
    </>
  );
}

function MotoHubContent({ catalog }: { catalog: MotoCatalogSummary }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlBrandSlug = searchParams.get('brand');
  const urlLicenseParam = searchParams.get('license');

  const [optimisticNav, setOptimisticNav] = useState<{
    fromUrl: string | null;
    targetSlug: string | null;
  } | null>(null);

  useEffect(() => {
    const onPopState = () => setOptimisticNav(null);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (!optimisticNav || urlBrandSlug === optimisticNav.fromUrl) return;
    const tid = window.setTimeout(() => setOptimisticNav(null), 0);
    return () => window.clearTimeout(tid);
  }, [urlBrandSlug, optimisticNav]);

  const activeBrandSlug =
    optimisticNav && optimisticNav.fromUrl === urlBrandSlug
      ? optimisticNav.targetSlug
      : urlBrandSlug;

  const navSnapshot = useSyncExternalStore(
    subscribeNavHistory,
    getNavHistorySnapshot,
    getServerNavHistorySnapshot
  );
  const prevAppPath =
    navSnapshot.index > 0 ? navSnapshot.stack[navSnapshot.index - 1] ?? null : null;
  const cameFromMotoList = Boolean(
    prevAppPath && prevAppPath.startsWith('/motosiklet') && !prevAppPath.includes('brand=') && prevAppPath.split('?')[0] === '/motosiklet'
  );
  const backButtonLabel = prevAppPath
    ? describeRouteLabel(prevAppPath) || 'Önceki Sayfa'
    : 'Motosiklet Markaları';

  const selectedBrand = useMemo(
    () =>
      activeBrandSlug
        ? catalog.brands.find((b) => b.slug === activeBrandSlug) ?? null
        : null,
    [activeBrandSlug, catalog.brands]
  );
  const step: Step = selectedBrand ? 'model' : 'brand';

  const [licenseFilter, setLicenseFilter] = useState<'ALL' | MotoLicenseClass>(() =>
    urlLicenseParam === 'B' ||
    urlLicenseParam === 'A1' ||
    urlLicenseParam === 'A2' ||
    urlLicenseParam === 'A'
      ? urlLicenseParam
      : 'ALL'
  );

  // Sync licenseFilter when navigating via navbar Motosiklet mega-popover (?license=...)
  useEffect(() => {
    const next: 'ALL' | MotoLicenseClass =
      urlLicenseParam === 'B' ||
      urlLicenseParam === 'A1' ||
      urlLicenseParam === 'A2' ||
      urlLicenseParam === 'A'
        ? urlLicenseParam
        : 'ALL';
    if (next === licenseFilter) return;
    const tid = window.setTimeout(() => setLicenseFilter(next), 0);
    return () => window.clearTimeout(tid);
  }, [urlLicenseParam]); // eslint-disable-line react-hooks/exhaustive-deps
  const [bodyFilter, setBodyFilter] = useState<string>('ALL');
  const [onlyCampaign, setOnlyCampaign] = useState(false);
  const [brandSort, setBrandSort] = useState<BrandSort>('name');
  const [modelSort, setModelSort] = useState<ModelSort>('name');
  const [sortOpen, setSortOpen] = useState(false);
  const [expandedModelId, setExpandedModelId] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [searchFocused, setSearchFocused] = useState(false);

  const sortRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const searchWrapRef = useRef<HTMLDivElement>(null);

  // Models for currently selected brand
  const brandModels = useMemo(() => {
    if (!selectedBrand) return [];
    return catalog.models.filter((m) => m.brandSlug === selectedBrand.slug);
  }, [catalog.models, selectedBrand]);

  const brandSearch = useSearch<MotoBrandSummary>({
    items: catalog.brands,
    keys: BRAND_SEARCH_KEYS,
    threshold: 0.6,
    limit: 50,
    debounceMs: 100,
  });

  const modelSearch = useSearch<MotoModelCard>({
    items: brandModels,
    keys: MODEL_SEARCH_KEYS,
    threshold: 0.6,
    limit: 120,
    debounceMs: 100,
  });

  const appliedUrlQueryRef = useRef<string | null>(null);
  useEffect(() => {
    const q = searchParams.get('q')?.trim() ?? '';
    if (q && appliedUrlQueryRef.current !== q) {
      appliedUrlQueryRef.current = q;
      brandSearch.setQuery(q);
    }
  }, [searchParams, brandSearch]);

  // Fast client-side global motorcycle search when on Step 1 (Brand view)
  const globalModelResults = useMemo(() => {
    if (step !== 'brand') return [];
    const q = brandSearch.debouncedQuery.trim().toLocaleLowerCase('tr-TR');
    if (q.length < 2) return [];
    return catalog.models
      .filter((m) => {
        if (licenseFilter !== 'ALL' && m.licenseClass !== licenseFilter) return false;
        const hay = `${m.brandName} ${m.name} ${m.bodyLabel} ${m.engineCc ?? ''}cc`.toLocaleLowerCase('tr-TR');
        return hay.includes(q);
      })
      .slice(0, 12);
  }, [step, brandSearch.debouncedQuery, catalog.models, licenseFilter]);

  // Per-brand model counts respecting active license filter
  const brandCountsMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of catalog.models) {
      if (licenseFilter !== 'ALL' && m.licenseClass !== licenseFilter) continue;
      map.set(m.brandSlug, (map.get(m.brandSlug) ?? 0) + 1);
    }
    return map;
  }, [catalog.models, licenseFilter]);

  const getBrandModelCount = useCallback(
    (b: MotoBrandSummary) =>
      licenseFilter === 'ALL' ? b.modelCount : (brandCountsMap.get(b.slug) ?? 0),
    [licenseFilter, brandCountsMap]
  );

  const filteredBrands = useMemo(() => {
    const list = brandSearch.results
      .map((r) => r.item)
      .filter((b) => (licenseFilter === 'ALL' ? true : getBrandModelCount(b) > 0));

    if (brandSort === 'name') return list;
    return [...list].sort((a, b) => {
      if (brandSort === 'price-asc') {
        return (a.minPrice ?? Infinity) - (b.minPrice ?? Infinity);
      }
      const countA = getBrandModelCount(a);
      const countB = getBrandModelCount(b);
      return brandSort === 'models-desc' ? countB - countA : countA - countB;
    });
  }, [brandSearch.results, brandSort, licenseFilter, getBrandModelCount]);

  const availableBodies = useMemo(() => {
    const set = new Set<string>();
    for (const m of brandModels) {
      if (licenseFilter !== 'ALL' && m.licenseClass !== licenseFilter) continue;
      if (m.bodyType) set.add(m.bodyType);
    }
    return BODY_ORDER.filter((b) => set.has(b));
  }, [brandModels, licenseFilter]);

  const brandCampaignCount = useMemo(
    () => brandModels.filter((m) => m.hasCampaign).length,
    [brandModels]
  );

  const filteredModels = useMemo(() => {
    return modelSearch.results
      .map((r) => r.item)
      .filter((m) => {
        if (licenseFilter !== 'ALL' && m.licenseClass !== licenseFilter) return false;
        if (bodyFilter !== 'ALL' && m.bodyType !== bodyFilter) return false;
        if (onlyCampaign && !m.hasCampaign) return false;
        return true;
      });
  }, [modelSearch.results, licenseFilter, bodyFilter, onlyCampaign]);

  const totalModels = useMemo(
    () => filteredBrands.reduce((acc, b) => acc + getBrandModelCount(b), 0),
    [filteredBrands, getBrandModelCount]
  );

  const sortModels = useCallback(
    (list: MotoModelCard[]) => {
      if (modelSort === 'name') {
        return [...list].sort((a, b) => a.name.localeCompare(b.name, 'tr'));
      }
      return [...list].sort((a, b) => {
        if (modelSort === 'price-asc') return a.minPrice - b.minPrice;
        if (modelSort === 'price-desc') return b.minPrice - a.minPrice;
        if (modelSort === 'cc-desc') return (b.engineCc ?? 0) - (a.engineCc ?? 0) || a.minPrice - b.minPrice;
        return b.discountPct - a.discountPct || a.minPrice - b.minPrice;
      });
    },
    [modelSort]
  );

  // Group brand's models cleanly by Motorcycle Body Type (Scooter, Naked, Touring, etc.)
  const groupedModels = useMemo(() => {
    const groups: Record<string, MotoModelCard[]> = {};
    for (const m of filteredModels) {
      const key = m.bodyType || 'Commuter';
      if (!groups[key]) groups[key] = [];
      groups[key].push(m);
    }
    const orderedKeys = [
      ...BODY_ORDER.filter((k) => groups[k]?.length),
      ...Object.keys(groups).filter((k) => !(BODY_ORDER as readonly string[]).includes(k)),
    ];
    return orderedKeys.map((key) => ({
      key,
      label: BODY_LABELS[key] ?? key,
      models: sortModels(groups[key]),
    }));
  }, [filteredModels, sortModels]);

  // Hydrate FavoriteButton status for displayed brand models
  const favoriteIdsQuery = useMemo(() => {
    if (step !== 'model' || brandModels.length === 0) return null;
    return brandModels.map((m) => m.id).join(',');
  }, [step, brandModels]);

  const { isAuthenticated } = useAuth();
  const { data: favoriteStatusData } = useSWR<FavoriteMapResponse>(
    isAuthenticated && favoriteIdsQuery ? `/api/favorites/check?modelIds=${favoriteIdsQuery}` : null,
    (url: string) => fetch(url).then((r) => r.json()),
    { revalidateOnFocus: false, dedupingInterval: 30_000 }
  );
  const favoriteStatusMap = favoriteStatusData?.favorites ?? {};

  const handleBrandSelect = useCallback(
    (brand: MotoBrandSummary) => {
      setBodyFilter('ALL');
      setOnlyCampaign(false);
      setExpandedModelId(null);
      setOptimisticNav({ fromUrl: urlBrandSlug, targetSlug: brand.slug });
      if (urlBrandSlug !== brand.slug) {
        const params = new URLSearchParams();
        params.set('brand', brand.slug);
        if (licenseFilter !== 'ALL') params.set('license', licenseFilter);
        router.push(`/motosiklet?${params.toString()}`, { scroll: false });
      }
    },
    [router, urlBrandSlug, licenseFilter]
  );

  const handleModelSelect = useCallback(
    (brandSlug: string, modelSlug: string) => {
      triggerRouteStart();
      router.push(`/motosiklet/${brandSlug}/${modelSlug}`);
    },
    [router]
  );

  const handleBack = (e?: React.MouseEvent) => {
    e?.preventDefault();
    setBodyFilter('ALL');
    setOnlyCampaign(false);
    setExpandedModelId(null);
    brandSearch.setQuery('');
    modelSearch.setQuery('');
    if (prevAppPath) {
      setOptimisticNav(null);
      triggerRouteStart();
      router.back();
      return;
    }
    setOptimisticNav({ fromUrl: urlBrandSlug, targetSlug: null });
    router.push('/motosiklet', { scroll: false });
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
      if (sortRef.current && !sortRef.current.contains(e.target as Node)) {
        setSortOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const activeQuery =
    step === 'brand' ? brandSearch.debouncedQuery : modelSearch.debouncedQuery;

  const showSearchDropdown =
    searchFocused &&
    activeQuery.length >= 1 &&
    (step === 'brand'
      ? filteredBrands.length > 0 || globalModelResults.length > 0
      : filteredModels.length > 0);

  const handleSearchSubmit = useCallback(() => {
    gridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const hasNoResults = useMemo(() => {
    if (!activeQuery) return false;
    return step === 'brand'
      ? filteredBrands.length === 0 && globalModelResults.length === 0
      : filteredModels.length === 0;
  }, [step, activeQuery, filteredBrands.length, globalModelResults.length, filteredModels.length]);

  return (
    <div className="mk">
      {/* Hero Header (Exact same rhythm & polish as /markalar) */}
      <section className="mk-hero">
        <div className="mk-hero__content">
          {step === 'model' && selectedBrand && (
            <div className="mk-moto-topbar">
              <button type="button" onClick={handleBack} className="mk-back">
                <ArrowLeft size={16} />
                <span>{backButtonLabel}</span>
              </button>
              {prevAppPath && !cameFromMotoList && (
                <Link
                  href="/motosiklet"
                  className="mk-table-link"
                  onClick={() => setOptimisticNav({ fromUrl: urlBrandSlug, targetSlug: null })}
                >
                  <span>Tüm Markalar</span>
                </Link>
              )}
              <Link
                href={`/motosiklet/${selectedBrand.slug}`}
                className="mk-table-link"
              >
                <span>Tam Fiyat Tablosu</span>
                <ArrowUpRight size={14} />
              </Link>
            </div>
          )}

          {step === 'model' && selectedBrand && (
            <div className="mk-moto-hero-logo">
              <BrandLogo name={selectedBrand.name} slug={selectedBrand.slug} />
            </div>
          )}

          <h1 className="mk-hero__title">
            {step === 'brand' ? (
              <>Motosiklet Markaları</>
            ) : (
              <>{selectedBrand?.name}</>
            )}
          </h1>

          <p className="mk-hero__sub">
            {step === 'brand'
              ? `${filteredBrands.length} marka · ${totalModels}+ sıfır motosiklet ve scooter modeli`
              : `${filteredModels.length} model${
                  selectedBrand?.minPrice
                    ? ` · ${PRICE_FORMATTER.format(selectedBrand.minPrice)}'den başlayan fiyatlarla`
                    : ''
                }`}
          </p>

          {/* Ehliyet Sınıfı Segmented Switch (Mirrors Binek / Hafif Ticari switch on /markalar) */}
          <div className="mk-cat-switch" role="tablist" aria-label="Ehliyet sınıfı">
            {(
              [
                { key: 'ALL', label: 'Tüm Sınıflar' },
                { key: 'B', label: 'B (50cc)' },
                { key: 'A1', label: 'A1 (≤125cc)' },
                { key: 'A2', label: 'A2' },
                { key: 'A', label: 'A (Sınırsız)' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={licenseFilter === tab.key}
                title={
                  tab.key === 'ALL'
                    ? 'Tüm motosiklet sınıfları'
                    : MOTO_LICENSE_META[tab.key].desc
                }
                className={`mk-cat-btn${licenseFilter === tab.key ? ' mk-cat-btn--on' : ''}`}
                onClick={() => {
                  setLicenseFilter(tab.key);
                  setBodyFilter('ALL');
                }}
              >
                {tab.key !== 'ALL' && <ShieldCheck size={13} />}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          {/* Body Type Chips & Campaign Toggle when viewing a Brand's Models */}
          {step === 'model' && (availableBodies.length > 1 || brandCampaignCount > 0) && (
            <div className="mk-body-chips">
              {availableBodies.length > 1 && (
                <>
                  <button
                    type="button"
                    className={`mk-body-chip${bodyFilter === 'ALL' ? ' mk-body-chip--on' : ''}`}
                    onClick={() => setBodyFilter('ALL')}
                  >
                    Tüm Tipler
                  </button>
                  {availableBodies.map((bt) => (
                    <button
                      key={bt}
                      type="button"
                      className={`mk-body-chip${bodyFilter === bt ? ' mk-body-chip--on' : ''}`}
                      onClick={() => setBodyFilter(bt)}
                    >
                      {BODY_LABELS[bt] ?? bt}
                    </button>
                  ))}
                </>
              )}
              {brandCampaignCount > 0 && (
                <button
                  type="button"
                  className={`mk-body-chip mk-body-chip--camp${onlyCampaign ? ' mk-body-chip--camp-on' : ''}`}
                  onClick={() => setOnlyCampaign((v) => !v)}
                >
                  <Tag size={12} /> Kampanyalı ({brandCampaignCount})
                </button>
              )}
            </div>
          )}

          {/* Search Input with Live Dropdown */}
          <div className="mk-hero__search" ref={searchWrapRef}>
            <SearchInput
              value={step === 'brand' ? brandSearch.query : modelSearch.query}
              onChange={step === 'brand' ? brandSearch.setQuery : modelSearch.setQuery}
              onSubmit={handleSearchSubmit}
              onFocusChange={setSearchFocused}
              placeholder={
                step === 'brand'
                  ? 'Motosiklet markası veya model ara... (PCX, MT-07, Duke)'
                  : `${selectedBrand?.name} modeli ara...`
              }
              autoFocus={false}
            />
            {showSearchDropdown && (
              <div className="sr-dropdown">
                {step === 'brand' ? (
                  <>
                    {filteredBrands.length > 0 && (
                      <>
                        <div className="sr-dropdown__header">Motosiklet Markaları</div>
                        {filteredBrands.slice(0, 5).map((brand) => (
                          <button
                            key={brand.id}
                            type="button"
                            className="sr-dropdown__item"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleBrandSelect(brand);
                              brandSearch.clearQuery();
                              setSearchFocused(false);
                            }}
                          >
                            <BrandLogo name={brand.name} slug={brand.slug} />
                            <div className="sr-dropdown__item-info">
                              <span className="sr-dropdown__item-name">
                                <HighlightedText
                                  text={brand.name}
                                  query={brandSearch.debouncedQuery}
                                />
                              </span>
                              <span className="sr-dropdown__item-meta">
                                {getBrandModelCount(brand)} model
                              </span>
                            </div>
                            <ArrowRight size={14} className="sr-dropdown__arrow" />
                          </button>
                        ))}
                      </>
                    )}
                    {globalModelResults.length > 0 && (
                      <>
                        <div className="sr-dropdown__header">Motosiklet Modelleri</div>
                        {globalModelResults.slice(0, 6).map((m) => (
                          <button
                            key={`gm-${m.id}`}
                            type="button"
                            className="sr-dropdown__item"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleModelSelect(m.brandSlug, m.slug);
                              setSearchFocused(false);
                            }}
                          >
                            <div className="sr-dropdown__model-icon">
                              <Bike size={16} />
                            </div>
                            <div className="sr-dropdown__item-info">
                              <span className="sr-dropdown__item-name">
                                <HighlightedText
                                  text={`${m.brandName} ${m.name}`}
                                  query={brandSearch.debouncedQuery}
                                />
                              </span>
                              <span className="sr-dropdown__item-meta">
                                {m.bodyLabel}
                                {m.engineCc ? ` · ${m.engineCc} cc` : ''} · {m.licenseClass} ·{' '}
                                {PRICE_FORMATTER.format(m.minPrice)}
                              </span>
                            </div>
                            <span className="sr-dropdown__badge">Fiyatı Gör</span>
                          </button>
                        ))}
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <div className="sr-dropdown__header">{selectedBrand?.name} Modelleri</div>
                    {filteredModels.slice(0, 8).map((model) => (
                      <button
                        key={model.id}
                        type="button"
                        className="sr-dropdown__item"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          handleModelSelect(model.brandSlug, model.slug);
                          setSearchFocused(false);
                        }}
                      >
                        <div className="sr-dropdown__model-icon">
                          <Bike size={16} />
                        </div>
                        <div className="sr-dropdown__item-info">
                          <span className="sr-dropdown__item-name">
                            <HighlightedText
                              text={model.name}
                              query={modelSearch.debouncedQuery}
                            />
                          </span>
                          <span className="sr-dropdown__item-meta">
                            {model.bodyLabel} · {PRICE_FORMATTER.format(model.minPrice)}
                          </span>
                        </div>
                        <span className="sr-dropdown__badge">Fiyatı Gör</span>
                      </button>
                    ))}
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Main Grid Section */}
      <section className="mk-grid-wrap" ref={gridRef}>
        <div className="mk-sort-bar" ref={sortRef}>
          <div className="mk-sort-bar__label">
            <ArrowUpDown size={14} />
            <span>Sıralama</span>
          </div>
          <div className="mk-sort-dd">
            <button
              type="button"
              className={`mk-sort-dd__trigger${sortOpen ? ' mk-sort-dd__trigger--open' : ''}`}
              onClick={() => setSortOpen((o) => !o)}
            >
              {step === 'brand' ? (
                <span>
                  {
                    {
                      name: 'İsim (A-Z)',
                      'models-desc': 'Model Sayısı (Çoktan Aza)',
                      'models-asc': 'Model Sayısı (Azdan Çoğa)',
                      'price-asc': 'Başlangıç Fiyatı (En Uygun)',
                    }[brandSort]
                  }
                </span>
              ) : (
                <span>
                  {
                    {
                      name: 'İsim (A-Z)',
                      'price-asc': 'Ucuzdan Pahalıya',
                      'price-desc': 'Pahalıdan Ucuza',
                      'cc-desc': 'Motor Hacmi (Yüksek CC)',
                      discount: 'Önce Kampanyalılar',
                    }[modelSort]
                  }
                </span>
              )}
              <ChevronDown size={14} className="mk-sort-dd__chev" />
            </button>

            {sortOpen && (
              <div className="mk-sort-dd__menu">
                {step === 'brand'
                  ? (
                      [
                        { value: 'name', label: 'İsim (A-Z)' },
                        { value: 'models-desc', label: 'Model Sayısı (Çoktan Aza)' },
                        { value: 'models-asc', label: 'Model Sayısı (Azdan Çoğa)' },
                        { value: 'price-asc', label: 'Başlangıç Fiyatı (En Uygun)' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        className={`mk-sort-dd__item${
                          brandSort === opt.value ? ' mk-sort-dd__item--on' : ''
                        }`}
                        onClick={() => {
                          setBrandSort(opt.value);
                          setSortOpen(false);
                        }}
                      >
                        {opt.label}
                        {brandSort === opt.value && <span className="mk-sort-dd__check">✓</span>}
                      </button>
                    ))
                  : (
                      [
                        { value: 'name', label: 'İsim (A-Z)' },
                        { value: 'price-asc', label: 'Ucuzdan Pahalıya' },
                        { value: 'price-desc', label: 'Pahalıdan Ucuza' },
                        { value: 'cc-desc', label: 'Motor Hacmi (Yüksek CC)' },
                        { value: 'discount', label: 'Önce Kampanyalılar' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        className={`mk-sort-dd__item${
                          modelSort === opt.value ? ' mk-sort-dd__item--on' : ''
                        }`}
                        onClick={() => {
                          setModelSort(opt.value);
                          setSortOpen(false);
                        }}
                      >
                        {opt.label}
                        {modelSort === opt.value && <span className="mk-sort-dd__check">✓</span>}
                      </button>
                    ))}
              </div>
            )}
          </div>
        </div>

        {activeQuery && (
          <div className="mk-result-info">
            <Search size={14} />
            <span>
              &quot;{activeQuery}&quot; için{' '}
              {step === 'brand'
                ? filteredBrands.length + globalModelResults.length
                : filteredModels.length}{' '}
              sonuç
            </span>
          </div>
        )}

        {hasNoResults && (
          <div className="mk-empty">
            <Search size={32} strokeWidth={1.2} />
            <p>&quot;{activeQuery}&quot; için sonuç bulunamadı</p>
          </div>
        )}

        <div className={step === 'brand' ? 'mk-grid' : 'mk-model-groups'}>
          {step === 'brand' ? (
            <>
              {filteredBrands.map((brand, i) => {
                const brandTheme = getBrandTheme(brand.name, brand.slug);
                const count = getBrandModelCount(brand);
                return (
                  <button
                    key={brand.id}
                    type="button"
                    className="mk-card"
                    onClick={() => {
                      handleBrandSelect(brand);
                      brandSearch.clearQuery();
                    }}
                    style={{
                      animationDelay: `${Math.min(i * 8, 120)}ms`,
                      ['--brand-color' as string]: brandTheme.primary,
                    }}
                  >
                    <div className="mk-card__logo">
                      <BrandLogo name={brand.name} slug={brand.slug} />
                    </div>
                    <span className="mk-card__name">
                      {brandSearch.debouncedQuery ? (
                        <HighlightedText
                          text={brand.name}
                          query={brandSearch.debouncedQuery}
                        />
                      ) : (
                        brand.name
                      )}
                    </span>
                    <span className="mk-card__count">
                      {count} model
                    </span>
                  </button>
                );
              })}

              {globalModelResults.length > 0 && brandSearch.debouncedQuery && (
                <>
                  {filteredBrands.length > 0 && (
                    <div className="mk-divider">
                      <span>Modeller</span>
                    </div>
                  )}
                  {globalModelResults.map((m, i) => (
                    <button
                      key={`gm-grid-${m.id}`}
                      type="button"
                      className="mk-card mk-card--model"
                      onClick={() => handleModelSelect(m.brandSlug, m.slug)}
                      style={{ animationDelay: `${Math.min(i * 8, 120)}ms` }}
                    >
                      <div className="mk-card__logo mk-card__logo--model">
                        <Bike size={22} />
                      </div>
                      <span className="mk-card__name">
                        <HighlightedText
                          text={`${m.brandName} ${m.name}`}
                          query={brandSearch.debouncedQuery}
                        />
                      </span>
                      <span className="mk-card__count">
                        {m.bodyLabel} · {PRICE_FORMATTER.format(m.minPrice)}
                      </span>
                    </button>
                  ))}
                </>
              )}
            </>
          ) : groupedModels.length === 0 ? (
            <div className="mk-empty">
              <Bike size={34} strokeWidth={1.2} />
              <p>Seçilen filtreye uygun {selectedBrand?.name} modeli bulunamadı</p>
              <button
                type="button"
                className="mk-reset-btn"
                onClick={() => {
                  setLicenseFilter('ALL');
                  setBodyFilter('ALL');
                  setOnlyCampaign(false);
                  modelSearch.clearQuery();
                }}
              >
                Filtreleri Temizle
              </button>
            </div>
          ) : (
            <>
              {groupedModels.map(({ key, label, models: groupModels }) => (
                <div key={key} className="mk-fuel-group">
                  <div className="mk-fuel-group__header">
                    <span className="mk-fuel-group__icon">
                      <Bike size={15} />
                    </span>
                    <span className="mk-fuel-group__label">{label}</span>
                    <span className="mk-fuel-group__count">{groupModels.length}</span>
                  </div>
                  <div className="mk-grid mk-grid--models">
                    {groupModels.map((model, i) => {
                      const isExpanded = expandedModelId === model.id;
                      const detailHref = `/motosiklet/${model.brandSlug}/${model.slug}`;
                      return (
                        <div
                          key={model.id}
                          className={`mk-model${isExpanded ? ' mk-model--expanded' : ''}`}
                          style={{ animationDelay: `${Math.min(i * 10, 140)}ms` }}
                        >
                          <div
                            className="mk-model__row"
                            onClick={() => handleModelSelect(model.brandSlug, model.slug)}
                            onMouseEnter={() => router.prefetch(detailHref)}
                            onFocus={() => router.prefetch(detailHref)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleModelSelect(model.brandSlug, model.slug);
                              }
                            }}
                            role="button"
                            tabIndex={0}
                          >
                            <div
                              className="mk-model__fav"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <FavoriteButton
                                modelId={model.id}
                                isInitialFavorite={!!favoriteStatusMap[model.id]}
                              />
                            </div>
                            <div
                              className="mk-model__actions"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <PriceChartButton
                                expanded={isExpanded}
                                onToggle={() =>
                                  setExpandedModelId(isExpanded ? null : model.id)
                                }
                                size="sm"
                              />
                            </div>
                            <div
                              className="mk-model__img"
                              style={{ position: 'relative', overflow: 'hidden' }}
                            >
                              {model.imageUrl && !brokenImages[model.id] ? (
                                <Image
                                  src={toCardThumbUrl(model.imageUrl) ?? model.imageUrl}
                                  alt={`${model.brandName} ${model.name}`}
                                  fill
                                  sizes="(max-width: 768px) 100vw, 320px"
                                  loading={i < 4 ? 'eager' : 'lazy'}
                                  style={{ objectFit: 'contain' }}
                                  unoptimized
                                  onError={() =>
                                    setBrokenImages((prev) => ({ ...prev, [model.id]: true }))
                                  }
                                />
                              ) : (
                                <Bike size={46} strokeWidth={1.1} opacity={0.3} />
                              )}
                            </div>
                            <div className="mk-model__bottom">
                              <div className="mk-model__meta-row">
                                <span className="mk-model__name">
                                  {modelSearch.debouncedQuery ? (
                                    <HighlightedText
                                      text={model.name}
                                      query={modelSearch.debouncedQuery}
                                    />
                                  ) : (
                                    model.name
                                  )}
                                </span>
                                <div className="mk-model__tags">
                                  <span
                                    className="mk-model__tag"
                                    title={MOTO_LICENSE_META[model.licenseClass].desc}
                                  >
                                    {model.licenseClass}
                                  </span>
                                  {model.engineCc && (
                                    <span className="mk-model__tag">{model.engineCc} cc</span>
                                  )}
                                  {model.fuel === 'Elektrik' && (
                                    <span className="mk-model__tag mk-model__tag--ev">
                                      <Zap size={10} /> Elektrik
                                    </span>
                                  )}
                                  {model.hasCampaign && (
                                    <span className="mk-model__tag mk-model__tag--camp">
                                      Kampanya
                                    </span>
                                  )}
                                </div>
                              </div>
                              <span className="mk-model__price">
                                {PRICE_FORMATTER.format(model.minPrice)}&apos;den
                              </span>
                            </div>
                          </div>
                          {isExpanded && (
                            <div className="mk-model__chart-area">
                              <PriceHistoryChart modelId={model.id} compact={false} />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      </section>

      <style jsx>{`
        .mk-moto-topbar {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 0.75rem;
          flex-wrap: wrap;
          margin-bottom: 0.65rem;
        }
        .mk-table-link {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 0.42rem 0.85rem;
          border-radius: 99px;
          border: 1px solid var(--border-subtle);
          background: var(--bg-glass);
          color: var(--fg-secondary);
          font-size: 0.78rem;
          font-weight: 600;
          text-decoration: none;
          transition: border-color 0.15s, color 0.15s;
        }
        .mk-table-link:hover {
          border-color: var(--border-highlight);
          color: var(--fg-primary);
        }
        .mk-moto-hero-logo {
          display: flex;
          justify-content: center;
          margin: 0 auto 0.55rem;
        }
        .mk-moto-hero-logo :global(.card-icon),
        .mk-moto-hero-logo :global(.card-icon.brand-logo-box--wide) {
          width: auto;
          max-width: 128px;
          height: 42px;
        }
        .mk-cat-switch {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 4px;
          margin: 0.85rem auto 0.35rem;
          border-radius: 12px;
          background: var(--bg-glass);
          border: 1px solid var(--border-subtle);
          flex-wrap: wrap;
          justify-content: center;
        }
        .mk-cat-btn {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 0.44rem 0.85rem;
          border-radius: 9px;
          border: none;
          background: transparent;
          color: var(--fg-secondary);
          font-size: 0.79rem;
          font-weight: 600;
          cursor: pointer;
          transition: background 0.15s, color 0.15s;
        }
        .mk-cat-btn:not(.mk-cat-btn--on):hover {
          color: var(--fg-primary);
        }
        .mk-cat-btn.mk-cat-btn--on,
        .mk-cat-btn.mk-cat-btn--on:hover {
          background: var(--fg-primary);
          color: var(--bg-main);
          font-weight: 700;
        }
        .mk-body-chips {
          display: flex;
          flex-wrap: wrap;
          justify-content: center;
          gap: 6px;
          margin: 0.4rem auto 0.5rem;
        }
        .mk-body-chip {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 0.34rem 0.72rem;
          border-radius: 99px;
          border: 1px solid var(--border-subtle);
          background: var(--bg-glass);
          color: var(--fg-secondary);
          font-size: 0.74rem;
          font-weight: 600;
          cursor: pointer;
          transition: border-color 0.15s, color 0.15s, background-color 0.15s;
        }
        .mk-body-chip:not(.mk-body-chip--on):not(.mk-body-chip--camp-on):hover {
          border-color: var(--border-highlight);
          color: var(--fg-primary);
        }
        .mk-body-chip.mk-body-chip--on,
        .mk-body-chip.mk-body-chip--on:hover {
          border-color: var(--fg-primary);
          background: var(--fg-primary);
          color: var(--bg-main);
        }
        .mk-body-chip--camp {
          color: var(--accent-success);
          border-color: rgba(16, 185, 129, 0.32);
        }
        .mk-body-chip.mk-body-chip--camp-on,
        .mk-body-chip.mk-body-chip--camp-on:hover {
          background: #10b981;
          border-color: #10b981;
          color: #042f20;
        }
        :global([data-theme='light']) .mk-body-chip.mk-body-chip--camp-on,
        :global([data-theme='light']) .mk-body-chip.mk-body-chip--camp-on:hover {
          background: #047857;
          border-color: #047857;
          color: #ffffff;
        }
        .mk-model__meta-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
          width: 100%;
          flex-wrap: wrap;
        }
        .mk-model__tags {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          flex-wrap: wrap;
        }
        .mk-model__tag {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          font-size: 0.66rem;
          font-weight: 600;
          padding: 2px 6px;
          border-radius: 6px;
          border: 1px solid var(--border-subtle);
          color: var(--fg-muted);
          background: var(--bg-surface);
        }
        .mk-model__tag--camp,
        .mk-model__tag--ev {
          color: var(--accent-success);
          border-color: rgba(16, 185, 129, 0.32);
        }
        .mk-reset-btn {
          margin-top: 0.75rem;
          padding: 0.5rem 1rem;
          border-radius: 10px;
          border: 1px solid var(--border-subtle);
          background: var(--fg-primary);
          color: var(--bg-main);
          font-size: 0.8rem;
          font-weight: 700;
          cursor: pointer;
        }
      `}</style>
    </div>
  );
}

export default function MotoHubClient({ catalog }: { catalog: MotoCatalogSummary }) {
  return (
    <Suspense
      fallback={
        <div className="container center-screen">
          <div className="loading-spinner" />
        </div>
      }
    >
      <MotoHubContent catalog={catalog} />
    </Suspense>
  );
}

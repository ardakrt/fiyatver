'use client';

import { useState, useEffect, Suspense, useMemo, useRef, useCallback, useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { BrandLogo } from '@/components/BrandLogo';
import { getBrandTheme } from '@/lib/brand-colors';
import {
  describeRouteLabel,
  getNavHistorySnapshot,
  getServerNavHistorySnapshot,
  subscribeNavHistory,
} from '@/lib/nav-history';
import { triggerRouteStart } from '@/lib/route-transition';
import { SearchInput } from '@/components/SearchInput';
import { useSearch } from '@/hooks/useSearch';
import { ArrowLeft, ArrowRight, Car, Search, Zap, Fuel, Droplets, Leaf, ArrowUpDown, ChevronDown, Truck } from 'lucide-react';
import { BODY_TYPE_LABELS } from '@/lib/vehicle-specs';
import { toCardThumbUrl } from '@/lib/media-thumb';
import FavoriteButton from '@/components/FavoriteButton';
import PriceChartButton from '@/components/PriceChartButton';
import useSWR, { preload } from 'swr';
import { useAuth } from '@/components/AuthProvider';
import Image from 'next/image';

const PriceHistoryChart = dynamic(() => import('@/components/PriceHistoryChart'), {
  ssr: false,
  loading: () => <div className="ph-chart ph-chart--loading"><span>Grafik hazırlanıyor...</span></div>,
});

interface Brand {
  id: string;
  name: string;
  slug: string;
  _count?: { models: number };
  binekCount?: number;
  ticariCount?: number;
}

interface Model {
  id: string;
  name: string;
  slug: string;
  imageUrl?: string | null;
  vehicleCategory?: 'Binek' | 'Ticari' | string;
  bodyType?: string | null;
  trunkVolumeL?: number | null;
  maxPowerHp?: number | null;
  maxRangeKm?: number | null;
  fuelCategory?: string;
  minPrice?: number | null;
}

interface SearchModelResult {
  type: string;
  label: string;
  sub?: string;
  href: string;
}

interface FavoriteMapResponse {
  favorites: Record<string, boolean>;
}

type Step = 'brand' | 'model';

const BRAND_SEARCH_KEYS: (keyof Brand)[] = ['name'];
const MODEL_SEARCH_KEYS: (keyof Model)[] = ['name'];
const FUEL_ORDER = ['elektrikli', 'hibrit', 'dizel', 'benzinli', 'lpg'] as const;
const PRICE_FORMATTER = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  maximumFractionDigits: 0,
});

interface BrandsClientProps {
  initialBrands: Brand[];
  initialBrandSlug?: string | null;
  initialModels?: Model[];
}

function HighlightedText({ text, query }: { text: string; query: string }) {
  if (!query.trim()) return <>{text}</>;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return (
    <>
      {parts.map((part, i) =>
        part.toLowerCase() === query.toLowerCase() ? (
          <mark key={i} style={{ background: 'rgba(59,130,246,0.3)', color: 'inherit', borderRadius: 2, padding: '0 2px' }}>{part}</mark>
        ) : part
      )}
    </>
  );
}

const fetchBrandModels = (url: string): Promise<Model[]> =>
  fetch(url)
    .then((r) => r.json())
    .then((d) => (Array.isArray(d) ? d : []))
    .catch(() => []);

function BrandsContent({ initialBrands, initialBrandSlug, initialModels }: BrandsClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [brands] = useState<Brand[]>(initialBrands);
  const urlBrandSlug = searchParams.get('brand');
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
  const cameFromBrandsList = Boolean(
    prevAppPath && prevAppPath.startsWith('/markalar') && !prevAppPath.includes('brand=')
  );
  const backButtonLabel = prevAppPath ? describeRouteLabel(prevAppPath) || 'Önceki Sayfa' : 'Markalar';

  const selectedBrand = useMemo(
    () => (activeBrandSlug ? brands.find((b) => b.slug === activeBrandSlug) ?? null : null),
    [activeBrandSlug, brands]
  );
  const step: Step = selectedBrand ? 'model' : 'brand';

  const ssrFallbackModels =
    initialBrandSlug && selectedBrand?.slug === initialBrandSlug ? initialModels : undefined;

  const { data: fetchedModels, isLoading: swrLoadingModels } = useSWR<Model[]>(
    selectedBrand ? `/api/models/${selectedBrand.slug}` : null,
    fetchBrandModels,
    {
      fallbackData: ssrFallbackModels,
      revalidateOnFocus: false,
      dedupingInterval: 60_000,
    }
  );

  const models = useMemo(
    () => (selectedBrand ? (fetchedModels ?? ssrFallbackModels ?? []) : []),
    [selectedBrand, fetchedModels, ssrFallbackModels]
  );
  const loadingModels = Boolean(selectedBrand && !ssrFallbackModels && swrLoadingModels && !fetchedModels);

  const [brandSort, setBrandSort] = useState<'name' | 'models-desc' | 'models-asc'>('name');
  const [modelSort, setModelSort] = useState<'name' | 'price-asc' | 'price-desc'>('name');
  const urlCategoryParam = searchParams.get('category');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'Binek' | 'Ticari'>(() =>
    urlCategoryParam === 'Ticari' ? 'Ticari' : urlCategoryParam === 'Binek' ? 'Binek' : 'ALL'
  );
  const [bodyFilter, setBodyFilter] = useState<string>('ALL');
  const [sortOpen, setSortOpen] = useState(false);
  const [expandedModelId, setExpandedModelId] = useState<string | null>(null);
  const sortRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const [searchFocused, setSearchFocused] = useState(false);

  // Prefetch models into SWR cache on brand hover
  const handleBrandHover = useCallback((brand: Brand) => {
    void preload(`/api/models/${brand.slug}`, fetchBrandModels);
  }, []);

  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const handleBrandSelect = useCallback((brand: Brand) => {
    setOptimisticNav({ fromUrl: urlBrandSlug, targetSlug: brand.slug });
    if (urlBrandSlug !== brand.slug) {
      const params = new URLSearchParams();
      params.set('brand', brand.slug);
      if (categoryFilter !== 'ALL') params.set('category', categoryFilter);
      router.push(`/markalar?${params.toString()}`, { scroll: false });
    }
  }, [router, urlBrandSlug, categoryFilter]);

  const handleModelSelect = (model: Model) => {
    if (!selectedBrand) return;
    triggerRouteStart();
    router.push(`/fiyatlar/${selectedBrand.slug}/${model.slug}`);
  };

  const brandSearch = useSearch<Brand>({ items: brands, keys: BRAND_SEARCH_KEYS, threshold: 0.6, limit: 50, debounceMs: 100 });
  const modelSearch = useSearch<Model>({ items: models, keys: MODEL_SEARCH_KEYS, threshold: 0.6, limit: 50, debounceMs: 100 });

  const appliedUrlQueryRef = useRef<string | null>(null);
  useEffect(() => {
    const q = searchParams.get('q')?.trim() ?? '';
    if (q && appliedUrlQueryRef.current !== q) {
      appliedUrlQueryRef.current = q;
      brandSearch.setQuery(q);
    }
  }, [searchParams, brandSearch]);

  const shouldFetchGlobal = step === 'brand' && brandSearch.debouncedQuery.length >= 2;
  const { data: globalModelsData, isLoading: globalModelLoading } = useSWR(
    shouldFetchGlobal ? `/api/search?q=${encodeURIComponent(brandSearch.debouncedQuery)}` : null,
    (url: string) => fetch(url).then(r => r.json()),
    {
      revalidateOnFocus: false,
      dedupingInterval: 30_000,
      keepPreviousData: true,
    }
  );
  const globalModelResults = useMemo(() => {
    return Array.isArray(globalModelsData) ? globalModelsData.filter((r: SearchModelResult) => r.type === 'model') : [];
  }, [globalModelsData]);

  const favoriteIdsQuery = useMemo(() => {
    if (step !== 'model' || models.length === 0) return null;
    return models.map((model) => model.id).join(',');
  }, [step, models]);

  const { isAuthenticated } = useAuth();
  const { data: favoriteStatusData } = useSWR<FavoriteMapResponse>(
    isAuthenticated && favoriteIdsQuery ? `/api/favorites/check?modelIds=${favoriteIdsQuery}` : null,
    (url: string) => fetch(url).then((response) => response.json()),
    {
      revalidateOnFocus: false,
      dedupingInterval: 30_000,
    }
  );

  const favoriteStatusMap = favoriteStatusData?.favorites ?? {};

  const handleBack = (e?: React.MouseEvent) => {
    e?.preventDefault();
    brandSearch.setQuery('');
    modelSearch.setQuery('');
    if (prevAppPath) {
      setOptimisticNav(null);
      triggerRouteStart();
      router.back();
      return;
    }
    setOptimisticNav({ fromUrl: urlBrandSlug, targetSlug: null });
    router.push('/markalar', { scroll: false });
  };

  const getBrandModelCount = useCallback(
    (b: Brand) => {
      if (categoryFilter === 'Ticari') return b.ticariCount ?? 0;
      if (categoryFilter === 'Binek') return b.binekCount ?? b._count?.models ?? 0;
      return b._count?.models ?? 0;
    },
    [categoryFilter]
  );

  const filteredBrands = useMemo(() => {
    const list = brandSearch.results
      .map((r) => r.item)
      .filter((b) => (categoryFilter === 'ALL' ? true : getBrandModelCount(b) > 0));
    if (brandSort === 'name') return list;
    return [...list].sort((a, b) => {
      const countA = getBrandModelCount(a);
      const countB = getBrandModelCount(b);
      return brandSort === 'models-desc' ? countB - countA : countA - countB;
    });
  }, [brandSearch.results, brandSort, categoryFilter, getBrandModelCount]);

  const availableBodies = useMemo(() => {
    const set = new Set<string>();
    for (const m of models) {
      if (categoryFilter !== 'ALL' && (m.vehicleCategory ?? 'Binek') !== categoryFilter) continue;
      if (m.bodyType) set.add(m.bodyType);
    }
    return Array.from(set);
  }, [models, categoryFilter]);

  const filteredModels = useMemo(
    () =>
      modelSearch.results
        .map((r) => r.item)
        .filter((m) => {
          if (categoryFilter !== 'ALL' && (m.vehicleCategory ?? 'Binek') !== categoryFilter) {
            return false;
          }
          if (bodyFilter !== 'ALL' && m.bodyType !== bodyFilter) {
            return false;
          }
          return true;
        }),
    [modelSearch.results, categoryFilter, bodyFilter]
  );
  const totalModels = useMemo(
    () => filteredBrands.reduce((acc, b) => acc + getBrandModelCount(b), 0),
    [filteredBrands, getBrandModelCount]
  );

  const FUEL_LABELS: Record<string, { label: string; icon: React.ReactNode }> = {
    elektrikli: { label: 'Elektrikli', icon: <Zap size={15} /> },
    hibrit: { label: 'Hibrit', icon: <Leaf size={15} /> },
    dizel: { label: 'Dizel', icon: <Droplets size={15} /> },
    benzinli: { label: 'Benzinli', icon: <Fuel size={15} /> },
    lpg: { label: 'LPG', icon: <Fuel size={15} /> },
  };

  const sortModels = useCallback((list: Model[]) => {
    if (modelSort === 'name') return list;
    return [...list].sort((a, b) => {
      const pa = a.minPrice ?? Infinity;
      const pb = b.minPrice ?? Infinity;
      return modelSort === 'price-asc' ? pa - pb : pb - pa;
    });
  }, [modelSort]);

  const groupedModels = useMemo(() => {
    const groups: Record<string, Model[]> = {};
    for (const m of filteredModels) {
      const cat = m.fuelCategory || 'benzinli';
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(m);
    }
    return FUEL_ORDER.filter(k => groups[k]?.length).map(k => ({ key: k, models: sortModels(groups[k]) }));
  }, [filteredModels, sortModels]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) setSearchFocused(false);
      if (sortRef.current && !sortRef.current.contains(e.target as Node)) setSortOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const activeQuery = step === 'brand' ? brandSearch.debouncedQuery : modelSearch.debouncedQuery;
  const showSearchDropdown = searchFocused && activeQuery.length >= 1 && (
    step === 'brand'
      ? (filteredBrands.length > 0 || globalModelResults.length > 0 || globalModelLoading)
      : filteredModels.length > 0
  );

  const handleSearchSubmit = useCallback(() => {
    gridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const hasNoResults = useMemo(() => {
    const q = step === 'brand' ? brandSearch.debouncedQuery : modelSearch.debouncedQuery;
    if (!q) return false;
    return step === 'brand'
      ? filteredBrands.length === 0 && globalModelResults.length === 0 && !globalModelLoading
      : filteredModels.length === 0;
  }, [step, brandSearch.debouncedQuery, modelSearch.debouncedQuery, filteredBrands.length, filteredModels.length, globalModelResults.length, globalModelLoading]);

  // If loading was purely for initial brands, we don't need it anymore as we have initialBrands.
  // We only have loadingModels for the model step.

  return (
    <div className="mk">
      {/* Hero Header */}
      <section className="mk-hero">
        <div className="mk-hero__content">
          {step === 'model' && (
            <div className="mk-nav-row">
              <button type="button" onClick={handleBack} className="mk-back">
                <ArrowLeft size={16} />
                <span>{backButtonLabel}</span>
              </button>
              {prevAppPath && !cameFromBrandsList && (
                <Link
                  href="/markalar"
                  className="mk-all-brands-link"
                  onClick={() => setOptimisticNav({ fromUrl: urlBrandSlug, targetSlug: null })}
                >
                  Tüm Markalar
                </Link>
              )}
            </div>
          )}
          <h1 className="mk-hero__title">
            {step === 'brand' ? (
              <>Tüm Markalar</>
            ) : (
              <>{selectedBrand?.name}</>
            )}
          </h1>
          <p className="mk-hero__sub">
            {step === 'brand'
              ? `${filteredBrands.length} marka · ${totalModels}+ model`
              : `${filteredModels.length} model`}
          </p>

          {/* Binek / Hafif Ticari Segmented Switch */}
          <div className="mk-cat-switch" role="tablist" aria-label="Araç sınıfı">
            {([
              { key: 'ALL', label: 'Tüm Araçlar', icon: null },
              { key: 'Binek', label: 'Binek Otomobil', icon: <Car size={14} /> },
              { key: 'Ticari', label: 'Hafif Ticari', icon: <Truck size={14} /> },
            ] as const).map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={categoryFilter === tab.key}
                className={`mk-cat-btn${categoryFilter === tab.key ? ' mk-cat-btn--on' : ''}`}
                onClick={() => {
                  setCategoryFilter(tab.key);
                  setBodyFilter('ALL');
                }}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          {step === 'model' && availableBodies.length > 1 && (
            <div className="mk-body-chips">
              <button
                type="button"
                className={`mk-body-chip${bodyFilter === 'ALL' ? ' mk-body-chip--on' : ''}`}
                onClick={() => setBodyFilter('ALL')}
              >
                Tüm Gövdeler
              </button>
              {availableBodies.map((bt) => (
                <button
                  key={bt}
                  type="button"
                  className={`mk-body-chip${bodyFilter === bt ? ' mk-body-chip--on' : ''}`}
                  onClick={() => setBodyFilter(bt)}
                >
                  {BODY_TYPE_LABELS[bt as keyof typeof BODY_TYPE_LABELS] ?? bt}
                </button>
              ))}
            </div>
          )}

          {/* Search */}
          <div className="mk-hero__search" ref={searchWrapRef}>
            <SearchInput
              value={step === 'brand' ? brandSearch.query : modelSearch.query}
              onChange={step === 'brand' ? brandSearch.setQuery : modelSearch.setQuery}
              onSubmit={handleSearchSubmit}
              onFocusChange={setSearchFocused}
              placeholder={step === 'brand' ? 'Marka veya model ara...' : `${selectedBrand?.name} modeli ara...`}
              autoFocus={false}
            />
            {showSearchDropdown && (
              <div className="sr-dropdown">
                {step === 'brand' ? (
                  <>
                    {filteredBrands.length > 0 && (
                      <>
                        <div className="sr-dropdown__header">Markalar</div>
                        {filteredBrands.slice(0, 5).map(brand => (
                          <button key={brand.id} type="button" className="sr-dropdown__item"
                            onMouseEnter={() => handleBrandHover(brand)}
                            onMouseDown={(e) => { e.preventDefault(); handleBrandSelect(brand); brandSearch.clearQuery(); setSearchFocused(false); }}>
                            <BrandLogo name={brand.name} slug={brand.slug} />
                            <div className="sr-dropdown__item-info">
                              <span className="sr-dropdown__item-name"><HighlightedText text={brand.name} query={brandSearch.debouncedQuery} /></span>
                              <span className="sr-dropdown__item-meta">{brand._count?.models || 0} model</span>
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
                          <button key={`gm-${result.href}-${i}`} type="button" className="sr-dropdown__item"
                            onMouseDown={(e) => { e.preventDefault(); router.push(result.href); setSearchFocused(false); }}>
                            <div className="sr-dropdown__model-icon"><Car size={16} /></div>
                            <div className="sr-dropdown__item-info">
                              <span className="sr-dropdown__item-name"><HighlightedText text={result.label} query={brandSearch.debouncedQuery} /></span>
                              <span className="sr-dropdown__item-meta">{result.sub}</span>
                            </div>
                            <span className="sr-dropdown__badge">Fiyatı Gör</span>
                          </button>
                        ))}
                      </>
                    )}
                    {globalModelLoading && filteredBrands.length === 0 && (
                      <div className="sr-dropdown__loading">Aranıyor...</div>
                    )}
                  </>
                ) : (
                  <>
                    <div className="sr-dropdown__header">{selectedBrand?.name} Modelleri</div>
                    {filteredModels.slice(0, 8).map(model => (
                      <button key={model.id} type="button" className="sr-dropdown__item"
                        onMouseDown={(e) => { e.preventDefault(); handleModelSelect(model); setSearchFocused(false); }}>
                        <div className="sr-dropdown__model-icon"><Car size={16} /></div>
                        <div className="sr-dropdown__item-info">
                          <span className="sr-dropdown__item-name"><HighlightedText text={model.name} query={modelSearch.debouncedQuery} /></span>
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

      {/* Grid */}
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
              onClick={() => setSortOpen(o => !o)}
            >
              {step === 'brand' ? (
                <span>{{ name: 'İsim (A-Z)', 'models-desc': 'Model Sayısı (Çoktan Aza)', 'models-asc': 'Model Sayısı (Azdan Çoğa)' }[brandSort]}</span>
              ) : (
                <span>{{ name: 'İsim (A-Z)', 'price-asc': 'Ucuzdan Pahalıya', 'price-desc': 'Pahalıdan Ucuza' }[modelSort]}</span>
              )}
              <ChevronDown size={14} className="mk-sort-dd__chev" />
            </button>
            {sortOpen && (
              <div className="mk-sort-dd__menu">
                {step === 'brand' ? (
                  ([
                    { value: 'name', label: 'İsim (A-Z)' },
                    { value: 'models-desc', label: 'Model Sayısı (Çoktan Aza)' },
                    { value: 'models-asc', label: 'Model Sayısı (Azdan Çoğa)' },
                  ] as const).map(opt => (
                    <button
                      key={opt.value}
                      type="button"
                      className={`mk-sort-dd__item${brandSort === opt.value ? ' mk-sort-dd__item--on' : ''}`}
                      onClick={() => { setBrandSort(opt.value); setSortOpen(false); }}
                    >
                      {opt.label}
                      {brandSort === opt.value && <span className="mk-sort-dd__check">✓</span>}
                    </button>
                  ))
                ) : (
                  ([
                    { value: 'name', label: 'İsim (A-Z)' },
                    { value: 'price-asc', label: 'Ucuzdan Pahalıya' },
                    { value: 'price-desc', label: 'Pahalıdan Ucuza' },
                  ] as const).map(opt => (
                    <button
                      key={opt.value}
                      type="button"
                      className={`mk-sort-dd__item${modelSort === opt.value ? ' mk-sort-dd__item--on' : ''}`}
                      onClick={() => { setModelSort(opt.value); setSortOpen(false); }}
                    >
                      {opt.label}
                      {modelSort === opt.value && <span className="mk-sort-dd__check">✓</span>}
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        {activeQuery && (
          <div className="mk-result-info">
            <Search size={14} />
            <span>&quot;{activeQuery}&quot; için {step === 'brand' ? filteredBrands.length + globalModelResults.length : filteredModels.length} sonuç</span>
          </div>
        )}

        {hasNoResults && (
          <div className="mk-empty">
            <Search size={32} strokeWidth={1.2} />
            <p>&quot;{activeQuery}&quot; için sonuç bulunamadı</p>
          </div>
        )}

        {loadingModels ? (
          <div className="mk-models-loader">
            <div className="mk-models-loader__car">
              <Car size={36} strokeWidth={1.5} />
              <div className="mk-models-loader__ring"></div>
            </div>
            <div className="mk-models-loader__text">Modeller yükleniyor...</div>
          </div>
        ) : (
          <div className={step === 'brand' ? 'mk-grid' : 'mk-model-groups'}>
            {step === 'brand' ? (
              <>
                {filteredBrands.map((brand, i) => {
                  const brandTheme = getBrandTheme(brand.name, brand.slug);
                  return (
                    <button
                      key={brand.id}
                      className="mk-card"
                      onClick={() => { handleBrandSelect(brand); brandSearch.clearQuery(); }}
                      onMouseEnter={() => handleBrandHover(brand)}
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
                          <HighlightedText text={brand.name} query={brandSearch.debouncedQuery} />
                        ) : (
                          brand.name
                        )}
                      </span>
                      <span className="mk-card__count">{getBrandModelCount(brand)} model</span>
                    </button>
                  );
                })}
                {globalModelResults.length > 0 && brandSearch.debouncedQuery && (
                  <>
                    {filteredBrands.length > 0 && <div className="mk-divider"><span>Modeller</span></div>}
                    {globalModelResults.map((result, i) => (
                      <button key={`gm-grid-${result.href}-${i}`} className="mk-card mk-card--model" onClick={() => router.push(result.href)}
                        style={{ animationDelay: `${Math.min(i * 8, 120)}ms` }}>
                        <div className="mk-card__logo mk-card__logo--model"><Car size={20} /></div>
                        <span className="mk-card__name"><HighlightedText text={result.label} query={brandSearch.debouncedQuery} /></span>
                        <span className="mk-card__count">{result.sub}</span>
                      </button>
                    ))}
                  </>
                )}
              </>
            ) : (
              <>
                {groupedModels.map(({ key, models: groupModels }) => (
                  <div key={key} className="mk-fuel-group">
                    <div className="mk-fuel-group__header">
                      <span className="mk-fuel-group__icon">{FUEL_LABELS[key]?.icon}</span>
                      <span className="mk-fuel-group__label">{FUEL_LABELS[key]?.label || key}</span>
                      <span className="mk-fuel-group__count">{groupModels.length}</span>
                    </div>
                    <div className="mk-grid mk-grid--models">
                      {groupModels.map((model, i) => {
                        const isExpanded = expandedModelId === model.id;
                        return (
                          <div
                            key={model.id}
                            className={`mk-model${isExpanded ? ' mk-model--expanded' : ''}`}
                            style={{ animationDelay: `${Math.min(i * 10, 140)}ms` }}
                          >
                            <div
                              className="mk-model__row"
                              onClick={() => handleModelSelect(model)}
                              onMouseEnter={() => {
                                if (selectedBrand) {
                                  router.prefetch(`/fiyatlar/${selectedBrand.slug}/${model.slug}`);
                                }
                              }}
                              onFocus={() => {
                                if (selectedBrand) {
                                  router.prefetch(`/fiyatlar/${selectedBrand.slug}/${model.slug}`);
                                }
                              }}
                              onKeyDown={(e) => { if (e.key === 'Enter') handleModelSelect(model); }}
                              role="button"
                              tabIndex={0}
                            >
                              <div className="mk-model__fav" onClick={(e) => e.stopPropagation()}>
                                <FavoriteButton modelId={model.id} isInitialFavorite={!!favoriteStatusMap[model.id]} />
                              </div>
                              <div className="mk-model__actions" onClick={(e) => e.stopPropagation()}>
                                <PriceChartButton expanded={isExpanded} onToggle={() => setExpandedModelId(isExpanded ? null : model.id)} size="sm" />
                              </div>
                              <div className="mk-model__img" style={{ position: 'relative' }}>
                                {model.imageUrl && !brokenImages[model.id] ? (
                                  <Image
                                    src={toCardThumbUrl(model.imageUrl) ?? model.imageUrl}
                                    alt={model.name}
                                    fill
                                    sizes="(max-width: 768px) 100vw, 320px"
                                    loading={i < 4 ? 'eager' : 'lazy'}
                                    style={{ objectFit: 'contain' }}
                                    unoptimized
                                    onError={() => setBrokenImages(prev => ({ ...prev, [model.id]: true }))}
                                  />
                                ) : (
                                  <Car size={48} strokeWidth={1} opacity={0.3} />
                                )}
                              </div>
                              <div className="mk-model__bottom">
                                <div className="mk-model__meta-row">
                                  <span className="mk-model__name">{modelSearch.debouncedQuery ? <HighlightedText text={model.name} query={modelSearch.debouncedQuery} /> : model.name}</span>
                                  <div className="mk-model__tags">
                                    {model.vehicleCategory === 'Ticari' && (
                                      <span className="mk-model__tag mk-model__tag--lcv">Ticari</span>
                                    )}
                                    {model.bodyType && (
                                      <span className="mk-model__tag">
                                        {BODY_TYPE_LABELS[model.bodyType as keyof typeof BODY_TYPE_LABELS] ?? model.bodyType}
                                      </span>
                                    )}
                                  </div>
                                </div>
                                {model.minPrice ? (
                                  <span className="mk-model__price">{PRICE_FORMATTER.format(model.minPrice)}&apos;den</span>
                                ) : (
                                  <span className="mk-model__cta">Fiyatları Gör <ArrowRight size={13} /></span>
                                )}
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
        )}
      </section>

      <style jsx>{`
        .mk-nav-row {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 0.65rem;
          flex-wrap: wrap;
          margin-bottom: 0.5rem;
        }
        .mk-all-brands-link {
          display: inline-flex;
          align-items: center;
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
        .mk-all-brands-link:hover {
          border-color: var(--border-highlight);
          color: var(--fg-primary);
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
        }
        .mk-cat-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 0.45rem 0.9rem;
          border-radius: 9px;
          border: none;
          background: transparent;
          color: var(--fg-secondary);
          font-size: 0.8rem;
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
        .mk-body-chip:not(.mk-body-chip--on):hover {
          border-color: var(--border-highlight);
          color: var(--fg-primary);
        }
        .mk-body-chip.mk-body-chip--on,
        .mk-body-chip.mk-body-chip--on:hover {
          border-color: var(--fg-primary);
          background: var(--fg-primary);
          color: var(--bg-main);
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
        }
        .mk-model__tag {
          font-size: 0.66rem;
          font-weight: 600;
          padding: 2px 6px;
          border-radius: 6px;
          border: 1px solid var(--border-subtle);
          color: var(--fg-muted);
          background: var(--bg-surface);
        }
        .mk-model__tag--lcv {
          color: var(--accent-success);
          border-color: rgba(16, 185, 129, 0.32);
        }
      `}</style>
    </div>
  );
}

export function BrandsClient(props: BrandsClientProps) {
  return (
    <Suspense fallback={<div className="container center-screen"><div className="loading-spinner"></div></div>}>
      <BrandsContent {...props} />
    </Suspense>
  )
}

'use client';

import { useState, useMemo, useRef, useEffect } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowUpDown,
  ChevronDown,
  Fuel,
  Settings2,
  Zap,
  Tag,
  AlertCircle,
  Check,
  Car,
  GitCompareArrows,
  Calculator,
  ShieldCheck,
  Bell,
  BellRing,
  Sparkles,
  Gauge,
  BatteryCharging,
  Luggage,
  Truck,
} from 'lucide-react';
import useSWR from 'swr';
import { useAuth } from '@/components/AuthProvider';
import VehicleStudioStage from '@/components/VehicleStudioStage';
import { BrandLogo } from '@/components/BrandLogo';
import SmartBackButton from '@/components/SmartBackButton';
import FavoriteButton from '@/components/FavoriteButton';
import PriceChartButton from '@/components/PriceChartButton';
import type { ExistingAlertInfo } from '@/components/PriceAlertModal';
import type { ModelOptionItem } from '@/components/OptionTaxSimulator';
import { isOtvExemptEligible2026 } from '@/lib/turkey-tax';
import { BODY_TYPE_LABELS } from '@/lib/vehicle-specs';
import type { AlternativeModelItem } from '@/lib/alternatives';

const Egea3D = dynamic(() => import('@/components/Egea3D'), { ssr: false });
const PriceAlertModal = dynamic(() => import('@/components/PriceAlertModal'), { ssr: false });
const OptionTaxSimulator = dynamic(() => import('@/components/OptionTaxSimulator'), { ssr: false });

const PriceHistoryChart = dynamic(() => import('@/components/PriceHistoryChart'), {
  ssr: false,
  loading: () => <div className="ph-chart ph-chart--loading"><span>Grafik hazırlanıyor...</span></div>,
});

const TaxLoanCalculator = dynamic(() => import('@/components/TaxLoanCalculator'), {
  ssr: false,
  loading: () => <div className="ph-chart ph-chart--loading"><span>Hesaplayıcı hazırlanıyor...</span></div>,
});

interface TrimData {
  id: string;
  name: string;
  engine: string | null;
  fuel: string | null;
  gear: string | null;
  powerHp?: number | null;
  wltpRangeKm?: number | null;
  batteryKwh?: number | null;
  dcChargeKw?: number | null;
  fuelConsumption?: number | null;
  acceleration0to100?: number | null;
  price: number;
  campaignPrice: number | null;
}

interface ModelPriceClientProps {
  modelId: string;
  modelName: string;
  modelSlug: string;
  imageUrl: string | null;
  brandName: string;
  brandSlug: string;
  vehicleCategory?: 'Binek' | 'Ticari' | string;
  bodyType?: string | null;
  trunkVolumeL?: number | null;
  options?: ModelOptionItem[];
  trims: TrimData[];
  alternatives: AlternativeModelItem[];
  lastUpdated: string | null;
}

interface AlertsApiPayload {
  authenticated?: boolean;
  alerts?: ExistingAlertInfo[];
}

type SortOption = 'price-asc' | 'price-desc' | 'name-asc';

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: 'price-asc', label: 'En Düşük Fiyat' },
  { value: 'price-desc', label: 'En Yüksek Fiyat' },
  { value: 'name-asc', label: 'Versiyon (A-Z)' },
];

const PRICE_FMT = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  maximumFractionDigits: 0,
});

export default function ModelPriceClient({
  modelId,
  modelName,
  modelSlug,
  imageUrl,
  brandName,
  brandSlug,
  vehicleCategory = 'Binek',
  bodyType = null,
  trunkVolumeL = null,
  options = [],
  trims,
  alternatives,
  lastUpdated,
}: ModelPriceClientProps) {
  const [sortBy, setSortOption] = useState<SortOption>('price-asc');
  const [fuelFilter, setFuelFilter] = useState<string>('ALL');
  const [gearFilter, setGearFilter] = useState<string>('ALL');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [expandedCharts, setExpandedCharts] = useState<Record<string, boolean>>({});
  const [expandedCalcs, setExpandedCalcs] = useState<Record<string, boolean>>({});
  const [alertModalOpen, setAlertModalOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const { isAuthenticated } = useAuth();

  const { data: favStatus } = useSWR<{ isFavorite?: boolean }>(
    isAuthenticated ? `/api/favorites/check?modelId=${encodeURIComponent(modelId)}` : null,
    (url: string) => fetch(url).then((r) => r.json()),
    { revalidateOnFocus: false, dedupingInterval: 30_000 }
  );

  const { data: alertsData } = useSWR<AlertsApiPayload>(
    isAuthenticated ? '/api/alerts' : null,
    (url: string) => fetch(url).then((r) => r.json()),
    { revalidateOnFocus: false, dedupingInterval: 30_000 }
  );

  const existingAlert = useMemo(
    () => alertsData?.alerts?.find((a) => a.modelId === modelId) ?? null,
    [alertsData, modelId]
  );

  const toggleChart = (id: string) => {
    setExpandedCharts((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleCalc = (id: string) => {
    setExpandedCalcs((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const availableFuels = useMemo(
    () => Array.from(new Set(trims.map((t) => t.fuel).filter((f): f is string => Boolean(f)))),
    [trims]
  );

  const availableGears = useMemo(
    () => Array.from(new Set(trims.map((t) => t.gear).filter((g): g is string => Boolean(g)))),
    [trims]
  );

  const priceSummary = useMemo(() => {
    const vals = trims
      .map((t) => t.campaignPrice || t.price)
      .filter((v) => v > 0);
    if (!vals.length) return null;
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const hasOtvExempt = vals.some((v) => isOtvExemptEligible2026(v, brandSlug, modelSlug));
    const hasCampaign = trims.some((t) => t.campaignPrice && t.campaignPrice < t.price);
    return { min, max, hasOtvExempt, hasCampaign };
  }, [trims, brandSlug, modelSlug]);

  const sortedTrims = useMemo(() => {
    return trims
      .filter((t) => {
        if (fuelFilter !== 'ALL' && t.fuel !== fuelFilter) return false;
        if (gearFilter !== 'ALL' && t.gear !== gearFilter) return false;
        return true;
      })
      .sort((a, b) => {
        const priceA = a.campaignPrice || a.price;
        const priceB = b.campaignPrice || b.price;

        if (sortBy === 'price-asc') return priceA - priceB;
        if (sortBy === 'price-desc') return priceB - priceA;
        if (sortBy === 'name-asc') return a.name.localeCompare(b.name, 'tr');
        return 0;
      });
  }, [trims, sortBy, fuelFilter, gearFilter]);

  const hasEgea3D = brandSlug === 'fiat' && modelSlug === 'egea-sedan';
  const stageSubtitle = [
    bodyType ? (BODY_TYPE_LABELS[bodyType as keyof typeof BODY_TYPE_LABELS] ?? bodyType) : null,
    trunkVolumeL && trunkVolumeL > 0
      ? `${trunkVolumeL.toLocaleString('tr-TR')} L ${bodyType === 'Panelvan' ? 'Yük Hacmi' : 'Bagaj'}`
      : null,
    priceSummary ? `${PRICE_FMT.format(priceSummary.min)} başlangıç` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const heroImage = (
    <VehicleStudioStage
      imageUrl={imageUrl}
      alt={`${brandName} ${modelName}`}
      title={`${brandName} ${modelName}`}
      subtitle={stageSubtitle || undefined}
      variant="open"
      defaultBackdrop="auto"
      fallbackKind="car"
      hintPosition="top-right"
      imageSizes="(max-width: 900px) 100vw, 520px"
    />
  );

  return (
    <div className="price-page">
      <div className="price-mesh">
        <div className="price-mesh__orb price-mesh__orb--1" />
        <div className="price-mesh__orb price-mesh__orb--2" />
      </div>

      <div className="price-container">
        <nav className="price-nav anim-in" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
          <SmartBackButton
            fallbackHref={`/markalar?brand=${brandSlug}`}
            fallbackLabel={`${brandName} Modelleri`}
            className="price-back"
          />
          <Link href={`/fiyatlar/${brandSlug}`} className="price-back">
            <span>{brandName} Fiyat Listesi</span>
          </Link>
        </nav>

        {/* Studio Model Hero Showcase */}
        <header className={`mp-hero anim-in${hasEgea3D ? " mp-hero--3d" : ""}`}>
          <div className="mp-hero__info">
            <div className="mp-hero__top-row">
              <div className="mp-hero__brand-chip">
                <span className="mp-hero__brand-logo">
                  <BrandLogo name={brandName} slug={brandSlug} />
                </span>
                <span>{brandName}</span>
              </div>
              {vehicleCategory === 'Ticari' && (
                <span className="mp-hero__pill">
                  <Truck size={12} /> Hafif Ticari
                </span>
              )}
              {bodyType && (
                <span className="mp-hero__pill">
                  <Car size={12} /> {BODY_TYPE_LABELS[bodyType as keyof typeof BODY_TYPE_LABELS] ?? bodyType}
                </span>
              )}
              {trunkVolumeL && trunkVolumeL > 0 && (
                <span className="mp-hero__pill">
                  <Luggage size={12} /> {trunkVolumeL.toLocaleString('tr-TR')} L {bodyType === 'Panelvan' ? 'Yük Hacmi' : 'Bagaj'}
                </span>
              )}
              {priceSummary?.hasCampaign && (
                <span className="mp-hero__pill mp-hero__pill--deal">
                  <Tag size={12} /> Kampanyalı
                </span>
              )}
              {priceSummary?.hasOtvExempt && (
                <span className="mp-hero__pill mp-hero__pill--otv">
                  <ShieldCheck size={12} /> ÖTV Muafiyeti Uygun (%40+ Yerli)
                </span>
              )}
            </div>

            <h1 className="mp-hero__title">
              {brandName} <span className="highlight">{modelName}</span>
            </h1>

            <p className="mp-hero__sub">
              Tavsiye edilen anahtar teslim satış fiyatları · {trims.length} donanım seçeneği
              {lastUpdated ? ` · ${lastUpdated}` : ''}
            </p>

            {priceSummary && (
              <div className="mp-hero__prices">
                <div>
                  <span className="mp-hero__price-lbl">Başlangıç Fiyatı</span>
                  <strong className="mp-hero__price-val">{PRICE_FMT.format(priceSummary.min)}</strong>
                </div>
                {priceSummary.max > priceSummary.min && (
                  <div className="mp-hero__price-sep" />
                )}
                {priceSummary.max > priceSummary.min && (
                  <div>
                    <span className="mp-hero__price-lbl">En Üst Donanım</span>
                    <strong className="mp-hero__price-val mp-hero__price-val--muted">
                      {PRICE_FMT.format(priceSummary.max)}
                    </strong>
                  </div>
                )}
              </div>
            )}

            <div className="mp-hero__actions">
              <FavoriteButton
                modelId={modelId}
                isInitialFavorite={Boolean(favStatus?.isFavorite)}
              />
              {priceSummary && (
                <button
                  type="button"
                  className={`mp-hero__alert-btn${existingAlert ? ' mp-hero__alert-btn--active' : ''}`}
                  onClick={() => setAlertModalOpen(true)}
                >
                  {existingAlert ? <BellRing size={15} /> : <Bell size={15} />}
                  <span>{existingAlert ? 'Alarm Aktif' : 'Fiyat Alarmı Kur'}</span>
                </button>
              )}
              <Link
                href={`/karsilastir?models=${encodeURIComponent(`${brandSlug}/${modelSlug}`)}`}
                className="mp-hero__cmp-btn"
              >
                <GitCompareArrows size={15} />
                <span>Karşılaştır</span>
              </Link>
              <Link
                href={`/maliyet?models=${encodeURIComponent(`${brandSlug}/${modelSlug}`)}`}
                className="mp-hero__tco-btn"
              >
                <Calculator size={15} />
                <span>MTV &amp; TCO</span>
              </Link>
            </div>
          </div>

          <div className={`mp-hero__stage${hasEgea3D ? " mp-hero__stage--3d" : ""}`}>
            {hasEgea3D ? (
              <>
                <div className="absolute inset-x-0 top-0 bottom-11">
                  {heroImage}
                </div>
                <Egea3D />
              </>
            ) : heroImage}
          </div>
        </header>

        {/* Controls: Fuel/Gear Chips + Sort */}
        <div className="price-controls mp-controls anim-in anim-delay-1">
          <div className="mp-filters">
            {availableFuels.length > 1 && (
              <div className="mp-chip-group">
                <button
                  type="button"
                  className={`mp-chip${fuelFilter === 'ALL' ? ' mp-chip--on' : ''}`}
                  onClick={() => setFuelFilter('ALL')}
                >
                  Tüm Yakıtlar
                </button>
                {availableFuels.map((f) => (
                  <button
                    key={f}
                    type="button"
                    className={`mp-chip${fuelFilter === f ? ' mp-chip--on' : ''}`}
                    onClick={() => setFuelFilter(f)}
                  >
                    {f === 'Hybrid' ? 'Hibrit' : f}
                  </button>
                ))}
              </div>
            )}

            {availableGears.length > 1 && (
              <div className="mp-chip-group">
                <button
                  type="button"
                  className={`mp-chip${gearFilter === 'ALL' ? ' mp-chip--on' : ''}`}
                  onClick={() => setGearFilter('ALL')}
                >
                  Tüm Vitesler
                </button>
                {availableGears.map((g) => (
                  <button
                    key={g}
                    type="button"
                    className={`mp-chip${gearFilter === g ? ' mp-chip--on' : ''}`}
                    onClick={() => setGearFilter(g)}
                  >
                    {g}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="sort-group" ref={dropdownRef}>
            <div className="sort-label">
              <ArrowUpDown size={14} />
              <span>Sıralama</span>
            </div>
            <button
              className={`sort-trigger${dropdownOpen ? ' sort-trigger--open' : ''}`}
              onClick={() => setDropdownOpen((v) => !v)}
              type="button"
            >
              <span>{SORT_OPTIONS.find((o) => o.value === sortBy)?.label}</span>
              <ChevronDown size={13} className="sort-chevron" />
            </button>
            {dropdownOpen && (
              <div className="sort-dropdown">
                {SORT_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    className={`sort-option${sortBy === opt.value ? ' sort-option--active' : ''}`}
                    onClick={() => {
                      setSortOption(opt.value);
                      setDropdownOpen(false);
                    }}
                    type="button"
                  >
                    <span>{opt.label}</span>
                    {sortBy === opt.value && <Check size={13} />}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Trims Grid */}
        <div className="price-grid anim-in anim-delay-1">
          {sortedTrims.length > 0 ? (
            sortedTrims.map((trim, i) => {
              const effectivePrice = trim.campaignPrice || trim.price;
              const isOtvEligible = isOtvExemptEligible2026(effectivePrice, brandSlug, modelSlug);
              const isCalcOpen = !!expandedCalcs[trim.id];
              const isChartOpen = !!expandedCharts[trim.id];

              return (
                <div
                  key={trim.id}
                  className={`trim-card${isCalcOpen || isChartOpen ? ' trim-card--expanded' : ''}`}
                  style={{ animationDelay: `${i * 35}ms` }}
                >
                  <div className="trim-card__content">
                    <div className="mp-trim-head">
                      <h3 className="trim-name">{trim.name}</h3>
                      {isOtvEligible && (
                        <span className="mp-otv-tag">
                          <ShieldCheck size={11} /> ÖTV Muafiyeti
                        </span>
                      )}
                    </div>

                    <div className="trim-specs">
                      {trim.engine && (
                        <div className="trim-spec">
                          <Zap size={12} />
                          <span>{trim.engine}</span>
                        </div>
                      )}
                      {trim.fuel && (
                        <div className="trim-spec">
                          <Fuel size={12} />
                          <span>{trim.fuel === 'Hybrid' ? 'Hibrit' : trim.fuel}</span>
                        </div>
                      )}
                      {trim.gear && (
                        <div className="trim-spec">
                          <Settings2 size={12} />
                          <span>{trim.gear}</span>
                        </div>
                      )}
                      {trim.powerHp && (
                        <div className="trim-spec">
                          <Gauge size={12} />
                          <span>{trim.powerHp} BG</span>
                        </div>
                      )}
                      {trim.wltpRangeKm && (
                        <div className="trim-spec">
                          <BatteryCharging size={12} />
                          <span>
                            {trim.wltpRangeKm} km WLTP
                            {trim.batteryKwh ? ` · ${trim.batteryKwh} kWh` : ''}
                            {trim.dcChargeKw ? ` (${trim.dcChargeKw} kW DC)` : ''}
                          </span>
                        </div>
                      )}
                      {trim.fuelConsumption && (
                        <div className="trim-spec">
                          <Fuel size={12} />
                          <span>
                            {trim.fuelConsumption} {trim.fuel === 'Elektrik' ? 'kWh/100km' : 'L/100km'}
                            {trim.acceleration0to100 ? ` · 0-100: ${trim.acceleration0to100} sn` : ''}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="trim-card__footer">
                    <div className="price-info">
                      {trim.campaignPrice ? (
                        <>
                          <span className="list-price line-through">{PRICE_FMT.format(trim.price)}</span>
                          <div className="campaign-price">
                            <Tag size={14} className="tag-icon" />
                            <span>{PRICE_FMT.format(trim.campaignPrice)}</span>
                          </div>
                        </>
                      ) : (
                        <div className="campaign-price no-tag">{PRICE_FMT.format(trim.price)}</div>
                      )}
                    </div>

                    <div className="mp-trim-btns">
                      {effectivePrice > 0 && (
                        <button
                          type="button"
                          className={`mp-calc-btn${isCalcOpen ? ' mp-calc-btn--on' : ''}`}
                          onClick={() => toggleCalc(trim.id)}
                        >
                          <Calculator size={13} />
                          <span>Vergi, Kredi &amp; MTV</span>
                        </button>
                      )}
                      <PriceChartButton
                        expanded={isChartOpen}
                        onToggle={() => toggleChart(trim.id)}
                        size="sm"
                      />
                    </div>
                  </div>

                  {isCalcOpen && effectivePrice > 0 && (
                    <div style={{ padding: '0 1.5rem 1.25rem' }}>
                      <TaxLoanCalculator
                        grossPrice={effectivePrice}
                        fuel={trim.fuel}
                        engine={trim.engine}
                        trimName={trim.name}
                        brandSlug={brandSlug}
                        modelSlug={modelSlug}
                        modelKey={`${brandSlug}/${modelSlug}`}
                        vehicleCategory={vehicleCategory}
                        bodyType={bodyType}
                      />
                    </div>
                  )}

                  {isChartOpen && (
                    <div
                      className="trim-card__chart"
                      style={{ padding: '0 1.5rem 1.5rem 1.5rem', animation: 'fadeIn 0.3s ease-out' }}
                    >
                      <PriceHistoryChart trimId={trim.id} compact={true} />
                    </div>
                  )}
                </div>
              );
            })
          ) : (
            <div className="price-empty">
              <AlertCircle size={40} strokeWidth={1.5} />
              <p>Seçili filtrelere uygun donanım bulunamadı.</p>
            </div>
          )}
        </div>

        {/* Factory Options & 2026 ÖTV Bracket Jump Simulator */}
        {options.length > 0 && sortedTrims.length > 0 && (
          <OptionTaxSimulator
            brandName={brandName}
            brandSlug={brandSlug}
            modelName={modelName}
            modelSlug={modelSlug}
            vehicleCategory={vehicleCategory}
            bodyType={bodyType}
            trims={sortedTrims}
            options={options}
          />
        )}

        {/* Same-Budget Alternatives */}
        {alternatives.length > 0 && (
          <section className="mp-alts anim-in anim-delay-2">
            <div className="mp-alts__head">
              <div>
                <span className="mp-alts__eyebrow">
                  <Sparkles size={13} /> Bütçe Radarı
                </span>
                <h2 className="mp-alts__title">
                  {brandName} {modelName} Bütçesindeki Alternatifler
                </h2>
                <p className="mp-alts__sub">
                  Benzer başlangıç fiyat bandındaki rakip sıfır modeller (±%15)
                </p>
              </div>
              <Link href="/piyasa" className="mp-alts__all">
                Piyasa Endeksi →
              </Link>
            </div>

            <div className="mp-alts__grid">
              {alternatives.map((alt) => {
                const isCheaper = alt.priceDiff < 0;
                const diffText =
                  alt.priceDiff === 0
                    ? 'Aynı fiyat'
                    : `${isCheaper ? '-' : '+'}${PRICE_FMT.format(Math.abs(alt.priceDiff))}`;
                return (
                  <div key={alt.modelId} className="mp-alt-card">
                    <Link
                      href={`/fiyatlar/${alt.brandSlug}/${alt.modelSlug}`}
                      className="mp-alt-card__stage"
                    >
                      {alt.imageUrl ? (
                        <Image
                          src={alt.imageUrl}
                          alt={`${alt.brandName} ${alt.modelName}`}
                          width={320}
                          height={180}
                          unoptimized
                          className="mp-alt-card__img"
                          loading="lazy"
                        />
                      ) : (
                        <Car size={44} strokeWidth={1.2} opacity={0.3} />
                      )}
                      <span
                        className={`mp-alt-card__diff${
                          isCheaper ? ' mp-alt-card__diff--cheaper' : ''
                        }`}
                      >
                        {diffText}
                      </span>
                    </Link>

                    <div className="mp-alt-card__body">
                      <span className="mp-alt-card__brand">{alt.brandName}</span>
                      <Link
                        href={`/fiyatlar/${alt.brandSlug}/${alt.modelSlug}`}
                        className="mp-alt-card__name"
                      >
                        {alt.modelName}
                      </Link>
                      <div className="mp-alt-card__meta">
                        {alt.primaryFuel && (
                          <span>{alt.primaryFuel === 'Hybrid' ? 'Hibrit' : alt.primaryFuel}</span>
                        )}
                        {alt.primaryGear && <span>{alt.primaryGear}</span>}
                      </div>
                      <div className="mp-alt-card__price">{PRICE_FMT.format(alt.minPrice)}</div>
                    </div>

                    <div className="mp-alt-card__actions">
                      <Link
                        href={`/fiyatlar/${alt.brandSlug}/${alt.modelSlug}`}
                        className="mp-alt-btn mp-alt-btn--view"
                      >
                        İncele
                      </Link>
                      <Link
                        href={`/karsilastir?models=${encodeURIComponent(
                          `${brandSlug}/${modelSlug},${alt.brandSlug}/${alt.modelSlug}`
                        )}`}
                        className="mp-alt-btn mp-alt-btn--cmp"
                      >
                        <GitCompareArrows size={13} />
                        <span>Karşılaştır</span>
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <footer className="price-footer anim-in anim-delay-2">
          <p>* Fiyatlar bilgilendirme amaçlıdır ve resmi distribütörlerin tavsiye edilen satış fiyatlarıdır.</p>
          {lastUpdated && <p>Son güncelleme: {lastUpdated}</p>}
        </footer>
      </div>

      {priceSummary && (
        <PriceAlertModal
          open={alertModalOpen}
          onClose={() => setAlertModalOpen(false)}
          modelId={modelId}
          modelLabel={`${brandName} ${modelName}`}
          currentPrice={priceSummary.min}
          existingAlert={existingAlert}
          isAuthenticated={Boolean(alertsData?.authenticated)}
        />
      )}

      <style jsx global>{`
        .price-grid {
          align-items: start;
        }
        .trim-card--expanded {
          grid-column: 1 / -1;
        }
        .mp-hero {
          display: grid;
          grid-template-columns: 1.15fr 0.95fr;
          gap: 2rem;
          align-items: center;
          padding: 2rem 2.25rem;
          border-radius: 28px;
          background: var(--bg-card);
          border: 1px solid var(--border-subtle);
          margin-bottom: 1.75rem;
        }
        .mp-hero__top-row {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 0.55rem;
          margin-bottom: 0.85rem;
        }
        .mp-hero__brand-chip {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 5px 12px 5px 8px;
          border-radius: 99px;
          background: var(--bg-glass-strong);
          border: 1px solid var(--border-subtle);
          font-size: 0.8rem;
          font-weight: 700;
          color: var(--fg-primary);
        }
        .mp-hero__brand-logo {
          display: inline-flex;
          width: 24px;
          height: 24px;
          align-items: center;
          justify-content: center;
        }
        .mp-hero__brand-logo .card-icon {
          margin-bottom: 0 !important;
          width: 22px !important;
          height: 22px !important;
        }
        .mp-hero__brand-logo img,
        .mp-hero__brand-logo svg {
          width: 22px !important;
          height: 22px !important;
        }
        .mp-hero__pill {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 5px 11px;
          border-radius: 99px;
          font-size: 0.74rem;
          font-weight: 700;
        }
        .mp-hero__pill--deal {
          background: rgba(245, 158, 11, 0.14);
          color: #f59e0b;
          border: 1px solid rgba(245, 158, 11, 0.28);
        }
        .mp-hero__pill--otv {
          background: rgba(16, 185, 129, 0.14);
          color: #10b981;
          border: 1px solid rgba(16, 185, 129, 0.28);
        }
        .mp-hero__title {
          font-size: clamp(1.9rem, 3.6vw, 2.85rem);
          font-weight: 850;
          letter-spacing: -0.03em;
          color: var(--fg-primary);
          line-height: 1.1;
          margin-bottom: 0.55rem;
        }
        .mp-hero__sub {
          font-size: 0.92rem;
          color: var(--fg-secondary);
          margin-bottom: 1.3rem;
        }
        .mp-hero__prices {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 1.25rem;
          margin-bottom: 1.4rem;
        }
        .mp-hero__price-lbl {
          display: block;
          font-size: 0.72rem;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          color: var(--fg-muted);
          margin-bottom: 2px;
        }
        .mp-hero__price-val {
          font-size: 1.45rem;
          font-weight: 850;
          color: var(--fg-primary);
        }
        .mp-hero__price-val--muted {
          color: var(--fg-secondary);
          font-size: 1.2rem;
        }
        .mp-hero__price-sep {
          width: 1px;
          height: 32px;
          background: var(--border-subtle);
        }
        .mp-hero__actions {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 0.7rem;
        }
        .mp-hero__cmp-btn {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          padding: 0.62rem 1.05rem;
          border-radius: 12px;
          background: var(--fg-primary);
          color: var(--bg-main);
          font-size: 0.84rem;
          font-weight: 700;
          text-decoration: none;
          transition: opacity 0.15s;
        }
        .mp-hero__cmp-btn:hover {
          opacity: 0.9;
        }
        .mp-hero__alert-btn {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          padding: 0.62rem 1rem;
          border-radius: 12px;
          background: var(--bg-glass-strong);
          border: 1px solid var(--border-highlight);
          color: var(--fg-primary);
          font-size: 0.84rem;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.15s;
        }
        .mp-hero__alert-btn:hover {
          border-color: #10b981;
          color: #10b981;
        }
        .mp-hero__alert-btn--active {
          background: rgba(16, 185, 129, 0.14);
          border-color: rgba(16, 185, 129, 0.35);
          color: #10b981;
        }
        .mp-hero__tco-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 0.62rem 0.95rem;
          border-radius: 12px;
          background: var(--bg-glass-strong);
          border: 1px solid var(--border-subtle);
          color: var(--fg-secondary);
          font-size: 0.84rem;
          font-weight: 700;
          text-decoration: none;
          transition: all 0.15s;
        }
        .mp-hero__tco-btn:hover {
          border-color: var(--border-highlight);
          color: var(--fg-primary);
        }

        .mp-alts {
          margin-top: 2.5rem;
          padding-top: 2rem;
          border-top: 1px solid var(--border-subtle);
        }
        .mp-alts__head {
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 1rem;
          flex-wrap: wrap;
          margin-bottom: 1.25rem;
        }
        .mp-alts__eyebrow {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          font-size: 0.72rem;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          color: #10b981;
          margin-bottom: 4px;
        }
        .mp-alts__title {
          font-size: 1.35rem;
          font-weight: 850;
          color: var(--fg-primary);
          margin: 0 0 4px;
        }
        .mp-alts__sub {
          font-size: 0.86rem;
          color: var(--fg-secondary);
          margin: 0;
        }
        .mp-alts__all {
          font-size: 0.84rem;
          font-weight: 700;
          color: #10b981;
          text-decoration: none;
        }
        .mp-alts__all:hover {
          text-decoration: underline;
        }
        .mp-alts__grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 1rem;
        }
        .mp-alt-card {
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          gap: 0.8rem;
          padding: 1rem;
          border-radius: 20px;
          background: var(--bg-card);
          border: 1px solid var(--border-subtle);
          transition: border-color 0.15s, transform 0.15s;
        }
        .mp-alt-card:hover {
          border-color: var(--border-highlight);
          transform: translateY(-2px);
        }
        .mp-alt-card__stage {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
          height: 118px;
          border-radius: 14px;
          background: radial-gradient(circle at 50% 65%, rgba(16, 185, 129, 0.08), transparent 72%);
          padding: 8px;
          text-decoration: none;
        }
        .mp-alt-card__img {
          max-width: 92%;
          max-height: 102px;
          object-fit: contain;
          filter: drop-shadow(0 10px 14px rgba(0, 0, 0, 0.25));
        }
        .mp-alt-card__diff {
          position: absolute;
          top: 8px;
          right: 8px;
          font-size: 0.7rem;
          font-weight: 800;
          padding: 3px 8px;
          border-radius: 99px;
          background: var(--bg-glass-strong);
          border: 1px solid var(--border-subtle);
          color: var(--fg-secondary);
        }
        .mp-alt-card__diff--cheaper {
          background: rgba(16, 185, 129, 0.14);
          border-color: rgba(16, 185, 129, 0.3);
          color: #10b981;
        }
        .mp-alt-card__body {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .mp-alt-card__brand {
          font-size: 0.72rem;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          color: var(--fg-muted);
        }
        .mp-alt-card__name {
          font-size: 1.05rem;
          font-weight: 800;
          color: var(--fg-primary);
          text-decoration: none;
        }
        .mp-alt-card__name:hover {
          color: #10b981;
        }
        .mp-alt-card__meta {
          display: flex;
          gap: 6px;
          margin-top: 3px;
        }
        .mp-alt-card__meta span {
          font-size: 0.72rem;
          font-weight: 600;
          padding: 2px 7px;
          border-radius: 6px;
          background: var(--bg-glass-strong);
          color: var(--fg-secondary);
        }
        .mp-alt-card__price {
          margin-top: 6px;
          font-size: 1.08rem;
          font-weight: 850;
          color: var(--fg-primary);
        }
        .mp-alt-card__actions {
          display: grid;
          grid-template-columns: 1fr 1.15fr;
          gap: 0.5rem;
        }
        .mp-alt-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          padding: 0.52rem 0.7rem;
          border-radius: 10px;
          font-size: 0.78rem;
          font-weight: 700;
          text-decoration: none;
          transition: all 0.15s;
        }
        .mp-alt-btn--view {
          background: var(--bg-glass-strong);
          border: 1px solid var(--border-subtle);
          color: var(--fg-primary);
        }
        .mp-alt-btn--view:hover {
          border-color: var(--border-highlight);
        }
        .mp-alt-btn--cmp {
          background: var(--fg-primary);
          color: var(--bg-main);
        }
        .mp-alt-btn--cmp:hover {
          opacity: 0.9;
        }
        @media (max-width: 960px) {
          .mp-alts__grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
        @media (max-width: 600px) {
          .mp-alts__grid {
            grid-template-columns: 1fr;
          }
        }
        .mp-hero__stage {
          position: relative;
          min-height: 245px;
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .mp-hero__stage--3d {
          min-height: 302px;
        }
        @media (min-width: 901px) {
          .mp-hero--3d {
            gap: 1.4rem;
          }
        }
        @media (max-width: 900px) {
          .mp-hero .mp-hero__stage--3d {
            min-height: clamp(218px, 42vw, 300px);
          }
        }
        .mp-controls {
          display: flex;
          flex-wrap: wrap;
          justify-content: space-between;
          align-items: center;
          gap: 0.9rem;
        }
        .mp-filters {
          display: flex;
          flex-wrap: wrap;
          gap: 0.65rem;
        }
        .mp-chip-group {
          display: flex;
          flex-wrap: wrap;
          gap: 0.35rem;
        }
        .mp-chip {
          padding: 0.45rem 0.82rem;
          border-radius: 10px;
          background: var(--bg-card);
          border: 1px solid var(--border-subtle);
          color: var(--fg-secondary);
          font-size: 0.8rem;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.15s;
        }
        .mp-chip:not(.mp-chip--on):hover {
          border-color: var(--border-highlight);
          color: var(--fg-primary);
        }
        .mp-chip.mp-chip--on,
        .mp-chip.mp-chip--on:hover {
          background: var(--fg-primary);
          color: var(--bg-main);
          border-color: var(--fg-primary);
        }
        .mp-trim-head {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 0.5rem;
        }
        .mp-otv-tag {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 3px 8px;
          border-radius: 99px;
          font-size: 0.7rem;
          font-weight: 700;
          background: rgba(16, 185, 129, 0.13);
          color: #10b981;
          border: 1px solid rgba(16, 185, 129, 0.28);
        }
        .mp-trim-btns {
          display: flex;
          align-items: center;
          gap: 0.45rem;
        }
        .mp-calc-btn {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 0.44rem 0.78rem;
          border-radius: 10px;
          background: var(--bg-glass-strong);
          border: 1px solid var(--border-subtle);
          color: var(--fg-secondary);
          font-size: 0.76rem;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.15s;
        }
        .mp-calc-btn:hover,
        .mp-calc-btn--on {
          background: rgba(16, 185, 129, 0.14);
          border-color: rgba(16, 185, 129, 0.35);
          color: #10b981;
        }

        /* ── Porcelain & Stone Light Mode Overrides ── */
        [data-theme='light'] .mp-hero {
          background: #ffffff;
          border-color: rgba(24, 24, 21, 0.11);
          box-shadow: var(--shadow-md);
        }
        [data-theme='light'] .mp-hero__stage {
          background: radial-gradient(ellipse 76% 58% at 50% 64%, #f1efe9 0%, transparent 74%);
          border-radius: 18px;
        }
        [data-theme='light'] .mp-hero__brand-chip {
          background: #f3f2ee;
          border-color: rgba(24, 24, 21, 0.11);
        }
        [data-theme='light'] .mp-hero__pill--deal {
          background: #fef3e2;
          color: #9a5b04;
          border-color: rgba(154, 91, 4, 0.26);
        }
        [data-theme='light'] .mp-hero__pill--otv,
        [data-theme='light'] .mp-otv-tag {
          background: #e6f4ee;
          color: #047857;
          border-color: rgba(4, 120, 87, 0.26);
        }
        [data-theme='light'] .mp-hero__alert-btn {
          background: #f8f7f4;
          border-color: rgba(24, 24, 21, 0.15);
          color: #141412;
        }
        [data-theme='light'] .mp-hero__alert-btn:hover,
        [data-theme='light'] .mp-hero__alert-btn--active {
          background: #e6f4ee;
          border-color: rgba(4, 120, 87, 0.38);
          color: #047857;
        }
        [data-theme='light'] .mp-hero__tco-btn {
          background: #f8f7f4;
          border-color: rgba(24, 24, 21, 0.14);
          color: #474641;
        }
        [data-theme='light'] .mp-hero__tco-btn:hover {
          background: #eae8e1;
          border-color: rgba(24, 24, 21, 0.26);
          color: #141412;
        }
        [data-theme='light'] .mp-chip {
          background: #ffffff;
          border-color: rgba(24, 24, 21, 0.12);
          color: #474641;
        }
        [data-theme='light'] .mp-chip:not(.mp-chip--on):hover {
          border-color: rgba(24, 24, 21, 0.26);
          color: #141412;
        }
        [data-theme='light'] .mp-chip.mp-chip--on,
        [data-theme='light'] .mp-chip.mp-chip--on:hover {
          background: #141412;
          color: #ffffff;
          border-color: #141412;
        }
        [data-theme='light'] .mp-calc-btn {
          background: #f3f2ee;
          border-color: rgba(24, 24, 21, 0.13);
          color: #474641;
        }
        [data-theme='light'] .mp-calc-btn:hover,
        [data-theme='light'] .mp-calc-btn--on {
          background: #e6f4ee;
          border-color: rgba(4, 120, 87, 0.35);
          color: #047857;
        }
        [data-theme='light'] .mp-alts__eyebrow,
        [data-theme='light'] .mp-alts__all,
        [data-theme='light'] .mp-alt-card__name:hover {
          color: #047857;
        }
        [data-theme='light'] .mp-alt-card {
          background: #ffffff;
          border-color: rgba(24, 24, 21, 0.11);
          box-shadow: var(--shadow-md);
        }
        [data-theme='light'] .mp-alt-card__stage {
          background: #f5f4f0;
        }
        [data-theme='light'] .mp-alt-card__img {
          filter: none;
        }
        [data-theme='light'] .mp-alt-card__diff--cheaper {
          background: #e6f4ee;
          border-color: rgba(4, 120, 87, 0.28);
          color: #047857;
        }
        [data-theme='light'] .mp-alt-btn--view {
          background: #f3f2ee;
          border-color: rgba(24, 24, 21, 0.13);
          color: #141412;
        }
        [data-theme='light'] .mp-alt-btn--view:hover {
          background: #eae8e1;
          border-color: rgba(24, 24, 21, 0.26);
        }
        @media (max-width: 860px) {
          .price-grid {
          align-items: start;
        }
        .trim-card--expanded {
          grid-column: 1 / -1;
        }
        .mp-hero {
            grid-template-columns: 1fr;
            padding: 1.5rem;
          }
          .mp-hero__stage {
            min-height: 185px;
            order: -1;
          }
        }
      `}</style>
    </div>
  );
}

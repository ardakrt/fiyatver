'use client';

import { Fragment, useState, useMemo } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowUpDown,
  Tag,
  AlertCircle,
  Car,
  GitCompareArrows,
  Calculator,
  ShieldCheck,
  Bell,
  BellRing,
  Sparkles,
  Luggage,
  Truck,
  Check,
  LayoutGrid,
  List,
  Shield,
  Award,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import useSWR from 'swr';
import { useAuth } from '@/components/AuthProvider';
import { CustomSelect } from '@/components/ui/custom-select';
import VehicleStudioStage from '@/components/VehicleStudioStage';
import { BrandLogo } from '@/components/BrandLogo';
import SmartBackButton from '@/components/SmartBackButton';
import FavoriteButton from '@/components/FavoriteButton';
import PriceChartButton from '@/components/PriceChartButton';
import type { ExistingAlertInfo } from '@/components/PriceAlertModal';
import type { ModelOptionItem } from '@/components/OptionTaxSimulator';
import {
  calculateTurkeyTaxBreakdown,
  getBddkLoanRule,
  isOtvExemptEligible2026,
} from '@/lib/turkey-tax';
import { calculate2026Mtv, DEFAULT_ENERGY_PRICES_2026 } from '@/lib/turkey-tco';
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
  rawName?: string | null;
  engine: string | null;
  fuel: string | null;
  gear: string | null;
  powerHp?: number | null;
  torqueNm?: number | null;
  topSpeedKmh?: number | null;
  drivetrain?: string | null;
  gearboxLabel?: string | null;
  wltpRangeKm?: number | null;
  batteryKwh?: number | null;
  dcChargeKw?: number | null;
  dcChargeTimeMin?: number | null;
  acChargeKw?: number | null;
  fuelConsumption?: number | null;
  acceleration0to100?: number | null;
  highlights?: string[];
  price: number;
  campaignPrice: number | null;
  prevPrice?: number | null;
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
  segment?: string | null;
  seats?: number | null;
  warrantyYears?: number | null;
  warrantyKm?: number | null;
  batteryWarrantyYears?: number | null;
  batteryWarrantyKm?: number | null;
  euroNcapStars?: number | null;
  lengthMm?: number | null;
  widthMm?: number | null;
  wheelbaseMm?: number | null;
  groundClearanceMm?: number | null;
  options?: ModelOptionItem[];
  trims: TrimData[];
  alternatives: AlternativeModelItem[];
  lastUpdated: string | null;
}

interface AlertsApiPayload {
  authenticated?: boolean;
  alerts?: ExistingAlertInfo[];
}

type SortOption = 'price-asc' | 'price-desc' | 'name-asc' | 'power-desc' | 'cons-asc';
type ViewMode = 'cards' | 'table';

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: 'price-asc', label: 'En Düşük Fiyat' },
  { value: 'price-desc', label: 'En Yüksek Fiyat' },
  { value: 'power-desc', label: 'En Güçlü (BG)' },
  { value: 'cons-asc', label: 'En Düşük Tüketim' },
  { value: 'name-asc', label: 'Versiyon (A-Z)' },
];

const PRICE_FMT = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  maximumFractionDigits: 0,
});

function estimateCostPer100Km(fuel: string | null, cons: number | null | undefined): number | null {
  if (!cons || cons <= 0) return null;
  if (fuel === 'Elektrik') return Math.round(cons * DEFAULT_ENERGY_PRICES_2026.homeKwh);
  if (fuel === 'Dizel') return Math.round(cons * DEFAULT_ENERGY_PRICES_2026.dizelPerLiter);
  return Math.round(cons * DEFAULT_ENERGY_PRICES_2026.benzinPerLiter);
}

function cleanTrimSubtitle(trim: TrimData): string {
  const parts: string[] = [];
  if (trim.engine && trim.engine.toLowerCase() !== trim.name.toLowerCase()) {
    parts.push(trim.engine);
  } else if (trim.rawName) {
    const stripped = trim.rawName
      .replace(/\s*\(202\d\)\s*$/, '')
      .replace(new RegExp(`^${trim.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*`, 'i'), '')
      .trim();
    if (stripped) parts.push(stripped);
  }
  if (trim.powerHp) parts.push(`${trim.powerHp} BG`);
  if (trim.fuel) parts.push(trim.fuel === 'Hybrid' ? 'Hibrit' : trim.fuel);
  return parts.join(' · ');
}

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
  segment = null,
  seats = null,
  warrantyYears = null,
  warrantyKm = null,
  batteryWarrantyYears = null,
  batteryWarrantyKm = null,
  euroNcapStars = null,
  lengthMm = null,
  widthMm = null,
  wheelbaseMm = null,
  groundClearanceMm = null,
  options = [],
  trims,
  alternatives,
  lastUpdated,
}: ModelPriceClientProps) {
  const [sortBy, setSortOption] = useState<SortOption>('price-asc');
  const [viewMode, setViewMode] = useState<ViewMode>('cards');
  const [fuelFilter, setFuelFilter] = useState<string>('ALL');
  const [gearFilter, setGearFilter] = useState<string>('ALL');
  const [expandedCharts, setExpandedCharts] = useState<Record<string, boolean>>({});
  const [expandedCalcs, setExpandedCalcs] = useState<Record<string, boolean>>({});
  const [alertModalOpen, setAlertModalOpen] = useState(false);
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

    let sumCurr = 0;
    let sumPrev = 0;
    for (const t of trims) {
      const curr = t.campaignPrice || t.price;
      if (curr > 0 && t.prevPrice && t.prevPrice > 0) {
        sumCurr += curr;
        sumPrev += t.prevPrice;
      }
    }
    const trendPct = sumPrev > 0 ? Number((((sumCurr - sumPrev) / sumPrev) * 100).toFixed(1)) : null;

    return { min, max, hasOtvExempt, hasCampaign, trendPct };
  }, [trims, brandSlug, modelSlug]);

  const modelSpecSummary = useMemo(() => {
    const hps = trims.map((t) => t.powerHp).filter((v): v is number => Boolean(v && v > 0));
    const torques = trims.map((t) => t.torqueNm).filter((v): v is number => Boolean(v && v > 0));
    const ranges = trims.map((t) => t.wltpRangeKm).filter((v): v is number => Boolean(v && v > 0));
    const dcPowers = trims.map((t) => t.dcChargeKw).filter((v): v is number => Boolean(v && v > 0));
    const dcTimes = trims.map((t) => t.dcChargeTimeMin).filter((v): v is number => Boolean(v && v > 0));
    const cons = trims.map((t) => t.fuelConsumption).filter((v): v is number => Boolean(v && v > 0));
    const drives = Array.from(new Set(trims.map((t) => t.drivetrain).filter((d): d is string => Boolean(d))));
    const gearboxes = Array.from(new Set(trims.map((t) => t.gearboxLabel || t.gear).filter((g): g is string => Boolean(g))));

    const fmtRange = (arr: number[], suffix: string) => {
      if (!arr.length) return null;
      const mn = Math.min(...arr);
      const mx = Math.max(...arr);
      return mn === mx ? `${mn} ${suffix}` : `${mn}–${mx} ${suffix}`;
    };

    const powerRange = fmtRange(hps, 'BG');
    const torqueRange = fmtRange(torques, 'Nm');
    const wltpRange = fmtRange(ranges, 'km WLTP');
    const isAllElectric = availableFuels.length > 0 && availableFuels.every((f) => f === 'Elektrik');
    const consUnit = isAllElectric ? 'kWh/100km' : 'L/100km';
    const consRange = cons.length
      ? (() => {
          const mn = Math.min(...cons);
          const mx = Math.max(...cons);
          return mn === mx ? `${mn} ${consUnit}` : `${mn}–${mx} ${consUnit}`;
        })()
      : null;

    const maxDcKw = dcPowers.length ? Math.max(...dcPowers) : null;
    const minDcMin = dcTimes.length ? Math.min(...dcTimes) : null;
    const chargeText = maxDcKw
      ? `${maxDcKw} kW DC${minDcMin ? ` · ~${minDcMin} dk` : ''}`
      : null;

    const warrantyText = warrantyYears
      ? `${warrantyYears} Yıl / ${warrantyKm ? `${(warrantyKm / 1000).toLocaleString('tr-TR')} bin km` : 'Sınırsız km'}`
      : null;

    return {
      powerRange,
      torqueRange,
      wltpRange,
      consRange,
      chargeText,
      drivesText: drives.join(' / ') || null,
      gearboxText: gearboxes.slice(0, 2).join(' / ') || null,
      warrantyText,
    };
  }, [trims, availableFuels, warrantyYears, warrantyKm]);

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
        if (sortBy === 'power-desc') return (b.powerHp ?? 0) - (a.powerHp ?? 0) || priceA - priceB;
        if (sortBy === 'cons-asc') return (a.fuelConsumption ?? 999) - (b.fuelConsumption ?? 999) || priceA - priceB;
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
                <span className="mp-hero__pill mp-hero__pill--neutral">
                  <Truck size={12} /> Hafif Ticari
                </span>
              )}
              {segment && (
                <span className="mp-hero__pill mp-hero__pill--neutral">
                  <Car size={12} /> {segment}
                </span>
              )}
              {!segment && bodyType && (
                <span className="mp-hero__pill mp-hero__pill--neutral">
                  <Car size={12} /> {BODY_TYPE_LABELS[bodyType as keyof typeof BODY_TYPE_LABELS] ?? bodyType}
                </span>
              )}
              {trunkVolumeL && trunkVolumeL > 0 && (
                <span className="mp-hero__pill mp-hero__pill--neutral">
                  <Luggage size={12} /> {trunkVolumeL.toLocaleString('tr-TR')} L {bodyType === 'Panelvan' ? 'Yük Hacmi' : 'Bagaj'}
                </span>
              )}
              {seats && seats > 0 && (
                <span className="mp-hero__pill mp-hero__pill--neutral">
                  {seats} Kişilik
                </span>
              )}
              {euroNcapStars && euroNcapStars > 0 && (
                <span className="mp-hero__pill mp-hero__pill--ncap">
                  <Award size={12} /> {euroNcapStars}★ Euro NCAP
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
                {priceSummary.trendPct !== null && priceSummary.trendPct !== 0 && (
                  <>
                    <div className="mp-hero__price-sep" />
                    <div className={`mp-hero__trend${priceSummary.trendPct < 0 ? ' is-down' : ' is-up'}`}>
                      <span className="mp-hero__price-lbl">Son Değişim</span>
                      <strong>
                        {priceSummary.trendPct < 0 ? <TrendingDown size={14} /> : <TrendingUp size={14} />}
                        {priceSummary.trendPct > 0 ? '+' : ''}%{String(priceSummary.trendPct).replace('.', ',')}
                      </strong>
                    </div>
                  </>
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

          {(modelSpecSummary.powerRange || modelSpecSummary.warrantyText || lengthMm) && (
            <div className="mp-hero__specs">
              {modelSpecSummary.powerRange && (
                <div className="mp-hspec">
                  <span>Güç &amp; Tork</span>
                  <strong>
                    {modelSpecSummary.powerRange}
                    {modelSpecSummary.torqueRange ? ` · ${modelSpecSummary.torqueRange}` : ''}
                  </strong>
                </div>
              )}
              {(modelSpecSummary.wltpRange || modelSpecSummary.consRange) && (
                <div className="mp-hspec">
                  <span>{modelSpecSummary.wltpRange ? 'Menzil / Tüketim' : 'Ortalama Tüketim'}</span>
                  <strong>
                    {modelSpecSummary.wltpRange ?? modelSpecSummary.consRange}
                    {modelSpecSummary.chargeText ? ` · ${modelSpecSummary.chargeText}` : ''}
                  </strong>
                </div>
              )}
              {(modelSpecSummary.gearboxText || modelSpecSummary.drivesText) && (
                <div className="mp-hspec">
                  <span>Şanzıman &amp; Çekiş</span>
                  <strong>
                    {[modelSpecSummary.gearboxText, modelSpecSummary.drivesText].filter(Boolean).join(' · ')}
                  </strong>
                </div>
              )}
              {(lengthMm || modelSpecSummary.warrantyText) && (
                <div className="mp-hspec">
                  <span>{lengthMm ? 'Boyutlar (U × G · Aks)' : 'Garanti'}</span>
                  <strong>
                    {lengthMm
                      ? `${lengthMm.toLocaleString('tr-TR')} × ${(widthMm ?? 0).toLocaleString('tr-TR')} mm${wheelbaseMm ? ` · ${wheelbaseMm.toLocaleString('tr-TR')}` : ''}${groundClearanceMm ? ` · ${groundClearanceMm} mm yerden` : ''}`
                      : modelSpecSummary.warrantyText}
                  </strong>
                </div>
              )}
              {lengthMm && modelSpecSummary.warrantyText && (
                <div className="mp-hspec">
                  <span>Araç Garantisi</span>
                  <strong>
                    <Shield size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
                    {modelSpecSummary.warrantyText}
                    {batteryWarrantyYears ? ` · Batarya ${batteryWarrantyYears} Yıl` : ''}
                  </strong>
                </div>
              )}
            </div>
          )}
        </header>

        {/* Controls: Fuel/Gear Chips + View Mode + Sort */}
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

          <div className="mp-controls__right">
            <div className="mp-view" role="group" aria-label="Görünüm biçimi">
              <button
                type="button"
                className={`mp-view__btn${viewMode === 'cards' ? ' mp-view__btn--on' : ''}`}
                onClick={() => setViewMode('cards')}
                title="Kart görünümü"
                aria-label="Kart görünümü"
              >
                <LayoutGrid size={14} />
                <span>Kartlar</span>
              </button>
              <button
                type="button"
                className={`mp-view__btn${viewMode === 'table' ? ' mp-view__btn--on' : ''}`}
                onClick={() => setViewMode('table')}
                title="Karşılaştırma tablosu"
                aria-label="Karşılaştırma tablosu"
              >
                <List size={14} />
                <span>Tablo</span>
              </button>
            </div>

            <div className="sort-group">
              <div className="sort-label">
                <ArrowUpDown size={14} />
                <span>Sıralama</span>
              </div>
              <CustomSelect
                ariaLabel="Sıralama"
                size="sm"
                align="right"
                searchable={false}
                value={sortBy}
                onChange={(val) => setSortOption(val as SortOption)}
                options={SORT_OPTIONS}
              />
            </div>
          </div>
        </div>

        {/* Trims Grid or Table */}
        {sortedTrims.length === 0 ? (
          <div className="price-empty">
            <AlertCircle size={40} strokeWidth={1.5} />
            <p>Seçili filtrelere uygun donanım bulunamadı.</p>
          </div>
        ) : viewMode === 'cards' ? (
          <div className="price-grid anim-in anim-delay-1">
            {sortedTrims.map((trim, i) => {
              const effectivePrice = trim.campaignPrice || trim.price;
              const isOtvEligible = isOtvExemptEligible2026(effectivePrice, brandSlug, modelSlug);
              const isCalcOpen = !!expandedCalcs[trim.id];
              const isChartOpen = !!expandedCharts[trim.id];
              const deltaFromBase = priceSummary && effectivePrice > 0 ? effectivePrice - priceSummary.min : 0;
              const campaignDiscountPct =
                trim.campaignPrice && trim.price > trim.campaignPrice
                  ? Math.round(((trim.price - trim.campaignPrice) / trim.price) * 100)
                  : null;
              const subtitle = cleanTrimSubtitle(trim);
              const cost100Km = estimateCostPer100Km(trim.fuel, trim.fuelConsumption);
              const taxInfo =
                effectivePrice > 0
                  ? calculateTurkeyTaxBreakdown({
                      grossPrice: effectivePrice,
                      fuel: trim.fuel,
                      engine: trim.engine,
                      trimName: trim.name,
                      brandSlug,
                      modelSlug,
                      vehicleCategory,
                      bodyType,
                    })
                  : null;
              const mtvInfo =
                effectivePrice > 0
                  ? calculate2026Mtv({
                      grossPrice: effectivePrice,
                      fuel: trim.fuel,
                      engine: trim.engine,
                      trimName: trim.name,
                    })
                  : null;
              const loanInfo =
                effectivePrice > 0
                  ? getBddkLoanRule(effectivePrice, trim.fuel, vehicleCategory)
                  : null;

              return (
                <div
                  key={trim.id}
                  className={`trim-card${isCalcOpen || isChartOpen ? ' trim-card--expanded' : ''}`}
                  style={{ animationDelay: `${i * 35}ms` }}
                >
                  <div className="trim-card__content">
                    <div className="mp-trim-head">
                      <div className="mp-trim-title-wrap">
                        <h3 className="trim-name">{trim.name}</h3>
                        {subtitle && <p className="mp-trim-sub">{subtitle}</p>}
                      </div>
                      <div className="mp-trim-badges">
                        {deltaFromBase === 0 && sortedTrims.length > 1 ? (
                          <span className="mp-base-pill">Baz Paket</span>
                        ) : deltaFromBase > 0 ? (
                          <span className="mp-delta-pill">+{PRICE_FMT.format(deltaFromBase)}</span>
                        ) : null}
                        {campaignDiscountPct !== null && campaignDiscountPct > 0 && (
                          <span className="mp-deal-pill">-%{campaignDiscountPct}</span>
                        )}
                        {isOtvEligible && (
                          <span className="mp-otv-tag">
                            <ShieldCheck size={11} /> ÖTV Muaf
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mp-trim-specs-grid">
                      {(trim.powerHp || trim.torqueNm) && (
                        <div className="mp-tspec">
                          <span>Güç &amp; Tork</span>
                          <strong>
                            {trim.powerHp ? `${trim.powerHp} BG` : '—'}
                            {trim.torqueNm ? ` · ${trim.torqueNm} Nm` : ''}
                          </strong>
                        </div>
                      )}
                      {(trim.gearboxLabel || trim.gear || trim.drivetrain) && (
                        <div className="mp-tspec">
                          <span>Aktarma</span>
                          <strong>
                            {[trim.gearboxLabel || trim.gear, trim.drivetrain].filter(Boolean).join(' · ')}
                          </strong>
                        </div>
                      )}
                      {trim.fuelConsumption && (
                        <div className="mp-tspec">
                          <span>Tüketim{cost100Km ? ' (100 km)' : ''}</span>
                          <strong>
                            {String(trim.fuelConsumption).replace('.', ',')} {trim.fuel === 'Elektrik' ? 'kWh' : 'L'}
                            {cost100Km ? ` · ~${PRICE_FMT.format(cost100Km)}` : ''}
                          </strong>
                        </div>
                      )}
                      {trim.wltpRangeKm ? (
                        <div className="mp-tspec">
                          <span>Menzil &amp; Şarj</span>
                          <strong>
                            {trim.wltpRangeKm} km WLTP
                            {trim.dcChargeKw
                              ? ` · ${trim.dcChargeKw} kW DC${trim.dcChargeTimeMin ? ` (${trim.dcChargeTimeMin} dk)` : ''}`
                              : trim.batteryKwh
                                ? ` · ${trim.batteryKwh} kWh`
                                : ''}
                          </strong>
                        </div>
                      ) : (trim.acceleration0to100 || trim.topSpeedKmh) ? (
                        <div className="mp-tspec">
                          <span>Performans</span>
                          <strong>
                            {trim.acceleration0to100 ? `0-100: ${String(trim.acceleration0to100).replace('.', ',')} sn` : ''}
                            {trim.acceleration0to100 && trim.topSpeedKmh ? ' · ' : ''}
                            {trim.topSpeedKmh ? `${trim.topSpeedKmh} km/s` : ''}
                          </strong>
                        </div>
                      ) : null}
                    </div>

                    {trim.highlights && trim.highlights.length > 0 && (
                      <ul className="mp-trim-highlights">
                        {trim.highlights.map((item, idx) => (
                          <li key={idx}>
                            <Check size={12} aria-hidden="true" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {taxInfo && mtvInfo && loanInfo && (
                      <div className="mp-finance-strip">
                        <span>%{Math.round(taxInfo.otvRate * 100)} ÖTV</span>
                        <span>MTV {PRICE_FMT.format(mtvInfo.annualMtv)}/yıl</span>
                        <span>
                          {loanInfo.isEligible && loanInfo.maxLoanAmount > 0
                            ? `Kredi %${Math.round(loanInfo.maxLoanRatio * 100)} (${loanInfo.maxMonths} ay)`
                            : 'Kredi limiti üstü'}
                        </span>
                      </div>
                    )}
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
            })}
          </div>
        ) : (
          <div className="mp-table-wrap anim-in anim-delay-1">
            <table className="mp-table">
              <thead>
                <tr>
                  <th>Donanım &amp; Motor</th>
                  <th>Güç / Tork</th>
                  <th>Aktarma</th>
                  <th>Tüketim / 0-100</th>
                  <th>ÖTV &amp; MTV</th>
                  <th className="num">Fiyat &amp; Fark</th>
                  <th className="num">Detay</th>
                </tr>
              </thead>
              <tbody>
                {sortedTrims.map((trim) => {
                  const effectivePrice = trim.campaignPrice || trim.price;
                  const deltaFromBase = priceSummary && effectivePrice > 0 ? effectivePrice - priceSummary.min : 0;
                  const subtitle = cleanTrimSubtitle(trim);
                  const isCalcOpen = !!expandedCalcs[trim.id];
                  const isChartOpen = !!expandedCharts[trim.id];
                  const taxInfo =
                    effectivePrice > 0
                      ? calculateTurkeyTaxBreakdown({
                          grossPrice: effectivePrice,
                          fuel: trim.fuel,
                          engine: trim.engine,
                          trimName: trim.name,
                          brandSlug,
                          modelSlug,
                          vehicleCategory,
                          bodyType,
                        })
                      : null;
                  const mtvInfo =
                    effectivePrice > 0
                      ? calculate2026Mtv({
                          grossPrice: effectivePrice,
                          fuel: trim.fuel,
                          engine: trim.engine,
                          trimName: trim.name,
                        })
                      : null;

                  return (
                    <Fragment key={trim.id}>
                      <tr className={isCalcOpen || isChartOpen ? 'mp-table__row--open' : undefined}>
                        <td>
                          <div className="mp-table__name">{trim.name}</div>
                          {subtitle && <div className="mp-table__sub">{subtitle}</div>}
                        </td>
                        <td className="num">
                          <div>{trim.powerHp ? `${trim.powerHp} BG` : '—'}</div>
                          {trim.torqueNm && <div className="mp-table__sub">{trim.torqueNm} Nm</div>}
                        </td>
                        <td>
                          <div>{trim.gearboxLabel || trim.gear || '—'}</div>
                          {trim.drivetrain && <div className="mp-table__sub">{trim.drivetrain}</div>}
                        </td>
                        <td className="num">
                          <div>
                            {trim.fuelConsumption
                              ? `${String(trim.fuelConsumption).replace('.', ',')} ${trim.fuel === 'Elektrik' ? 'kWh' : 'L'}/100`
                              : '—'}
                          </div>
                          {trim.wltpRangeKm ? (
                            <div className="mp-table__sub">{trim.wltpRangeKm} km WLTP</div>
                          ) : trim.acceleration0to100 ? (
                            <div className="mp-table__sub">0-100: {String(trim.acceleration0to100).replace('.', ',')} sn</div>
                          ) : null}
                        </td>
                        <td className="num">
                          {taxInfo ? <div>%{Math.round(taxInfo.otvRate * 100)} ÖTV</div> : <div>—</div>}
                          {mtvInfo && <div className="mp-table__sub">MTV {PRICE_FMT.format(mtvInfo.annualMtv)}</div>}
                        </td>
                        <td className="num">
                          <div className="mp-table__price">{PRICE_FMT.format(effectivePrice)}</div>
                          {trim.campaignPrice ? (
                            <div className="mp-table__sub line-through">{PRICE_FMT.format(trim.price)}</div>
                          ) : deltaFromBase > 0 ? (
                            <div className="mp-table__sub">+{PRICE_FMT.format(deltaFromBase)}</div>
                          ) : (
                            <div className="mp-table__sub">Baz Paket</div>
                          )}
                        </td>
                        <td className="num">
                          <div className="mp-table__actions">
                            {effectivePrice > 0 && (
                              <button
                                type="button"
                                className={`mp-calc-btn${isCalcOpen ? ' mp-calc-btn--on' : ''}`}
                                onClick={() => toggleCalc(trim.id)}
                                title="Vergi, Kredi & MTV"
                              >
                                <Calculator size={13} />
                              </button>
                            )}
                            <PriceChartButton
                              expanded={isChartOpen}
                              onToggle={() => toggleChart(trim.id)}
                              size="sm"
                            />
                          </div>
                        </td>
                      </tr>
                      {(isCalcOpen || isChartOpen) && (
                        <tr className="mp-table__drawer">
                          <td colSpan={7}>
                            {isCalcOpen && effectivePrice > 0 && (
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
                            )}
                            {isChartOpen && (
                              <div style={{ marginTop: isCalcOpen ? 16 : 0 }}>
                                <PriceHistoryChart trimId={trim.id} compact={true} />
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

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
        .mp-hero__pill--neutral {
          background: var(--bg-glass-strong);
          border: 1px solid var(--border-subtle);
          color: var(--fg-secondary);
        }
        .mp-hero__pill--ncap {
          background: rgba(59, 130, 246, 0.12);
          color: #93c5fd;
          border: 1px solid rgba(59, 130, 246, 0.28);
        }
        .mp-hero__trend strong {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          font-size: 1.05rem;
          font-weight: 800;
          font-variant-numeric: tabular-nums;
        }
        .mp-hero__trend.is-down strong {
          color: #10b981;
        }
        .mp-hero__trend.is-up strong {
          color: #f87171;
        }
        .mp-hero__specs {
          grid-column: 1 / -1;
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
          gap: 0.75rem 1.25rem;
          padding-top: 1.15rem;
          margin-top: 0.25rem;
          border-top: 1px solid var(--border-subtle);
        }
        .mp-hspec {
          display: flex;
          flex-direction: column;
          gap: 2px;
          min-width: 0;
        }
        .mp-hspec span {
          font-size: 0.7rem;
          font-weight: 650;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          color: var(--fg-muted);
        }
        .mp-hspec strong {
          font-size: 0.86rem;
          font-weight: 700;
          color: var(--fg-primary);
          font-variant-numeric: tabular-nums;
          line-height: 1.35;
        }
        .mp-controls {
          display: flex;
          flex-wrap: wrap;
          justify-content: space-between;
          align-items: center;
          gap: 0.9rem;
        }
        .mp-controls__right {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 0.6rem;
          margin-left: auto;
        }
        .mp-view {
          display: inline-flex;
          align-items: center;
          padding: 4px;
          border-radius: 12px;
          background: rgba(255, 255, 255, 0.03);
          border: 1px solid var(--border-subtle);
          gap: 2px;
        }
        .mp-view__btn {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          height: 34px;
          padding: 0 0.72rem;
          border: none;
          border-radius: 8px;
          background: transparent;
          color: var(--fg-secondary);
          font-size: 0.78rem;
          font-weight: 650;
          cursor: pointer;
          transition: background-color 0.15s, color 0.15s;
        }
        .mp-view__btn:not(.mp-view__btn--on):hover {
          color: var(--fg-primary);
        }
        .mp-view__btn.mp-view__btn--on {
          background: var(--fg-primary);
          color: var(--bg-main);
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
          align-items: flex-start;
          justify-content: space-between;
          gap: 0.55rem 0.75rem;
          margin-bottom: 0.9rem;
        }
        .mp-trim-title-wrap {
          min-width: 0;
          flex: 1 1 160px;
        }
        .mp-trim-title-wrap .trim-name {
          margin-bottom: 0;
        }
        .mp-trim-sub {
          margin: 3px 0 0;
          font-size: 0.78rem;
          font-weight: 550;
          color: var(--fg-secondary);
          line-height: 1.35;
        }
        .mp-trim-badges {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: flex-end;
          gap: 0.35rem;
        }
        .mp-base-pill,
        .mp-delta-pill,
        .mp-deal-pill {
          display: inline-flex;
          align-items: center;
          padding: 3px 8px;
          border-radius: 99px;
          font-size: 0.7rem;
          font-weight: 700;
          font-variant-numeric: tabular-nums;
          white-space: nowrap;
        }
        .mp-base-pill {
          background: rgba(255, 255, 255, 0.05);
          border: 1px solid var(--border-subtle);
          color: var(--fg-secondary);
        }
        .mp-delta-pill {
          background: rgba(255, 255, 255, 0.05);
          border: 1px solid var(--border-subtle);
          color: var(--fg-primary);
        }
        .mp-deal-pill {
          background: rgba(245, 158, 11, 0.14);
          border: 1px solid rgba(245, 158, 11, 0.3);
          color: #f59e0b;
        }
        .mp-trim-specs-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 0.5rem;
          margin-bottom: 0.85rem;
        }
        .mp-tspec {
          padding: 0.55rem 0.7rem;
          border-radius: 10px;
          background: rgba(255, 255, 255, 0.025);
          border: 1px solid var(--border-subtle);
          min-width: 0;
        }
        .mp-tspec span {
          display: block;
          font-size: 0.67rem;
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.04em;
          color: var(--fg-muted);
          margin-bottom: 2px;
        }
        .mp-tspec strong {
          display: block;
          font-size: 0.78rem;
          font-weight: 650;
          color: var(--fg-primary);
          font-variant-numeric: tabular-nums;
          line-height: 1.3;
        }
        .mp-trim-highlights {
          list-style: none;
          margin: 0 0 0.85rem;
          padding: 0;
          display: flex;
          flex-direction: column;
          gap: 0.34rem;
        }
        .mp-trim-highlights li {
          display: flex;
          align-items: flex-start;
          gap: 0.45rem;
          font-size: 0.77rem;
          line-height: 1.4;
          color: var(--fg-secondary);
        }
        .mp-trim-highlights li svg {
          color: #10b981;
          flex-shrink: 0;
          margin-top: 2px;
        }
        .mp-finance-strip {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 0.35rem 0.65rem;
          padding: 0.5rem 0.7rem;
          border-radius: 10px;
          background: rgba(16, 185, 129, 0.07);
          border: 1px solid rgba(16, 185, 129, 0.18);
          font-size: 0.72rem;
          font-weight: 650;
          color: var(--fg-primary);
          font-variant-numeric: tabular-nums;
        }
        .mp-finance-strip span + span::before {
          content: '·';
          margin-right: 0.65rem;
          color: var(--fg-muted);
        }
        .mp-table-wrap {
          width: 100%;
          overflow-x: auto;
          border-radius: 18px;
          border: 1px solid var(--border-subtle);
          background: var(--bg-card);
        }
        .mp-table {
          width: 100%;
          border-collapse: collapse;
          min-width: 780px;
          font-variant-numeric: tabular-nums;
        }
        .mp-table th {
          padding: 0.85rem 1rem;
          text-align: left;
          font-size: 0.71rem;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          color: var(--fg-muted);
          border-bottom: 1px solid var(--border-subtle);
          background: rgba(255, 255, 255, 0.02);
        }
        .mp-table th.num,
        .mp-table td.num {
          text-align: right;
        }
        .mp-table td {
          padding: 0.9rem 1rem;
          font-size: 0.82rem;
          color: var(--fg-primary);
          border-bottom: 1px solid var(--border-subtle);
          vertical-align: middle;
        }
        .mp-table tbody tr:last-child td {
          border-bottom: none;
        }
        .mp-table tbody tr:not(.mp-table__drawer):hover {
          background: rgba(255, 255, 255, 0.025);
        }
        .mp-table__name {
          font-weight: 750;
          color: var(--fg-primary);
          font-size: 0.88rem;
        }
        .mp-table__sub {
          font-size: 0.73rem;
          color: var(--fg-muted);
          margin-top: 2px;
        }
        .mp-table__price {
          font-weight: 800;
          font-size: 0.92rem;
          color: var(--fg-primary);
        }
        .mp-table__actions {
          display: inline-flex;
          align-items: center;
          gap: 0.4rem;
        }
        .mp-table__drawer td {
          background: rgba(255, 255, 255, 0.015);
          padding: 1rem 1.25rem;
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
        [data-theme='light'] .mp-hero__pill--neutral {
          background: #f3f2ee;
          border-color: rgba(24, 24, 21, 0.11);
          color: #474641;
        }
        [data-theme='light'] .mp-hero__pill--ncap {
          background: #eaf1fe;
          border-color: rgba(29, 78, 216, 0.25);
          color: #1d4ed8;
        }
        [data-theme='light'] .mp-hero__trend.is-down strong {
          color: #047857;
        }
        [data-theme='light'] .mp-hero__trend.is-up strong {
          color: #b91c1c;
        }
        [data-theme='light'] .mp-view {
          background: #ffffff;
          border-color: rgba(24, 24, 21, 0.12);
        }
        [data-theme='light'] .mp-base-pill,
        [data-theme='light'] .mp-delta-pill {
          background: #f3f2ee;
          border-color: rgba(24, 24, 21, 0.12);
          color: #141412;
        }
        [data-theme='light'] .mp-deal-pill {
          background: #fef3e2;
          border-color: rgba(154, 91, 4, 0.26);
          color: #9a5b04;
        }
        [data-theme='light'] .mp-tspec {
          background: #f8f7f4;
          border-color: rgba(24, 24, 21, 0.1);
        }
        [data-theme='light'] .mp-trim-highlights li svg {
          color: #047857;
        }
        [data-theme='light'] .mp-finance-strip {
          background: #e6f4ee;
          border-color: rgba(4, 120, 87, 0.22);
          color: #141412;
        }
        [data-theme='light'] .mp-table-wrap {
          background: #ffffff;
          border-color: rgba(24, 24, 21, 0.12);
          box-shadow: var(--shadow-md);
        }
        [data-theme='light'] .mp-table th {
          background: #f8f7f4;
        }
        [data-theme='light'] .mp-table tbody tr:not(.mp-table__drawer):hover {
          background: #f8f7f4;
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

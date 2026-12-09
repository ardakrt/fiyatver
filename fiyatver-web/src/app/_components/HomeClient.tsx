'use client';

/* Hallmark · pre-emit critique: P5 H5 E5 S5 R5 V5
 * genre: editorial · macrostructure: 15 Split Studio (Alternating Narrative & Live Proof Diptychs + Membership Comparison Ledger)
 * theme: FiyatVer system tokens (Obsidian Dark / Porcelain Stone Light + restrained emerald savings ink)
 */

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowRight,
  ArrowUpRight,
  BellRing,
  Bike,
  Car,
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  GitCompareArrows,
  Minus,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { BrandLogo } from '@/components/BrandLogo';
import { BrandLogoStrip } from './BrandLogoStrip';
import { OTV_EXEMPT_CEILING_2026 } from '@/lib/turkey-tax';

export interface ShowcaseBrand {
  id: string;
  name: string;
  slug: string;
  _count?: { models: number };
}

export interface ShowcaseVehicle {
  id: string;
  kind: 'car' | 'moto';
  brandName: string;
  brandSlug: string;
  modelName: string;
  modelSlug: string;
  trimName: string;
  imageUrl: string | null;
  href: string;
  listPrice: number;
  campaignPrice: number | null;
  effectivePrice: number;
  savingsAmount: number;
  discountPct: number;
  fuel: string | null;
  gear: string | null;
  engine: string | null;
  engineCc?: number | null;
  powerHp?: number | null;
  licenseClass?: string | null;
  bodyLabel?: string | null;
  tax: {
    basePrice: number;
    otvAmount: number;
    kdvAmount: number;
    otvRatePct: number;
    taxSharePct: number;
    bracketLabel: string;
    otvExemptEstimatedPrice: number | null;
  };
}

export interface ShowcaseMove {
  id: string;
  brandName: string;
  brandSlug: string;
  modelName: string;
  trimName: string;
  href: string;
  prevPrice: number;
  currentPrice: number;
  deltaAmount: number;
  deltaPct: number;
  kind: 'drop' | 'hike' | 'campaign';
  dateLabel: string;
}

export interface ShowcaseFuelStat {
  fuel: string;
  label: string;
  modelCount: number;
  avgPrice: number;
  minPrice: number;
  sharePct: number;
  cheapestLabel: string;
  cheapestHref: string;
}

export interface HomeShowcaseData {
  brands: ShowcaseBrand[];
  counts: {
    carBrands: number;
    carModels: number;
    carTrims: number;
    motoBrands: number;
    motoModels: number;
    motoTrims: number;
    campaignCount: number;
    otvExemptCount: number;
    maxSavingsAmount: number;
  };
  featuredCars: ShowcaseVehicle[];
  featuredMotos: ShowcaseVehicle[];
  recentMoves: ShowcaseMove[];
  otvShowcase: {
    brandName: string;
    brandSlug: string;
    modelName: string;
    trimName: string;
    href: string;
    effectivePrice: number;
    basePrice: number;
    otvAmount: number;
    kdvAmount: number;
    otvRatePct: number;
    taxSharePct: number;
    bracketLabel: string;
    localFactoryLabel: string | null;
    otvExemptEstimatedPrice: number | null;
    bddkMaxMonths: number;
    bddkMaxLoanAmount: number;
    bddkBandLabel: string;
  } | null;
  comparePair: ShowcaseVehicle[];
  fuelStats: ShowcaseFuelStat[];
}

type HeroSegment = 'car' | 'moto';
type ToolTab = 'tax' | 'compare' | 'fuel';
type AlertPreset = 'any' | '3' | '5' | '10';

const PRICE_FMT = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  maximumFractionDigits: 0,
});

const NUM_FMT = new Intl.NumberFormat('tr-TR');

const ALERT_PRESETS: ReadonlyArray<{ key: AlertPreset; label: string; pct: number }> = [
  { key: '3', label: '-%3', pct: 3 },
  { key: '5', label: '-%5', pct: 5 },
  { key: '10', label: '-%10', pct: 10 },
  { key: 'any', label: 'Her Düşüş', pct: 0 },
];

const MEMBERSHIP_ROWS: ReadonlyArray<{
  feature: string;
  guest: string | boolean;
  member: string | boolean;
}> = [
  {
    feature: 'Tüm otomobil, hafif ticari ve motosiklet fiyat listeleri',
    guest: true,
    member: true,
  },
  {
    feature: '2026 ÖTV, fabrika opsiyon matrahı, BDDK kredi ve 5 yıllık TCO hesabı',
    guest: true,
    member: true,
  },
  {
    feature: '3 araca kadar yan yana donanım ve fiyat karşılaştırması',
    guest: true,
    member: true,
  },
  {
    feature: 'Favori Garajı',
    guest: 'Yalnızca bu tarayıcı',
    member: 'Bulutta saklanır, tüm cihazlarda senkron',
  },
  {
    feature: 'Hedef Fiyat & İndirim Alarmı kurma',
    guest: false,
    member: 'Sınırsız model için anlık alarm',
  },
  {
    feature: 'Üst menü Canlı Bildirim Merkezi ve alarm takibi',
    guest: false,
    member: 'Aktif bildirim rozeti & tek tıkla yönetim',
  },
  {
    feature: 'Misafir favorilerini tek tıkla hesaba aktarma & profil ayarları',
    guest: false,
    member: 'Otomatik aktarım · e-posta veya Google',
  },
];

export function HomeClient({ data }: { data: HomeShowcaseData }) {
  const [heroSeg, setHeroSeg] = useState<HeroSegment>('car');
  const [carIdx, setCarIdx] = useState(0);
  const [motoIdx, setMotoIdx] = useState(0);
  const [proofPaused, setProofPaused] = useState(false);
  const [toolTab, setToolTab] = useState<ToolTab>('tax');
  const [alertPreset, setAlertPreset] = useState<AlertPreset>('5');
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const { isAuthenticated } = useAuth();

  const heroList = heroSeg === 'car' ? data.featuredCars : data.featuredMotos;
  const rawIdx = heroSeg === 'car' ? carIdx : motoIdx;
  const safeIdx =
    heroList.length > 0 ? ((rawIdx % heroList.length) + heroList.length) % heroList.length : 0;

  const setActiveDealIdx = (nextIdx: number) => {
    if (heroSeg === 'car') setCarIdx(nextIdx);
    else setMotoIdx(nextIdx);
  };

  useEffect(() => {
    if (proofPaused || heroList.length <= 1) return;
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (heroSeg === 'car') {
        setCarIdx((prev) => (prev + 1) % data.featuredCars.length);
      } else {
        setMotoIdx((prev) => (prev + 1) % data.featuredMotos.length);
      }
    }, 6000);

    return () => window.clearInterval(timer);
  }, [proofPaused, heroSeg, heroList.length, data.featuredCars.length, data.featuredMotos.length]);

  const leadVehicle = heroList[safeIdx] ?? data.featuredCars[0] ?? data.featuredMotos[0] ?? null;
  const upcomingVehicles = useMemo(() => {
    if (heroList.length <= 1) return [];
    const out: Array<{ item: ShowcaseVehicle; idx: number }> = [];
    const count = Math.min(2, heroList.length - 1);
    for (let step = 1; step <= count; step++) {
      const idx = (safeIdx + step) % heroList.length;
      out.push({ item: heroList[idx], idx });
    }
    return out;
  }, [heroList, safeIdx]);

  const totalBrands = data.counts.carBrands + data.counts.motoBrands;
  const totalModels = data.counts.carModels + data.counts.motoModels;
  const totalTrims = data.counts.carTrims + data.counts.motoTrims;

  const alertVehicle = data.featuredCars[0] ?? leadVehicle;
  const activeAlertOption = useMemo(
    () => ALERT_PRESETS.find((p) => p.key === alertPreset) ?? ALERT_PRESETS[1],
    [alertPreset]
  );

  const computedTargetPrice = useMemo(() => {
    if (!alertVehicle) return 0;
    if (activeAlertOption.pct === 0) return alertVehicle.effectivePrice;
    return Math.round((alertVehicle.effectivePrice * (1 - activeAlertOption.pct / 100)) / 1000) * 1000;
  }, [alertVehicle, activeAlertOption]);

  const computedDropSavings = alertVehicle
    ? Math.max(0, alertVehicle.effectivePrice - computedTargetPrice)
    : 0;

  const compareHref = useMemo(() => {
    if (data.comparePair.length < 2) return '/karsilastir';
    const joined = data.comparePair.map((c) => `${c.brandSlug}/${c.modelSlug}`).join(',');
    return `/karsilastir?models=${encodeURIComponent(joined)}`;
  }, [data.comparePair]);

  return (
    <div className="hm-studio">
      {/* ── BAND 1: SPLIT STUDIO HERO (POSITIONING LEFT ↔ LIVE SHOWROOM PROOF RIGHT) ── */}
      <section className="hm-hero" aria-label="FiyatVer tanıtım">
        <div className="hm-wrap hm-split hm-split--hero">
          <div className="hm-col hm-hero__copy">
            <h1 className="hm-h1">
              Türkiye’nin sıfır otomobil ve motosiklet fiyat masası.
            </h1>
            <p className="hm-lead">
              Yetkili distribütörlerin resmi anahtar teslim listeleri, nakit kampanya farkları,
              2026 ÖTV/KDV dökümü ve günlük zam hareketleri — reklamsız, bağımsız tek platformda.
            </p>

            <div className="hm-actions">
              {isAuthenticated ? (
                <Link href="/favorilerim" className="hm-btn hm-btn--solid">
                  <span>Garajımı ve Alarmlarımı Aç</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              ) : (
                <Link href="/register" className="hm-btn hm-btn--solid">
                  <span>Ücretsiz Hesap Oluştur</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              )}
              <Link href="/markalar" className="hm-btn hm-btn--outline">
                <span>Fiyat Listelerini İncele</span>
                <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </div>

            <dl className="hm-truth" aria-label="Canlı katalog kapsamı">
              <div className="hm-truth__cell">
                <dt>Resmi marka</dt>
                <dd>{NUM_FMT.format(totalBrands)}</dd>
                <span>
                  {data.counts.carBrands} oto · {data.counts.motoBrands} moto
                </span>
              </div>
              <div className="hm-truth__cell">
                <dt>Aktif model</dt>
                <dd>{NUM_FMT.format(totalModels)}</dd>
                <span>Günlük senkron</span>
              </div>
              <div className="hm-truth__cell">
                <dt>Donanım paketi</dt>
                <dd>{NUM_FMT.format(totalTrims)}</dd>
                <span>Teknik veri dahil</span>
              </div>
              <div className="hm-truth__cell">
                <dt>Aktif kampanya</dt>
                <dd className="hm-val-em">{NUM_FMT.format(data.counts.campaignCount)}</dd>
                <span>
                  {data.counts.otvExemptCount} ÖTV muafiyetli
                </span>
              </div>
            </dl>
          </div>

          {/* Right Half: Live Catalog Specimen */}
          <div className="hm-col">
            <div
              className="hm-proof"
              onMouseEnter={() => setProofPaused(true)}
              onMouseLeave={() => setProofPaused(false)}
              onFocusCapture={() => setProofPaused(true)}
              onBlurCapture={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  setProofPaused(false);
                }
              }}
            >
              <div className="hm-proof__bar">
                <div className="hm-seg" role="tablist" aria-label="Canlı katalog önizlemesi">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={heroSeg === 'car'}
                    className={`hm-seg__btn${heroSeg === 'car' ? ' hm-seg__btn--on' : ''}`}
                    onClick={() => setHeroSeg('car')}
                  >
                    <Car size={14} aria-hidden="true" />
                    <span>Otomobil</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={heroSeg === 'moto'}
                    className={`hm-seg__btn${heroSeg === 'moto' ? ' hm-seg__btn--on' : ''}`}
                    onClick={() => setHeroSeg('moto')}
                  >
                    <Bike size={14} aria-hidden="true" />
                    <span>Motosiklet</span>
                  </button>
                </div>

                <div className="hm-proof__right">
                  {heroList.length > 1 && (
                    <div className="hm-stepper" role="group" aria-label="Fırsat vitrini geçişi">
                      <button
                        type="button"
                        className="hm-stepper__btn"
                        aria-label="Önceki fırsat"
                        onClick={() =>
                          setActiveDealIdx((safeIdx - 1 + heroList.length) % heroList.length)
                        }
                      >
                        <ChevronLeft size={14} aria-hidden="true" />
                      </button>
                      <span className="hm-stepper__count">
                        {safeIdx + 1}/{heroList.length}
                      </span>
                      <button
                        type="button"
                        className="hm-stepper__btn"
                        aria-label="Sonraki fırsat"
                        onClick={() => setActiveDealIdx((safeIdx + 1) % heroList.length)}
                      >
                        <ChevronRight size={14} aria-hidden="true" />
                      </button>
                    </div>
                  )}

                  <Link
                    href={heroSeg === 'car' ? '/markalar' : '/motosiklet'}
                    className="hm-text-link"
                  >
                    <span>{heroSeg === 'car' ? 'Tüm otomobiller' : 'Tüm motosikletler'}</span>
                    <ArrowUpRight size={13} aria-hidden="true" />
                  </Link>
                </div>
              </div>

              {leadVehicle && (
                <div key={heroSeg} className="hm-specimen">
                  <div key={`${heroSeg}-${leadVehicle.id}`} className="hm-specimen__focus">
                    <div className="hm-specimen__head">
                      <div className="hm-specimen__brand">
                        <BrandLogo name={leadVehicle.brandName} slug={leadVehicle.brandSlug} priority />
                        <div>
                          <span className="hm-mono-muted">
                            {leadVehicle.brandName}
                            {leadVehicle.licenseClass ? ` · ${leadVehicle.licenseClass} Ehliyet` : ''}
                          </span>
                          <Link href={leadVehicle.href} className="hm-specimen__name">
                            {leadVehicle.modelName}
                          </Link>
                        </div>
                      </div>

                      {leadVehicle.savingsAmount > 0 && (
                        <span className="hm-pill-em">
                          -{PRICE_FMT.format(leadVehicle.savingsAmount)}
                          {leadVehicle.discountPct >= 0.5
                            ? ` · %${leadVehicle.discountPct.toFixed(1)}`
                            : ''}
                        </span>
                      )}
                    </div>

                    <Link href={leadVehicle.href} className="hm-specimen__stage">
                      {leadVehicle.imageUrl && !brokenImages[leadVehicle.id] ? (
                        <Image
                          src={leadVehicle.imageUrl}
                          alt={`${leadVehicle.brandName} ${leadVehicle.modelName}`}
                          fill
                          sizes="(max-width: 960px) 100vw, 520px"
                          priority
                          fetchPriority="high"
                          style={{ objectFit: 'contain' }}
                          unoptimized
                          onError={() =>
                            setBrokenImages((prev) => ({ ...prev, [leadVehicle.id]: true }))
                          }
                        />
                      ) : leadVehicle.kind === 'moto' ? (
                        <Bike size={44} strokeWidth={1.2} opacity={0.3} />
                      ) : (
                        <Car size={44} strokeWidth={1.2} opacity={0.3} />
                      )}
                    </Link>

                    <div className="hm-specimen__price-row">
                      <div className="hm-specimen__trim">
                        <strong>{leadVehicle.trimName}</strong>
                        <span>
                          {[leadVehicle.fuel, leadVehicle.gear].filter(Boolean).join(' · ') ||
                            leadVehicle.tax.bracketLabel}
                        </span>
                      </div>
                      <div className="hm-specimen__prices">
                        {leadVehicle.campaignPrice && (
                          <span className="hm-strike">{PRICE_FMT.format(leadVehicle.listPrice)}</span>
                        )}
                        <strong className="hm-price-lg">
                          {PRICE_FMT.format(leadVehicle.effectivePrice)}
                        </strong>
                      </div>
                    </div>

                    {/* Live 2026 Tax Composition Strip */}
                    <div className="hm-tax-mini">
                      <div className="hm-tax-mini__bar" aria-hidden="true">
                        <span
                          className="hm-tax-mini__base"
                          style={{ flex: Math.max(1, leadVehicle.tax.basePrice) }}
                        />
                        <span
                          className="hm-tax-mini__otv"
                          style={{ flex: Math.max(0.2, leadVehicle.tax.otvAmount) }}
                        />
                        <span
                          className="hm-tax-mini__kdv"
                          style={{ flex: Math.max(0.2, leadVehicle.tax.kdvAmount) }}
                        />
                      </div>
                      <div className="hm-tax-mini__legend">
                        <span>
                          Matrah <b>{PRICE_FMT.format(leadVehicle.tax.basePrice)}</b>
                        </span>
                        <span>
                          ÖTV %{leadVehicle.tax.otvRatePct}{' '}
                          <b>{PRICE_FMT.format(leadVehicle.tax.otvAmount)}</b>
                        </span>
                        <span>
                          KDV %20 <b>{PRICE_FMT.format(leadVehicle.tax.kdvAmount)}</b>
                        </span>
                      </div>
                    </div>
                  </div>

                  {upcomingVehicles.length > 0 && (
                    <div className="hm-specimen__list">
                      {upcomingVehicles.map(({ item, idx }) => (
                        <button
                          key={item.id}
                          type="button"
                          className="hm-mini-row"
                          onClick={() => setActiveDealIdx(idx)}
                          aria-label={`${item.brandName} ${item.modelName} fırsatını vitrinde göster`}
                        >
                          <div className="hm-mini-row__left">
                            <BrandLogo name={item.brandName} slug={item.brandSlug} />
                            <div className="hm-mini-row__text">
                              <strong>
                                {item.brandName} {item.modelName}
                              </strong>
                              <span>{item.trimName}</span>
                            </div>
                          </div>
                          <div className="hm-mini-row__right">
                            <strong>{PRICE_FMT.format(item.effectivePrice)}</strong>
                            {item.savingsAmount > 0 ? (
                              <span className="hm-val-em">-%{item.discountPct.toFixed(1)}</span>
                            ) : (
                              <span>ÖTV %{item.tax.otvRatePct}</span>
                            )}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ── BAND 2: 42+ OFFICIAL OEM BRAND LOGOS ── */}
      <div className="hm-brand-band">
        <BrandLogoStrip brands={data.brands} />
      </div>

      {/* ── BAND 3: SPLIT STUDIO ROW A — UNIFIED CATALOG (TEXT LEFT ↔ LIVE PRICE MOVES RIGHT) ── */}
      <section className="hm-band" aria-label="Katalog ve canlı fiyat takibi">
        <div className="hm-wrap hm-split">
          <div className="hm-col hm-narrative">
            <h2 className="hm-h2">
              Bayi bayi dolaşmadan tüm resmi listeleri tek standartta görün.
            </h2>
            <p className="hm-p">
              Distribütör PDF’leri ve dağınık marka siteleri arasında kaybolmayın. Binek otomobil,
              hafif ticari ve 20 motosiklet markasının tüm donanım paketleri her gün resmi
              kaynaklardan taranır; liste fiyatı, nakit kampanya ve son değişim farkı yan yana
              sunulur.
            </p>

            <dl className="hm-facts">
              <div className="hm-facts__row">
                <dt>Otomobil &amp; Hafif Ticari</dt>
                <dd>
                  {data.counts.carBrands} marka · {data.counts.carModels} model
                </dd>
              </div>
              <div className="hm-facts__row">
                <dt>Motosiklet &amp; Scooter</dt>
                <dd>
                  {data.counts.motoBrands} marka · B / A1 / A2 / A sınıfları
                </dd>
              </div>
              <div className="hm-facts__row">
                <dt>En yüksek nakit kampanya</dt>
                <dd className="hm-val-em">
                  {data.counts.maxSavingsAmount > 0
                    ? PRICE_FMT.format(data.counts.maxSavingsAmount)
                    : 'Canlı takipte'}
                </dd>
              </div>
            </dl>

            <div className="hm-chips">
              <Link href="/markalar" className="hm-chip-link">
                <span>Otomobil Kataloğu</span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
              <Link href="/motosiklet" className="hm-chip-link">
                <span>Motosiklet Kataloğu</span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
              <Link href="/firsatlar" className="hm-chip-link">
                <span>Güncel Fırsatlar</span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="hm-col">
            <div className="hm-ledger-panel">
              <div className="hm-ledger-panel__head">
                <h3 className="hm-panel-title">Son Liste Hareketleri ve Kampanyalar</h3>
                <Link href="/fiyat-degisimleri" className="hm-text-link">
                  <span>Zaman tüneli</span>
                  <ArrowUpRight size={13} aria-hidden="true" />
                </Link>
              </div>

              <div className="hm-moves">
                {data.recentMoves.map((move) => {
                  const isDown = move.deltaAmount < 0;
                  return (
                    <Link key={move.id} href={move.href} className="hm-move">
                      <div className="hm-move__brand">
                        <BrandLogo name={move.brandName} slug={move.brandSlug} />
                        <div className="hm-move__info">
                          <strong>
                            {move.brandName} {move.modelName}
                          </strong>
                          <span>{move.trimName}</span>
                        </div>
                      </div>

                      <div className="hm-move__nums">
                        <span className={`hm-move__badge${isDown ? ' hm-move__badge--down' : ' hm-move__badge--up'}`}>
                          {isDown ? (
                            <TrendingDown size={12} aria-hidden="true" />
                          ) : (
                            <TrendingUp size={12} aria-hidden="true" />
                          )}
                          <span>
                            {move.kind === 'campaign'
                              ? 'Kampanya'
                              : isDown
                                ? 'İndirim'
                                : 'Zam'}{' '}
                            {isDown ? '' : '+'}
                            {move.deltaPct.toFixed(1)}%
                          </span>
                        </span>
                        <div className="hm-move__prices">
                          <span className="hm-strike">{PRICE_FMT.format(move.prevPrice)}</span>
                          <strong>{PRICE_FMT.format(move.currentPrice)}</strong>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── BAND 4: SPLIT STUDIO ROW B — DECISION TOOLS (LIVE PROOF LEFT ↔ NARRATIVE RIGHT) ── */}
      <section className="hm-band hm-band--alt" aria-label="Karar ve vergi araçları">
        <div className="hm-wrap hm-split hm-split--reverse">
          <div className="hm-col">
            <div className="hm-proof">
              <div className="hm-proof__bar">
                <div className="hm-seg" role="tablist" aria-label="Karar aracı önizlemeleri">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={toolTab === 'tax'}
                    className={`hm-seg__btn${toolTab === 'tax' ? ' hm-seg__btn--on' : ''}`}
                    onClick={() => setToolTab('tax')}
                  >
                    <span>2026 ÖTV &amp; Kredi</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={toolTab === 'compare'}
                    className={`hm-seg__btn${toolTab === 'compare' ? ' hm-seg__btn--on' : ''}`}
                    onClick={() => setToolTab('compare')}
                  >
                    <span>Karşılaştır</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={toolTab === 'fuel'}
                    className={`hm-seg__btn${toolTab === 'fuel' ? ' hm-seg__btn--on' : ''}`}
                    onClick={() => setToolTab('fuel')}
                  >
                    <span>Piyasa &amp; Yakıt</span>
                  </button>
                </div>
              </div>

              {toolTab === 'tax' && data.otvShowcase && (
                <div key="tax" className="hm-tool-pane">
                  <div className="hm-tool-pane__top">
                    <div className="hm-specimen__brand">
                      <BrandLogo
                        name={data.otvShowcase.brandName}
                        slug={data.otvShowcase.brandSlug}
                      />
                      <div>
                        <span className="hm-mono-muted">{data.otvShowcase.bracketLabel}</span>
                        <Link href={data.otvShowcase.href} className="hm-specimen__name">
                          {data.otvShowcase.brandName} {data.otvShowcase.modelName}
                        </Link>
                      </div>
                    </div>
                    <strong className="hm-price-md">
                      {PRICE_FMT.format(data.otvShowcase.effectivePrice)}
                    </strong>
                  </div>

                  <dl className="hm-tax-grid">
                    <div>
                      <dt>Vergisiz Matrah</dt>
                      <dd>{PRICE_FMT.format(data.otvShowcase.basePrice)}</dd>
                    </div>
                    <div>
                      <dt>ÖTV (%{data.otvShowcase.otvRatePct})</dt>
                      <dd>{PRICE_FMT.format(data.otvShowcase.otvAmount)}</dd>
                    </div>
                    <div>
                      <dt>KDV (%20)</dt>
                      <dd>{PRICE_FMT.format(data.otvShowcase.kdvAmount)}</dd>
                    </div>
                    <div>
                      <dt>BDDK Azami Vade</dt>
                      <dd>
                        {data.otvShowcase.bddkMaxMonths > 0
                          ? `${data.otvShowcase.bddkMaxMonths} ay`
                          : 'Kredi dışı'}
                      </dd>
                    </div>
                  </dl>

                  {data.otvShowcase.otvExemptEstimatedPrice && (
                    <div className="hm-otv-callout">
                      <ShieldCheck size={16} aria-hidden="true" />
                      <div>
                        <strong>
                          2026 ÖTV muafiyeti uygun ({data.otvShowcase.localFactoryLabel ?? 'Yerli üretim'})
                        </strong>
                        <span>
                          {PRICE_FMT.format(OTV_EXEMPT_CEILING_2026)} tavan altında · Tahmini ÖTV’siz
                          tutar: <b>{PRICE_FMT.format(data.otvShowcase.otvExemptEstimatedPrice)}</b>
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="hm-tool-pane__foot">
                    <Link href={data.otvShowcase.href} className="hm-text-link">
                      <span>Opsiyon ÖTV ve kredi simülatörünü aç</span>
                      <ArrowRight size={13} aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              )}

              {toolTab === 'compare' && (
                <div key="compare" className="hm-tool-pane">
                  <div className="hm-cmp-grid">
                    {data.comparePair.map((car) => (
                      <Link key={car.id} href={car.href} className="hm-cmp-col">
                        <div className="hm-cmp-col__head">
                          <BrandLogo name={car.brandName} slug={car.brandSlug} />
                          <div>
                            <span className="hm-mono-muted">{car.brandName}</span>
                            <strong>{car.modelName}</strong>
                          </div>
                        </div>
                        <div className="hm-cmp-col__rows">
                          <div>
                            <span>Fiyat</span>
                            <b>{PRICE_FMT.format(car.effectivePrice)}</b>
                          </div>
                          <div>
                            <span>Yakıt</span>
                            <b>{car.fuel ?? '—'}</b>
                          </div>
                          <div>
                            <span>Şanzıman</span>
                            <b>{car.gear ?? '—'}</b>
                          </div>
                          <div>
                            <span>ÖTV Dilimi</span>
                            <b>%{car.tax.otvRatePct}</b>
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>

                  <div className="hm-tool-pane__foot">
                    <Link href={compareHref} className="hm-text-link">
                      <GitCompareArrows size={14} aria-hidden="true" />
                      <span>Bu araçları 3’lü karşılaştırma ekranında aç</span>
                      <ArrowRight size={13} aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              )}

              {toolTab === 'fuel' && (
                <div key="fuel" className="hm-tool-pane">
                  <div className="hm-fuel-list">
                    {data.fuelStats.map((fs) => (
                      <Link key={fs.fuel} href={fs.cheapestHref} className="hm-fuel-row">
                        <div className="hm-fuel-row__head">
                          <strong>{fs.label}</strong>
                          <span>{fs.modelCount} model</span>
                        </div>
                        <div className="hm-fuel-row__nums">
                          <span>
                            Ort. <b>{PRICE_FMT.format(fs.avgPrice)}</b>
                          </span>
                          <span className="hm-val-em">
                            Başlangıç {PRICE_FMT.format(fs.minPrice)}
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                  <div className="hm-tool-pane__foot">
                    <Link href="/piyasa" className="hm-text-link">
                      <span>2026 Piyasa Endeksi ve 5 Yıllık Maliyet</span>
                      <ArrowRight size={13} aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="hm-col hm-narrative">
            <h2 className="hm-h2">
              Sadece etiket fiyatını değil, gerçek satın alma maliyetini görün.
            </h2>
            <p className="hm-p">
              Türkiye’de bir fabrika opsiyonu eklediğinizde araç üst ÖTV dilimine geçebilir; kredi
              vadesi ise BDDK kademelerine göre değişir. FiyatVer her paketin vergisiz matrahını,
              opsiyon etkisini, 5 yıllık yakıt/MTV/bakım giderini ve bütçenize uygun alternatifleri
              saniyeler içinde hesaplar.
            </p>

            <div className="hm-chips">
              <Link href="/arac-oner" className="hm-chip-link">
                <span>Araç Öneri Sihirbazı</span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
              <Link href="/karsilastir" className="hm-chip-link">
                <span>Yan Yana Karşılaştır</span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
              <Link href="/maliyet" className="hm-chip-link">
                <span>5 Yıllık Maliyet (TCO)</span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
              <Link href="/piyasa" className="hm-chip-link">
                <span>Piyasa Endeksi</span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── BAND 5: ÜCRETSİZ ÜYELİK AVANTAJLARI (SPLIT STUDIO + GUEST VS MEMBER LEDGER) ── */}
      <section id="uyelik" className="hm-band" aria-label="Üyelik avantajları">
        <div className="hm-wrap">
          <div className="hm-split">
            <div className="hm-col hm-narrative">
              <h2 className="hm-h2">
                {isAuthenticated
                  ? 'Üyeliğiniz aktif — zamları ve indirimleri hesabınızda takip edin.'
                  : 'Ücretsiz üye olun, zamları ve indirimleri sizin yerinize takip edelim.'}
              </h2>
              <p className="hm-p">
                {isAuthenticated
                  ? 'Tüm takip araçları hesabınızda açık. Beğendiğiniz otomobil ve motosikletleri bulut garajınıza kaydedebilir, hedef fiyat alarmlarınızı tek yerden yönetebilirsiniz.'
                  : 'FiyatVer’de abonelik ücreti veya kısıtlı plan yok. Ücretsiz hesap oluşturduğunuzda beğendiğiniz araçlar bulut garajınıza kaydedilir ve belirlediğiniz fiyata inen modeller için anlık alarm kurulur.'}
              </p>

              <ul className="hm-perks">
                <li>
                  <BellRing size={17} className="hm-perks__ico" aria-hidden="true" />
                  <div>
                    <strong>Hedef Fiyat ve İndirim Alarmları</strong>
                    <p>
                      İstediğiniz otomobil veya motosiklete hedef tutar ya da &ldquo;her düşüşte
                      bildir&rdquo; alarmı kurun; resmi liste düştüğünde anında haberdar olun.
                    </p>
                  </div>
                </li>
                <li>
                  <Cloud size={17} className="hm-perks__ico" aria-hidden="true" />
                  <div>
                    <strong>Bulut Garaj ve Otomatik Senkronizasyon</strong>
                    <p>
                      {isAuthenticated
                        ? 'Favori araçlarınız hesabınızda bulutta saklanır; telefon ve bilgisayardan her zaman aynı garajla devam edersiniz.'
                        : 'Üye olmadan eklediğiniz yerel favoriler giriş yaptığınız anda hesabınıza aktarılır; telefon ve bilgisayarda aynı listeden devam edersiniz.'}
                    </p>
                  </div>
                </li>
                <li>
                  <GitCompareArrows size={17} className="hm-perks__ico" aria-hidden="true" />
                  <div>
                    <strong>Garajdan Tek Tıkla Karşılaştırma ve Bildirim Merkezi</strong>
                    <p>
                      Takip ettiğiniz modelleri üst menüdeki zil simgesinden izleyin, seçtiklerinizi
                      doğrudan 3’lü karşılaştırma masasına gönderin.
                    </p>
                  </div>
                </li>
              </ul>

              <div className="hm-actions">
                {isAuthenticated ? (
                  <>
                    <Link href="/favorilerim" className="hm-btn hm-btn--solid">
                      <span>Garajım ve Alarmlarım</span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </Link>
                    <Link href="/profil" className="hm-btn hm-btn--outline">
                      <span>Profil Ayarları</span>
                    </Link>
                  </>
                ) : (
                  <>
                    <Link href="/register" className="hm-btn hm-btn--solid">
                      <span>Ücretsiz Kayıt Ol</span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </Link>
                    <Link href="/login" className="hm-btn hm-btn--outline">
                      <span>Giriş Yap</span>
                    </Link>
                  </>
                )}
              </div>
            </div>

            {/* Right Half: Live Interactive Price Alert Preview */}
            <div className="hm-col">
              <div className="hm-alert-demo">
                <div className="hm-alert-demo__head">
                  <div className="hm-alert-demo__title">
                    <BellRing size={16} aria-hidden="true" />
                    <span>Fiyat Alarmı Önizlemesi</span>
                  </div>
                  <span className="hm-alert-demo__tag">
                    {isAuthenticated ? 'Hesabınızda aktif' : 'Üyelere ücretsiz'}
                  </span>
                </div>

                {alertVehicle && (
                  <>
                    <div className="hm-alert-demo__car">
                      <BrandLogo name={alertVehicle.brandName} slug={alertVehicle.brandSlug} />
                      <div className="hm-alert-demo__car-info">
                        <strong>
                          {alertVehicle.brandName} {alertVehicle.modelName}
                        </strong>
                        <span>{alertVehicle.trimName}</span>
                      </div>
                      <div className="hm-alert-demo__now">
                        <small>Güncel liste</small>
                        <b>{PRICE_FMT.format(alertVehicle.effectivePrice)}</b>
                      </div>
                    </div>

                    <div className="hm-alert-demo__presets">
                      <span className="hm-alert-demo__lbl">Hedef eşik seçin</span>
                      <div className="hm-preset-row" role="group" aria-label="Örnek alarm eşiği">
                        {ALERT_PRESETS.map((p) => (
                          <button
                            key={p.key}
                            type="button"
                            className={`hm-preset${alertPreset === p.key ? ' hm-preset--on' : ''}`}
                            onClick={() => setAlertPreset(p.key)}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="hm-alert-demo__result">
                      <div>
                        <small>Alarm tetikleme koşulu</small>
                        <strong>
                          {activeAlertOption.pct === 0
                            ? 'Herhangi bir liste veya kampanya düşüşünde'
                            : `${PRICE_FMT.format(computedTargetPrice)} ve altına indiğinde`}
                        </strong>
                      </div>
                      {computedDropSavings > 0 && (
                        <span className="hm-pill-em">
                          -{PRICE_FMT.format(computedDropSavings)} tasarruf hedefi
                        </span>
                      )}
                    </div>

                    {/* Simulated Member Notification Entry (explicitly preview) */}
                    <div className="hm-notif-preview">
                      <div className="hm-notif-preview__dot" aria-hidden="true" />
                      <div className="hm-notif-preview__body">
                        <div className="hm-notif-preview__top">
                          <strong>Bildirim Merkezi · Örnek uyarı</strong>
                          <span>Anlık</span>
                        </div>
                        <p>
                          {alertVehicle.brandName} {alertVehicle.modelName}{' '}
                          {activeAlertOption.pct === 0
                            ? 'yeni resmi kampanya ile fiyat düşürdü.'
                            : `${PRICE_FMT.format(computedTargetPrice)} hedefinize ulaştı.`}
                        </p>
                      </div>
                    </div>

                    <Link
                      href={isAuthenticated ? alertVehicle.href : '/register'}
                      className="hm-btn hm-btn--solid hm-btn--full"
                    >
                      <span>
                        {isAuthenticated
                          ? `${alertVehicle.modelName} İçin Gerçek Alarm Kur`
                          : 'Bu Alarmı Kurmak İçin Ücretsiz Üye Ol'}
                      </span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* 5B: Misafir vs Ücretsiz Üye Architectural Comparison Ledger (guests only) */}
          {!isAuthenticated && (
            <div className="hm-compare-box">
              <div className="hm-compare-box__head">
                <h3 className="hm-h3">Misafir Ziyaretçi vs Ücretsiz Üye</h3>
                <span className="hm-compare-box__price">0 ₺ · Süresiz Ücretsiz</span>
              </div>

              <div className="hm-table-scroll">
                <table className="hm-table">
                  <thead>
                    <tr>
                      <th scope="col">Platform Özelliği</th>
                      <th scope="col">Misafir</th>
                      <th scope="col" className="hm-table__member-col">
                        Ücretsiz Üye
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {MEMBERSHIP_ROWS.map((row) => (
                      <tr key={row.feature}>
                        <td>{row.feature}</td>
                        <td>
                          {row.guest === true ? (
                            <span className="hm-cell-ok" aria-label="Dahil">
                              <Check size={15} aria-hidden="true" />
                            </span>
                          ) : row.guest === false ? (
                            <span className="hm-cell-no" aria-label="Yok">
                              <Minus size={15} aria-hidden="true" />
                            </span>
                          ) : (
                            <span className="hm-cell-muted">{row.guest}</span>
                          )}
                        </td>
                        <td className="hm-table__member-col">
                          {row.member === true ? (
                            <span className="hm-cell-ok" aria-label="Dahil">
                              <Check size={15} aria-hidden="true" />
                            </span>
                          ) : (
                            <span className="hm-cell-strong">
                              <Check size={14} aria-hidden="true" />
                              <span>{row.member}</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ── BAND 6: ANCHORED EDITORIAL CLOSE ── */}
      <section className="hm-close" aria-label={isAuthenticated ? 'Garaj ve takip kısayolu' : 'Hesap oluşturma çağrısı'}>
        <div className="hm-wrap">
          <div className="hm-close__box">
            <div className="hm-close__copy">
              <h2 className="hm-h2">
                {isAuthenticated
                  ? 'Garajınız ve fiyat alarmlarınız hazır.'
                  : 'Bir sonraki aracınızı zamdan önce yakalayın.'}
              </h2>
              <p className="hm-p">
                {isAuthenticated
                  ? 'Kaydettiğiniz araçların güncel liste fiyatlarını inceleyin, hedef alarmlarınızı yönetin veya seçtiğiniz modelleri yan yana karşılaştırın.'
                  : 'Ücretsiz hesabınızı saniyeler içinde açın; favori garajınız, cihazlar arası senkronizasyon ve hedef fiyat alarmlarınız anında devreye girsin.'}
              </p>
            </div>
            <div className="hm-close__act">
              {isAuthenticated ? (
                <>
                  <Link href="/favorilerim" className="hm-btn hm-btn--solid">
                    <span>Garajıma Git</span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </Link>
                  <Link href="/profil" className="hm-close__sublink">
                    Profil ve alarmlarımı yönet
                  </Link>
                </>
              ) : (
                <>
                  <Link href="/register" className="hm-btn hm-btn--solid">
                    <span>Ücretsiz Hesap Oluştur</span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </Link>
                  <Link href="/login" className="hm-close__sublink">
                    Zaten üye misiniz? Giriş yapın
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      <style jsx global>{`
        /* ── Locked Homepage Tokens (Dark Obsidian Default / Porcelain Light) ── */
        .hm-studio {
          --hm-ground: var(--bg-main);
          --hm-panel: var(--bg-card);
          --hm-panel-soft: #111113;
          --hm-panel-band: rgba(255, 255, 255, 0.018);
          --hm-rule: rgba(255, 255, 255, 0.08);
          --hm-rule-strong: rgba(255, 255, 255, 0.16);
          --hm-ink: var(--fg-primary);
          --hm-ink-2: var(--fg-secondary);
          --hm-ink-3: #8c8c8c;
          --hm-em: var(--accent-success);
          --hm-em-soft: var(--accent-success-soft);
          --hm-danger: var(--accent-danger);
          --hm-danger-soft: var(--accent-danger-soft);
          --hm-amber: var(--accent-amber);
          --hm-info: var(--accent-info);
          --hm-stage: radial-gradient(ellipse 72% 58% at 50% 66%, rgba(255, 255, 255, 0.06), transparent 72%);
          color: var(--hm-ink);
          font-variant-numeric: tabular-nums;
          overflow-x: clip;
        }

        [data-theme='light'] .hm-studio {
          --hm-panel: #ffffff;
          --hm-panel-soft: #f8f7f4;
          --hm-panel-band: #eae8e1;
          --hm-rule: rgba(24, 24, 21, 0.1);
          --hm-rule-strong: rgba(24, 24, 21, 0.2);
          --hm-ink: #141412;
          --hm-ink-2: #474641;
          --hm-ink-3: #6b6962;
          --hm-em: #047857;
          --hm-em-soft: #e6f4ee;
          --hm-danger: #b91c1c;
          --hm-danger-soft: #fdecec;
          --hm-amber: #b45309;
          --hm-info: #1d4ed8;
          --hm-stage: radial-gradient(ellipse 74% 58% at 50% 66%, #f1efe9 0%, transparent 74%);
        }

        .hm-wrap {
          max-width: 1200px;
          margin: 0 auto;
          padding: 0 1.5rem;
        }

        /* ── Split Studio Grid ── */
        .hm-split {
          display: grid;
          grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
          gap: 2.5rem 3.5rem;
          align-items: center;
        }

        .hm-split--hero {
          grid-template-columns: minmax(0, 1.04fr) minmax(0, 0.96fr);
          align-items: start;
        }

        .hm-col {
          min-width: 0;
        }

        /* ── Typography (Roman Display, Zero Italic Headers) ── */
        .hm-h1 {
          font-family: var(--font-display);
          font-size: clamp(2.2rem, 4.1vw, 3.45rem);
          font-weight: 800;
          font-style: normal;
          letter-spacing: -0.032em;
          line-height: 1.06;
          color: var(--hm-ink);
          text-wrap: balance;
          overflow-wrap: anywhere;
          margin: 0;
        }

        .hm-h2 {
          font-family: var(--font-display);
          font-size: clamp(1.6rem, 2.7vw, 2.25rem);
          font-weight: 800;
          font-style: normal;
          letter-spacing: -0.028em;
          line-height: 1.14;
          color: var(--hm-ink);
          text-wrap: balance;
          overflow-wrap: anywhere;
          margin: 0;
        }

        .hm-h3 {
          font-family: var(--font-display);
          font-size: 1.15rem;
          font-weight: 800;
          font-style: normal;
          letter-spacing: -0.02em;
          color: var(--hm-ink);
          margin: 0;
        }

        .hm-lead {
          margin: 1.15rem 0 0;
          max-width: 54ch;
          font-size: 1.02rem;
          line-height: 1.65;
          color: var(--hm-ink-2);
        }

        .hm-p {
          margin: 0.95rem 0 0;
          max-width: 56ch;
          font-size: 0.95rem;
          line-height: 1.68;
          color: var(--hm-ink-2);
        }

        /* ── Band 1: Hero ── */
        .hm-hero {
          padding: 7.75rem 0 4.25rem;
        }

        .hm-hero__copy {
          padding-top: 0.65rem;
        }

        .hm-actions {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 0.7rem;
          margin-top: 1.85rem;
        }

        .hm-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 0.5rem;
          height: 44px;
          padding: 0 1.25rem;
          border-radius: 10px;
          font-family: var(--font-body);
          font-size: 0.87rem;
          font-weight: 700;
          white-space: nowrap;
          text-decoration: none;
          cursor: pointer;
          transition: opacity 0.16s ease, background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease;
        }

        .hm-btn--solid {
          background: var(--hm-ink);
          color: var(--hm-ground);
          border: 1px solid var(--hm-ink);
        }

        .hm-btn--solid:hover {
          opacity: 0.88;
        }

        .hm-btn--outline {
          background: transparent;
          color: var(--hm-ink);
          border: 1px solid var(--hm-rule-strong);
        }

        .hm-btn--outline:hover {
          background: var(--hm-panel-soft);
          border-color: var(--hm-ink);
        }

        .hm-btn--full {
          width: 100%;
        }

        .hm-truth {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          margin: 2.5rem 0 0;
          border-top: 1px solid var(--hm-rule);
          border-bottom: 1px solid var(--hm-rule);
        }

        .hm-truth__cell {
          padding: 1rem 0.85rem;
          display: flex;
          flex-direction: column;
          gap: 0.22rem;
          min-width: 0;
        }

        .hm-truth__cell:first-child {
          padding-left: 0;
        }

        .hm-truth__cell:last-child {
          padding-right: 0;
        }

        .hm-truth__cell + .hm-truth__cell {
          border-left: 1px solid var(--hm-rule);
        }

        .hm-truth__cell dt {
          font-size: 0.72rem;
          font-weight: 500;
          color: var(--hm-ink-3);
          white-space: nowrap;
        }

        .hm-truth__cell dd {
          margin: 0;
          font-family: var(--font-mono);
          font-size: 1.32rem;
          font-weight: 800;
          letter-spacing: -0.025em;
          color: var(--hm-ink);
          line-height: 1.15;
        }

        .hm-truth__cell span {
          font-size: 0.72rem;
          color: var(--hm-ink-3);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .hm-val-em {
          color: var(--hm-em) !important;
        }

        /* ── Proof Containers (Zero Fake Chrome) ── */
        .hm-proof,
        .hm-ledger-panel,
        .hm-alert-demo {
          border-radius: 16px;
          border: 1px solid var(--hm-rule-strong);
          background: var(--hm-panel);
          padding: 1.25rem 1.35rem;
        }

        .hm-proof__bar,
        .hm-ledger-panel__head,
        .hm-alert-demo__head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 0.75rem;
          flex-wrap: wrap;
          padding-bottom: 0.95rem;
          border-bottom: 1px solid var(--hm-rule);
        }

        .hm-seg {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          padding: 3px;
          border-radius: 10px;
          border: 1px solid var(--hm-rule);
          background: var(--hm-panel-soft);
        }

        .hm-seg__btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          height: 32px;
          padding: 0 0.8rem;
          border-radius: 7px;
          border: none;
          background: transparent;
          color: var(--hm-ink-2);
          font-family: var(--font-body);
          font-size: 0.79rem;
          font-weight: 600;
          white-space: nowrap;
          cursor: pointer;
          transition: background-color 0.14s ease, color 0.14s ease;
        }

        .hm-seg__btn:not(.hm-seg__btn--on):hover {
          color: var(--hm-ink);
        }

        .hm-seg__btn.hm-seg__btn--on,
        .hm-seg__btn.hm-seg__btn--on:hover {
          background: var(--hm-ink);
          color: var(--hm-ground);
          font-weight: 700;
        }

        .hm-proof__right {
          display: inline-flex;
          align-items: center;
          gap: 0.65rem;
          flex-wrap: wrap;
        }

        .hm-stepper {
          display: inline-flex;
          align-items: center;
          gap: 2px;
          padding: 2px;
          border-radius: 8px;
          border: 1px solid var(--hm-rule);
          background: var(--hm-panel-soft);
        }

        .hm-stepper__btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 24px;
          height: 24px;
          border-radius: 6px;
          border: none;
          background: transparent;
          color: var(--hm-ink-2);
          cursor: pointer;
          transition: background-color 0.14s ease, color 0.14s ease;
        }

        .hm-stepper__btn:hover {
          background: var(--hm-panel);
          color: var(--hm-ink);
        }

        .hm-stepper__btn:focus-visible {
          outline: 2px solid var(--hm-em);
          outline-offset: 1px;
        }

        .hm-stepper__count {
          padding: 0 5px;
          font-family: var(--font-mono);
          font-size: 0.7rem;
          font-weight: 700;
          color: var(--hm-ink-3);
          font-variant-numeric: tabular-nums;
          white-space: nowrap;
        }

        .hm-text-link {
          display: inline-flex;
          align-items: center;
          gap: 0.3rem;
          font-size: 0.79rem;
          font-weight: 650;
          color: var(--hm-em);
          text-decoration: none;
          white-space: nowrap;
        }

        .hm-text-link:hover {
          text-decoration: underline;
          text-underline-offset: 3px;
        }

        /* ── Live Vehicle Specimen ── */
        .hm-specimen {
          padding-top: 1.05rem;
          display: flex;
          flex-direction: column;
          gap: 0.9rem;
        }

        .hm-specimen__focus {
          display: flex;
          flex-direction: column;
          gap: 0.9rem;
          animation: hmFocusSwap 320ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }

        .hm-specimen__head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 0.75rem;
        }

        .hm-specimen__brand {
          display: flex;
          align-items: center;
          gap: 0.7rem;
          min-width: 0;
        }

        .hm-specimen__brand .card-icon {
          width: 34px;
          height: 34px;
          min-width: 34px;
          margin: 0;
        }

        .hm-specimen__brand .brand-logo-box--wide {
          width: 48px;
          height: 26px;
          min-width: 48px;
        }

        .hm-mono-muted {
          display: block;
          font-family: var(--font-mono);
          font-size: 0.69rem;
          font-weight: 600;
          color: var(--hm-ink-3);
          letter-spacing: 0.03em;
        }

        .hm-specimen__name {
          display: block;
          font-family: var(--font-display);
          font-size: 1.15rem;
          font-weight: 800;
          letter-spacing: -0.02em;
          color: var(--hm-ink);
          text-decoration: none;
          line-height: 1.2;
        }

        .hm-specimen__name:hover {
          text-decoration: underline;
          text-underline-offset: 3px;
        }

        .hm-pill-em {
          display: inline-flex;
          align-items: center;
          padding: 4px 9px;
          border-radius: 99px;
          background: var(--hm-em-soft);
          color: var(--hm-em);
          font-family: var(--font-mono);
          font-size: 0.72rem;
          font-weight: 700;
          white-space: nowrap;
          flex-shrink: 0;
        }

        .hm-specimen__stage {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
          height: 185px;
          border-radius: 12px;
          background: var(--hm-stage);
          overflow: hidden;
          text-decoration: none;
        }

        .hm-specimen__stage img {
          transition: transform 0.28s cubic-bezier(0.16, 1, 0.3, 1);
        }

        .hm-specimen__stage:hover img {
          transform: scale(1.03);
        }

        .hm-specimen__price-row {
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 1rem;
        }

        .hm-specimen__trim {
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .hm-specimen__trim strong {
          font-size: 0.84rem;
          font-weight: 700;
          color: var(--hm-ink);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .hm-specimen__trim span {
          font-size: 0.75rem;
          color: var(--hm-ink-3);
        }

        .hm-specimen__prices {
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          flex-shrink: 0;
        }

        .hm-strike {
          font-family: var(--font-mono);
          font-size: 0.74rem;
          color: var(--hm-ink-3);
          text-decoration: line-through;
        }

        .hm-price-lg {
          font-family: var(--font-display);
          font-size: 1.38rem;
          font-weight: 800;
          letter-spacing: -0.025em;
          color: var(--hm-ink);
          line-height: 1.12;
        }

        .hm-price-md {
          font-family: var(--font-display);
          font-size: 1.15rem;
          font-weight: 800;
          letter-spacing: -0.02em;
          color: var(--hm-ink);
          white-space: nowrap;
        }

        .hm-tax-mini {
          display: flex;
          flex-direction: column;
          gap: 0.45rem;
          padding: 0.75rem 0.85rem;
          border-radius: 10px;
          background: var(--hm-panel-soft);
          border: 1px solid var(--hm-rule);
        }

        .hm-tax-mini__bar {
          display: flex;
          height: 6px;
          border-radius: 99px;
          overflow: hidden;
          gap: 2px;
        }

        .hm-tax-mini__base {
          background: var(--hm-em);
        }

        .hm-tax-mini__otv {
          background: var(--hm-amber);
        }

        .hm-tax-mini__kdv {
          background: var(--hm-info);
        }

        .hm-tax-mini__legend {
          display: flex;
          flex-wrap: wrap;
          justify-content: space-between;
          gap: 0.35rem 0.75rem;
          font-size: 0.71rem;
          color: var(--hm-ink-3);
        }

        .hm-tax-mini__legend b {
          font-family: var(--font-mono);
          font-weight: 700;
          color: var(--hm-ink);
        }

        .hm-specimen__list {
          display: flex;
          flex-direction: column;
          border-top: 1px solid var(--hm-rule);
          margin-top: 0.1rem;
        }

        .hm-mini-row {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 0.75rem;
          padding: 0.7rem 0.4rem;
          border: 0;
          border-bottom: 1px solid var(--hm-rule);
          background: transparent;
          text-align: left;
          font: inherit;
          color: inherit;
          cursor: pointer;
          text-decoration: none;
          transition: background-color 0.14s ease;
        }

        .hm-mini-row:focus-visible {
          outline: 2px solid var(--hm-em);
          outline-offset: -2px;
          border-radius: 8px;
        }

        .hm-mini-row:last-child {
          border-bottom: none;
          padding-bottom: 0.15rem;
        }

        .hm-mini-row:hover {
          background: var(--hm-panel-soft);
          border-radius: 8px;
        }

        .hm-mini-row__left {
          display: flex;
          align-items: center;
          gap: 0.65rem;
          min-width: 0;
        }

        .hm-mini-row__left .card-icon {
          width: 24px;
          height: 24px;
          min-width: 24px;
          margin: 0;
        }

        .hm-mini-row__left .brand-logo-box--wide {
          width: 36px;
          height: 20px;
          min-width: 36px;
        }

        .hm-mini-row__text {
          min-width: 0;
          display: flex;
          flex-direction: column;
        }

        .hm-mini-row__text strong {
          font-size: 0.83rem;
          font-weight: 700;
          color: var(--hm-ink);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .hm-mini-row__text span {
          font-size: 0.72rem;
          color: var(--hm-ink-3);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .hm-mini-row__right {
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          flex-shrink: 0;
        }

        .hm-mini-row__right strong {
          font-family: var(--font-mono);
          font-size: 0.84rem;
          font-weight: 700;
          color: var(--hm-ink);
        }

        .hm-mini-row__right span {
          font-family: var(--font-mono);
          font-size: 0.7rem;
          color: var(--hm-ink-3);
        }

        /* ── Band 2: OEM Logo Strip ── */
        .hm-brand-band {
          border-top: 1px solid var(--hm-rule);
          border-bottom: 1px solid var(--hm-rule);
          padding: 0.35rem 0;
        }

        .hm-brand-band .lp-brand-strip {
          max-width: 1200px;
          margin: 0 auto;
          padding: 1.1rem 1.5rem;
        }

        .hm-brand-band .lp-brand-strip__label {
          display: none;
        }

        .hm-brand-band .logoloop--fade::before,
        .hm-brand-band .logoloop--fade::after {
          display: none;
        }

        .hm-brand-band .logoloop {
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

        /* ── Band 3 & 4: Alternating Split Studio Sections ── */
        .hm-band {
          padding: 5.5rem 0;
        }

        .hm-band--alt {
          background: var(--hm-panel-band);
          border-top: 1px solid var(--hm-rule);
          border-bottom: 1px solid var(--hm-rule);
        }

        .hm-facts {
          margin: 1.6rem 0 0;
          border-top: 1px solid var(--hm-rule);
        }

        .hm-facts__row {
          display: flex;
          align-items: baseline;
          justify-content: space-between;
          gap: 1rem;
          padding: 0.78rem 0;
          border-bottom: 1px solid var(--hm-rule);
        }

        .hm-facts__row dt {
          font-size: 0.84rem;
          color: var(--hm-ink-2);
        }

        .hm-facts__row dd {
          margin: 0;
          font-family: var(--font-mono);
          font-size: 0.86rem;
          font-weight: 700;
          color: var(--hm-ink);
          text-align: right;
        }

        .hm-chips {
          display: flex;
          flex-wrap: wrap;
          gap: 0.55rem;
          margin-top: 1.6rem;
        }

        .hm-chip-link {
          display: inline-flex;
          align-items: center;
          gap: 0.4rem;
          height: 36px;
          padding: 0 0.95rem;
          border-radius: 99px;
          border: 1px solid var(--hm-rule-strong);
          background: transparent;
          color: var(--hm-ink);
          font-size: 0.8rem;
          font-weight: 650;
          white-space: nowrap;
          text-decoration: none;
          transition: background-color 0.15s ease, border-color 0.15s ease;
        }

        .hm-chip-link:hover {
          background: var(--hm-panel-soft);
          border-color: var(--hm-ink);
        }

        /* ── Live Price Moves Ledger ── */
        .hm-panel-title {
          font-family: var(--font-display);
          font-size: 0.96rem;
          font-weight: 750;
          color: var(--hm-ink);
          margin: 0;
        }

        .hm-moves {
          display: flex;
          flex-direction: column;
        }

        .hm-move {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 1rem;
          padding: 0.95rem 0.45rem;
          border-bottom: 1px solid var(--hm-rule);
          text-decoration: none;
          transition: background-color 0.14s ease;
        }

        .hm-move:last-child {
          border-bottom: none;
          padding-bottom: 0.2rem;
        }

        .hm-move:hover {
          background: var(--hm-panel-soft);
          border-radius: 10px;
        }

        .hm-move__brand {
          display: flex;
          align-items: center;
          gap: 0.7rem;
          min-width: 0;
        }

        .hm-move__brand .card-icon {
          width: 28px;
          height: 28px;
          min-width: 28px;
          margin: 0;
        }

        .hm-move__brand .brand-logo-box--wide {
          width: 40px;
          height: 22px;
          min-width: 40px;
        }

        .hm-move__info {
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .hm-move__info strong {
          font-size: 0.88rem;
          font-weight: 750;
          color: var(--hm-ink);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .hm-move__info span {
          font-size: 0.74rem;
          color: var(--hm-ink-3);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .hm-move__nums {
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          gap: 0.25rem;
          flex-shrink: 0;
        }

        .hm-move__badge {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 2px 7px;
          border-radius: 6px;
          font-family: var(--font-mono);
          font-size: 0.7rem;
          font-weight: 700;
          white-space: nowrap;
        }

        .hm-move__badge--down {
          background: var(--hm-em-soft);
          color: var(--hm-em);
        }

        .hm-move__badge--up {
          background: var(--hm-danger-soft);
          color: var(--hm-danger);
        }

        .hm-move__prices {
          display: flex;
          align-items: baseline;
          gap: 0.45rem;
        }

        .hm-move__prices strong {
          font-family: var(--font-mono);
          font-size: 0.9rem;
          font-weight: 800;
          color: var(--hm-ink);
        }

        /* ── Band 4: Interactive Decision Proof ── */
        .hm-tool-pane {
          padding-top: 1.1rem;
          display: flex;
          flex-direction: column;
          gap: 1rem;
        }

        .hm-tool-pane__top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 0.75rem;
        }

        .hm-tax-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 0.65rem;
          margin: 0;
        }

        .hm-tax-grid > div {
          padding: 0.78rem 0.9rem;
          border-radius: 10px;
          background: var(--hm-panel-soft);
          border: 1px solid var(--hm-rule);
        }

        .hm-tax-grid dt {
          font-size: 0.72rem;
          color: var(--hm-ink-3);
        }

        .hm-tax-grid dd {
          margin: 0.25rem 0 0;
          font-family: var(--font-mono);
          font-size: 0.96rem;
          font-weight: 800;
          color: var(--hm-ink);
        }

        .hm-otv-callout {
          display: flex;
          align-items: flex-start;
          gap: 0.65rem;
          padding: 0.8rem 0.95rem;
          border-radius: 10px;
          background: var(--hm-em-soft);
          color: var(--hm-em);
          font-size: 0.79rem;
          line-height: 1.45;
        }

        .hm-otv-callout svg {
          flex-shrink: 0;
          margin-top: 2px;
        }

        .hm-otv-callout strong {
          display: block;
          font-weight: 750;
        }

        .hm-otv-callout span {
          color: var(--hm-ink-2);
        }

        .hm-otv-callout b {
          font-family: var(--font-mono);
          color: var(--hm-em);
        }

        .hm-tool-pane__foot {
          padding-top: 0.65rem;
          border-top: 1px solid var(--hm-rule);
        }

        .hm-cmp-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 0.75rem;
        }

        .hm-cmp-col {
          padding: 0.9rem;
          border-radius: 12px;
          background: var(--hm-panel-soft);
          border: 1px solid var(--hm-rule);
          text-decoration: none;
          display: flex;
          flex-direction: column;
          gap: 0.75rem;
          transition: border-color 0.15s ease;
        }

        .hm-cmp-col:hover {
          border-color: var(--hm-rule-strong);
        }

        .hm-cmp-col__head {
          display: flex;
          align-items: center;
          gap: 0.6rem;
          min-width: 0;
        }

        .hm-cmp-col__head .card-icon {
          width: 26px;
          height: 26px;
          min-width: 26px;
          margin: 0;
        }

        .hm-cmp-col__head .brand-logo-box--wide {
          width: 38px;
          height: 20px;
          min-width: 38px;
        }

        .hm-cmp-col__head strong {
          display: block;
          font-size: 0.92rem;
          font-weight: 800;
          color: var(--hm-ink);
        }

        .hm-cmp-col__rows {
          display: flex;
          flex-direction: column;
          gap: 0.45rem;
          border-top: 1px solid var(--hm-rule);
          padding-top: 0.65rem;
        }

        .hm-cmp-col__rows > div {
          display: flex;
          justify-content: space-between;
          gap: 0.5rem;
          font-size: 0.78rem;
        }

        .hm-cmp-col__rows span {
          color: var(--hm-ink-3);
        }

        .hm-cmp-col__rows b {
          font-family: var(--font-mono);
          font-weight: 700;
          color: var(--hm-ink);
        }

        .hm-fuel-list {
          display: flex;
          flex-direction: column;
        }

        .hm-fuel-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 1rem;
          padding: 0.8rem 0.4rem;
          border-bottom: 1px solid var(--hm-rule);
          text-decoration: none;
        }

        .hm-fuel-row:last-child {
          border-bottom: none;
        }

        .hm-fuel-row:hover {
          background: var(--hm-panel-soft);
          border-radius: 8px;
        }

        .hm-fuel-row__head {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .hm-fuel-row__head strong {
          font-size: 0.88rem;
          font-weight: 750;
          color: var(--hm-ink);
        }

        .hm-fuel-row__head span {
          font-size: 0.73rem;
          color: var(--hm-ink-3);
        }

        .hm-fuel-row__nums {
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          gap: 2px;
          font-size: 0.75rem;
          color: var(--hm-ink-3);
        }

        .hm-fuel-row__nums b {
          font-family: var(--font-mono);
          font-size: 0.86rem;
          color: var(--hm-ink);
        }

        /* ── Band 5: Membership Perks & Live Alert Preview ── */
        .hm-perks {
          list-style: none;
          margin: 1.7rem 0 0;
          padding: 0;
          border-top: 1px solid var(--hm-rule);
        }

        .hm-perks li {
          display: flex;
          align-items: flex-start;
          gap: 0.85rem;
          padding: 1rem 0;
          border-bottom: 1px solid var(--hm-rule);
        }

        .hm-perks__ico {
          color: var(--hm-em);
          flex-shrink: 0;
          margin-top: 2px;
        }

        .hm-perks strong {
          display: block;
          font-size: 0.92rem;
          font-weight: 750;
          color: var(--hm-ink);
        }

        .hm-perks p {
          margin: 0.25rem 0 0;
          font-size: 0.84rem;
          line-height: 1.55;
          color: var(--hm-ink-2);
        }

        .hm-alert-demo {
          display: flex;
          flex-direction: column;
          gap: 1.05rem;
        }

        .hm-alert-demo__title {
          display: inline-flex;
          align-items: center;
          gap: 0.5rem;
          font-size: 0.9rem;
          font-weight: 750;
          color: var(--hm-ink);
        }

        .hm-alert-demo__title svg {
          color: var(--hm-em);
        }

        .hm-alert-demo__tag {
          padding: 3px 9px;
          border-radius: 99px;
          background: var(--hm-em-soft);
          color: var(--hm-em);
          font-size: 0.72rem;
          font-weight: 700;
          white-space: nowrap;
        }

        .hm-alert-demo__car {
          display: flex;
          align-items: center;
          gap: 0.75rem;
          padding: 0.85rem 0.95rem;
          border-radius: 12px;
          background: var(--hm-panel-soft);
          border: 1px solid var(--hm-rule);
        }

        .hm-alert-demo__car .card-icon {
          width: 30px;
          height: 30px;
          min-width: 30px;
          margin: 0;
        }

        .hm-alert-demo__car .brand-logo-box--wide {
          width: 42px;
          height: 22px;
          min-width: 42px;
        }

        .hm-alert-demo__car-info {
          min-width: 0;
          flex: 1;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .hm-alert-demo__car-info strong {
          font-size: 0.9rem;
          font-weight: 750;
          color: var(--hm-ink);
        }

        .hm-alert-demo__car-info span {
          font-size: 0.74rem;
          color: var(--hm-ink-3);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .hm-alert-demo__now {
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          flex-shrink: 0;
        }

        .hm-alert-demo__now small {
          font-size: 0.69rem;
          color: var(--hm-ink-3);
        }

        .hm-alert-demo__now b {
          font-family: var(--font-mono);
          font-size: 0.92rem;
          font-weight: 800;
          color: var(--hm-ink);
        }

        .hm-alert-demo__presets {
          display: flex;
          flex-direction: column;
          gap: 0.5rem;
        }

        .hm-alert-demo__lbl {
          font-size: 0.76rem;
          font-weight: 600;
          color: var(--hm-ink-2);
        }

        .hm-preset-row {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 0.45rem;
        }

        .hm-preset {
          height: 36px;
          border-radius: 9px;
          border: 1px solid var(--hm-rule-strong);
          background: transparent;
          color: var(--hm-ink-2);
          font-family: var(--font-mono);
          font-size: 0.78rem;
          font-weight: 700;
          cursor: pointer;
          white-space: nowrap;
          transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
        }

        .hm-preset:not(.hm-preset--on):hover {
          border-color: var(--hm-ink);
          color: var(--hm-ink);
        }

        .hm-preset.hm-preset--on,
        .hm-preset.hm-preset--on:hover {
          background: var(--hm-ink);
          border-color: var(--hm-ink);
          color: var(--hm-ground);
        }

        .hm-alert-demo__result {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 0.75rem;
          flex-wrap: wrap;
          padding: 0.8rem 0.95rem;
          border-radius: 10px;
          border: 1px solid var(--hm-rule);
          background: var(--hm-panel-soft);
        }

        .hm-alert-demo__result small {
          display: block;
          font-size: 0.71rem;
          color: var(--hm-ink-3);
        }

        .hm-alert-demo__result strong {
          display: block;
          margin-top: 2px;
          font-size: 0.85rem;
          font-weight: 750;
          color: var(--hm-ink);
        }

        .hm-notif-preview {
          display: flex;
          align-items: flex-start;
          gap: 0.7rem;
          padding: 0.8rem 0.95rem;
          border-radius: 10px;
          border: 1px solid rgba(16, 185, 129, 0.28);
          background: var(--hm-em-soft);
        }

        .hm-notif-preview__dot {
          width: 8px;
          height: 8px;
          border-radius: 99px;
          background: var(--hm-em);
          flex-shrink: 0;
          margin-top: 5px;
        }

        .hm-notif-preview__body {
          min-width: 0;
          flex: 1;
        }

        .hm-notif-preview__top {
          display: flex;
          align-items: baseline;
          justify-content: space-between;
          gap: 0.5rem;
        }

        .hm-notif-preview__top strong {
          font-size: 0.78rem;
          font-weight: 750;
          color: var(--hm-em);
        }

        .hm-notif-preview__top span {
          font-family: var(--font-mono);
          font-size: 0.68rem;
          color: var(--hm-ink-3);
        }

        .hm-notif-preview__body p {
          margin: 0.25rem 0 0;
          font-size: 0.79rem;
          line-height: 1.45;
          color: var(--hm-ink);
        }

        /* ── Band 5B: Misafir vs Ücretsiz Üye Ledger ── */
        .hm-compare-box {
          margin-top: 4rem;
          border-radius: 16px;
          border: 1px solid var(--hm-rule-strong);
          background: var(--hm-panel);
          overflow: hidden;
        }

        .hm-compare-box__head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 1rem;
          flex-wrap: wrap;
          padding: 1.25rem 1.5rem;
          border-bottom: 1px solid var(--hm-rule);
        }

        .hm-compare-box__price {
          font-family: var(--font-mono);
          font-size: 0.78rem;
          font-weight: 700;
          color: var(--hm-em);
          padding: 4px 10px;
          border-radius: 99px;
          background: var(--hm-em-soft);
        }

        .hm-table-scroll {
          width: 100%;
          overflow-x: auto;
        }

        .hm-table {
          width: 100%;
          border-collapse: collapse;
          text-align: left;
          min-width: 600px;
        }

        .hm-table th {
          padding: 0.85rem 1.5rem;
          font-size: 0.74rem;
          font-weight: 700;
          color: var(--hm-ink-3);
          border-bottom: 1px solid var(--hm-rule);
          background: var(--hm-panel-soft);
        }

        .hm-table td {
          padding: 0.9rem 1.5rem;
          font-size: 0.85rem;
          color: var(--hm-ink);
          border-bottom: 1px solid var(--hm-rule);
          vertical-align: middle;
        }

        .hm-table tbody tr:last-child td {
          border-bottom: none;
        }

        .hm-table__member-col {
          background: var(--hm-em-soft);
        }

        .hm-table thead .hm-table__member-col {
          color: var(--hm-em);
        }

        .hm-cell-ok {
          display: inline-flex;
          align-items: center;
          color: var(--hm-em);
        }

        .hm-cell-no {
          display: inline-flex;
          align-items: center;
          color: var(--hm-ink-3);
          opacity: 0.55;
        }

        .hm-cell-muted {
          font-size: 0.8rem;
          color: var(--hm-ink-3);
        }

        .hm-cell-strong {
          display: inline-flex;
          align-items: center;
          gap: 0.4rem;
          font-size: 0.82rem;
          font-weight: 700;
          color: var(--hm-ink);
        }

        .hm-cell-strong svg {
          color: var(--hm-em);
          flex-shrink: 0;
        }

        /* ── Band 6: Anchored Close ── */
        .hm-close {
          padding: 0 0 5.5rem;
        }

        .hm-close__box {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 2rem;
          padding: 2.5rem 2.75rem;
          border-radius: 16px;
          border: 1px solid var(--hm-rule-strong);
          background: var(--hm-panel);
        }

        .hm-close__copy {
          min-width: 0;
          max-width: 58ch;
        }

        .hm-close__act {
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          gap: 0.65rem;
          flex-shrink: 0;
        }

        .hm-close__sublink {
          font-size: 0.8rem;
          font-weight: 600;
          color: var(--hm-ink-2);
          text-decoration: none;
        }

        .hm-close__sublink:hover {
          color: var(--hm-ink);
          text-decoration: underline;
          text-underline-offset: 3px;
        }

        /* ── Responsive (Verified 320 / 375 / 414 / 768 / 1280+) ── */
        @media (max-width: 960px) {
          .hm-hero {
            padding: 6.75rem 0 3.25rem;
          }

          .hm-split,
          .hm-split--hero {
            grid-template-columns: minmax(0, 1fr);
            gap: 2rem;
          }

          .hm-split--reverse .hm-narrative {
            order: -1;
          }

          .hm-band {
            padding: 3.75rem 0;
          }

          .hm-close__box {
            flex-direction: column;
            align-items: flex-start;
            padding: 1.85rem 1.5rem;
          }

          .hm-close__act {
            align-items: flex-start;
          }
        }

        @media (max-width: 640px) {
          .hm-wrap {
            padding: 0 1rem;
          }

          .hm-truth {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          .hm-truth__cell {
            padding: 0.85rem 0.65rem;
          }

          .hm-truth__cell:nth-child(odd) {
            padding-left: 0;
            border-left: none;
          }

          .hm-truth__cell:nth-child(n + 3) {
            border-top: 1px solid var(--hm-rule);
          }

          .hm-proof,
          .hm-ledger-panel,
          .hm-alert-demo {
            padding: 1rem;
          }

          .hm-specimen__stage {
            height: 155px;
          }

          .hm-specimen__price-row,
          .hm-tool-pane__top {
            flex-direction: column;
            align-items: flex-start;
          }

          .hm-specimen__prices {
            align-items: flex-start;
          }

          .hm-cmp-grid {
            grid-template-columns: minmax(0, 1fr);
          }

          .hm-preset-row {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          .hm-table th,
          .hm-table td {
            padding: 0.75rem 1rem;
          }

          .hm-actions {
            flex-direction: column;
            align-items: stretch;
          }
        }

        /* ── Smooth Split-Studio Opening Fade & Pane Continuity ── */
        @keyframes hmRiseSoft {
          from {
            opacity: 0;
            transform: translate3d(0, 12px, 0);
          }
          to {
            opacity: 1;
            transform: none;
          }
        }

        @keyframes hmProofSoft {
          from {
            opacity: 0;
            transform: translate3d(0, 14px, 0) scale(0.99);
          }
          to {
            opacity: 1;
            transform: none;
          }
        }

        @keyframes hmStageSoft {
          from {
            opacity: 0;
            transform: translate3d(0, 6px, 0) scale(0.975);
          }
          to {
            opacity: 1;
            transform: none;
          }
        }

        @keyframes hmAmbientFade {
          from {
            opacity: 0;
          }
          to {
            opacity: 1;
          }
        }

        @keyframes hmPaneIn {
          from {
            opacity: 0;
            transform: translate3d(0, 5px, 0);
          }
          to {
            opacity: 1;
            transform: none;
          }
        }

        @keyframes hmFocusSwap {
          from {
            opacity: 0;
            transform: translate3d(0, 6px, 0);
          }
          to {
            opacity: 1;
            transform: none;
          }
        }

        .hm-hero__copy .hm-h1 {
          animation: hmRiseSoft 720ms cubic-bezier(0.22, 1, 0.36, 1) 20ms both;
        }

        .hm-hero__copy .hm-lead {
          animation: hmRiseSoft 720ms cubic-bezier(0.22, 1, 0.36, 1) 95ms both;
        }

        .hm-hero__copy .hm-actions {
          animation: hmRiseSoft 700ms cubic-bezier(0.22, 1, 0.36, 1) 165ms both;
        }

        .hm-hero__copy .hm-truth {
          animation: hmRiseSoft 720ms cubic-bezier(0.22, 1, 0.36, 1) 230ms both;
        }

        .hm-split--hero .hm-proof {
          animation: hmProofSoft 800ms cubic-bezier(0.22, 1, 0.36, 1) 110ms both;
        }

        .hm-split--hero .hm-specimen__stage {
          animation: hmStageSoft 860ms cubic-bezier(0.22, 1, 0.36, 1) 185ms both;
        }

        .hm-brand-band {
          animation: hmAmbientFade 760ms cubic-bezier(0.22, 1, 0.36, 1) 260ms both;
        }

        .hm-band,
        .hm-close {
          animation: hmAmbientFade 820ms cubic-bezier(0.22, 1, 0.36, 1) 300ms both;
        }

        .hm-specimen,
        .hm-tool-pane {
          animation: hmPaneIn 260ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }

        @media (prefers-reduced-motion: reduce) {
          .hm-hero__copy .hm-h1,
          .hm-hero__copy .hm-lead,
          .hm-hero__copy .hm-actions,
          .hm-hero__copy .hm-truth,
          .hm-split--hero .hm-proof,
          .hm-split--hero .hm-specimen__stage,
          .hm-brand-band,
          .hm-band,
          .hm-close {
            animation: hmAmbientFade 220ms ease-out 0ms both;
          }
          .hm-specimen,
          .hm-specimen__focus,
          .hm-tool-pane {
            animation: none;
          }
          .hm-specimen__stage img {
            transition: none;
          }
          .hm-specimen__stage:hover img {
            transform: none;
          }
        }
      `}</style>
    </div>
  );
}

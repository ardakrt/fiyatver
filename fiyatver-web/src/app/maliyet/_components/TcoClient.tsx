'use client';

import { useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import {
  Zap,
  Fuel,
  Car,
  Trophy,
  Sliders,
  ArrowRight,
  ShieldCheck,
  TrendingDown,
  GitCompareArrows,
} from 'lucide-react';
import { CustomSelect } from '@/components/ui/custom-select';
import { calculateTurkeyTaxBreakdown } from '@/lib/turkey-tax';
import {
  calculateTco,
  calculateBreakEven,
  DEFAULT_ENERGY_PRICES_2026,
  type EnergyUnitPrices,
} from '@/lib/turkey-tco';

export interface TcoCatalogCar {
  modelId: string;
  key: string;
  brandName: string;
  brandSlug: string;
  modelName: string;
  modelSlug: string;
  imageUrl: string | null;
  warrantyYears?: number | null;
  warrantyKm?: number | null;
  batteryWarrantyYears?: number | null;
  trimName: string;
  engine: string | null;
  fuel: string | null;
  gear: string | null;
  fuelConsumption?: number | null;
  powerHp?: number | null;
  wltpRangeKm?: number | null;
  price: number;
}

const FMT = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  maximumFractionDigits: 0,
});

const FMT_KM = new Intl.NumberFormat('tr-TR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function pickDefaultPair(catalog: TcoCatalogCar[], urlParam: string | null): [string, string] {
  if (urlParam) {
    const parts = urlParam
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const foundA = catalog.find((c) => c.key === parts[0]);
    const foundB = catalog.find((c) => c.key === parts[1]);
    if (foundA && foundB) return [foundA.key, foundB.key];
    if (foundA) {
      const rival =
        catalog.find(
          (c) =>
            c.key !== foundA.key &&
            c.fuel !== foundA.fuel &&
            Math.abs(c.price - foundA.price) < foundA.price * 0.35
        ) || catalog.find((c) => c.key !== foundA.key);
      return [foundA.key, rival?.key || foundA.key];
    }
  }

  // Default flagship Turkish comparison: Electric SUV (e.g. Togg T10X / BYD / Kia EV3) vs Gasoline/Hybrid SUV (~2M-2.5M TL)
  const evPick =
    catalog.find((c) => c.key === 'togg/t10x') ||
    catalog.find((c) => c.fuel === 'Elektrik' && c.price >= 1_500_000 && c.price <= 2_800_000) ||
    catalog[0];
  const icePick =
    catalog.find((c) => c.key === 'kia/seltos') ||
    catalog.find((c) => c.key === 'hyundai/tucson') ||
    catalog.find(
      (c) =>
        c.key !== evPick?.key &&
        (c.fuel === 'Benzin' || c.fuel === 'Hybrid') &&
        c.price >= 1_600_000 &&
        c.price <= 2_800_000
    ) ||
    catalog[1] ||
    catalog[0];

  return [evPick?.key || '', icePick?.key || ''];
}

export default function TcoClient({ catalog }: { catalog: TcoCatalogCar[] }) {
  const searchParams = useSearchParams();
  const [defaultA, defaultB] = useMemo(
    () => pickDefaultPair(catalog, searchParams.get('models')),
    [catalog, searchParams]
  );

  const [keyA, setKeyA] = useState(defaultA);
  const [keyB, setKeyB] = useState(defaultB);
  const [annualKm, setAnnualKm] = useState(20_000);
  const [years, setYears] = useState(5);
  const [homeChargePct, setHomeChargePct] = useState(70);
  const [energyPrices, setEnergyPrices] = useState<EnergyUnitPrices>(DEFAULT_ENERGY_PRICES_2026);
  const [showEnergySettings, setShowEnergySettings] = useState(false);

  const carA = useMemo(() => catalog.find((c) => c.key === keyA) || catalog[0], [catalog, keyA]);
  const carB = useMemo(() => catalog.find((c) => c.key === keyB) || catalog[1] || catalog[0], [catalog, keyB]);

  const tcoA = useMemo(
    () =>
      carA
        ? calculateTco({
            grossPrice: carA.price,
            fuel: carA.fuel,
            engine: carA.engine,
            trimName: carA.trimName,
            annualKm,
            years,
            homeChargeRatio: homeChargePct / 100,
            energyPrices,
            customConsumption: carA.fuelConsumption ?? undefined,
          })
        : null,
    [carA, annualKm, years, homeChargePct, energyPrices]
  );

  const tcoB = useMemo(
    () =>
      carB
        ? calculateTco({
            grossPrice: carB.price,
            fuel: carB.fuel,
            engine: carB.engine,
            trimName: carB.trimName,
            annualKm,
            years,
            homeChargeRatio: homeChargePct / 100,
            energyPrices,
            customConsumption: carB.fuelConsumption ?? undefined,
          })
        : null,
    [carB, annualKm, years, homeChargePct, energyPrices]
  );

  const taxA = useMemo(
    () =>
      carA
        ? calculateTurkeyTaxBreakdown({
            grossPrice: carA.price,
            fuel: carA.fuel,
            engine: carA.engine,
            trimName: carA.trimName,
            brandSlug: carA.brandSlug,
            modelSlug: carA.modelSlug,
          })
        : null,
    [carA]
  );

  const taxB = useMemo(
    () =>
      carB
        ? calculateTurkeyTaxBreakdown({
            grossPrice: carB.price,
            fuel: carB.fuel,
            engine: carB.engine,
            trimName: carB.trimName,
            brandSlug: carB.brandSlug,
            modelSlug: carB.modelSlug,
          })
        : null,
    [carB]
  );

  const breakEven = useMemo(
    () => (tcoA && tcoB ? calculateBreakEven(tcoA, tcoB, annualKm) : null),
    [tcoA, tcoB, annualKm]
  );

  if (!carA || !carB || !tcoA || !tcoB || !breakEven) {
    return null;
  }

  const winnerCar = breakEven.winner === 'A' ? carA : breakEven.winner === 'B' ? carB : null;
  const maxCum = Math.max(tcoA.totalOwnershipCost, tcoB.totalOwnershipCost, 1);

  return (
    <div className="tco-page">


      <div className="tco-inner">
        <header className="tco-hero">
          <div className="tco-hero__bar">
            <nav className="tco-crumbs" aria-label="Sayfa konumu">
              <Link href="/">Ana Sayfa</Link>
              <span aria-hidden="true">/</span>
              <span>MTV &amp; Maliyet Hesaplayıcı</span>
            </nav>
            <span className="tco-meta-tag">2026 MTV + Enerji + Bakım Simülasyonu</span>
          </div>
          <div className="tco-hero__grid">
            <h1 className="tco-title">Elektrikli mi, Benzinli mi? Gerçek {years} Yıllık Maliyet</h1>
            <p className="tco-sub">
              Sadece etiket fiyatına değil; 2026 MTV tarifesi (elektriklide %25 dilim), yakıt veya
              ev/DC şarj gideri, bakım ve sigorta dahil gerçek toplam sahip olma maliyetini ölçün.
            </p>
          </div>
        </header>

        {/* Vehicle Pickers */}
        <section className="tco-pickers">
          {[
            { label: 'Araç A', key: keyA, setKey: setKeyA, car: carA, tco: tcoA, tax: taxA, tag: 'A' as const },
            { label: 'Araç B', key: keyB, setKey: setKeyB, car: carB, tco: tcoB, tax: taxB, tag: 'B' as const },
          ].map((slot) => {
            const isWin = breakEven.winner === slot.tag;
            return (
              <div
                key={slot.tag}
                className={`tco-card${isWin ? ' tco-card--win' : ''}`}
              >
                <div className="tco-card__top">
                  <span className="tco-card__slot">{slot.label}</span>
                  {isWin && (
                    <span className="tco-win-pill">
                      <Trophy size={12} /> {years} Yılda Daha Ekonomik
                    </span>
                  )}
                </div>

                <CustomSelect
                  className="tco-select-wrap"
                  ariaLabel={`${slot.label} seçin`}
                  fullWidth
                  align="stretch"
                  searchable
                  searchPlaceholder="Marka veya model ara..."
                  value={slot.key}
                  onChange={(val) => slot.setKey(val)}
                  options={catalog.map((c) => ({
                    value: c.key,
                    label: `${c.brandName} ${c.modelName}`,
                    badge: `${c.fuel === 'Hybrid' ? 'Hibrit' : c.fuel || 'Benzin'} · ${FMT.format(c.price)}`,
                  }))}
                />

                <div className="tco-card__stage">
                  {slot.car.imageUrl ? (
                    <Image
                      src={slot.car.imageUrl}
                      alt={`${slot.car.brandName} ${slot.car.modelName}`}
                      fill
                      sizes="(max-width: 768px) 100vw, 420px"
                      style={{ objectFit: 'contain' }}
                      unoptimized
                    />
                  ) : (
                    <Car size={54} strokeWidth={1} opacity={0.28} />
                  )}
                </div>

                <div className="tco-card__title">
                  <div>
                    <small>{slot.car.brandName}</small>
                    <h2>{slot.car.modelName}</h2>
                    <span>{slot.car.trimName} · {slot.car.fuel === 'Hybrid' ? 'Hibrit' : slot.car.fuel}</span>
                  </div>
                  <strong className="tco-card__price">{FMT.format(slot.car.price)}</strong>
                </div>

                <div className="tco-kpis">
                  <div className="tco-kpi">
                    <small>KM Başı Maliyet</small>
                    <strong>{FMT_KM.format(slot.tco.costPerKm)} ₺/km</strong>
                  </div>
                  <div className="tco-kpi">
                    <small>2026 Yıllık MTV</small>
                    <strong>
                      {FMT.format(slot.tco.annualMtv)}
                      {slot.tco.isElectricDiscounted && <em className="tco-ev-tag">%25</em>}
                    </strong>
                  </div>
                  <div className="tco-kpi">
                    <small>Aylık Yürütme</small>
                    <strong>{FMT.format(slot.tco.monthlyRunningCost)}</strong>
                  </div>
                  <div className="tco-kpi tco-kpi--hl">
                    <small>{years} Yıllık Toplam</small>
                    <strong>{FMT.format(slot.tco.totalOwnershipCost)}</strong>
                  </div>
                </div>

                  <div className="tco-breakdown">
                  <div>
                    <span>Yıllık Enerji ({slot.tco.consumptionPer100Km} {slot.tco.consumptionUnit})</span>
                    <b>{FMT.format(slot.tco.annualEnergyCost)}</b>
                  </div>
                  <div>
                    <span>Yıllık MTV ({slot.tco.mtvLabel})</span>
                    <b>{FMT.format(slot.tco.annualMtv)}</b>
                  </div>
                  {slot.tax && (
                    <div>
                      <span>2026 ÖTV Dilimi</span>
                      <b>%{Math.round(slot.tax.otvRate * 100)} ÖTV</b>
                    </div>
                  )}
                  {slot.car.warrantyYears && (
                    <div>
                      <span>Türkiye Garantisi</span>
                      <b>
                        {slot.car.warrantyYears} yıl
                        {slot.car.batteryWarrantyYears ? ` · Pil ${slot.car.batteryWarrantyYears} yıl` : ''}
                      </b>
                    </div>
                  )}
                  <div>
                    <span>Tahmini Yıllık Bakım</span>
                    <b>{FMT.format(slot.tco.annualMaintenanceCost)}</b>
                  </div>
                  <div>
                    <span>Tahmini Kasko + Trafik</span>
                    <b>{FMT.format(slot.tco.annualInsuranceCost)}</b>
                  </div>
                </div>

                <Link
                  href={`/fiyatlar/${slot.car.brandSlug}/${slot.car.modelSlug}`}
                  className="tco-detail-link"
                >
                  <span>Model Fiyat Listesine Git</span>
                  <ArrowRight size={14} />
                </Link>
              </div>
            );
          })}
        </section>

        {/* Verdict Banner */}
        <section className="tco-verdict">
          <div className="tco-verdict__icon">
            {breakEven.winner === 'tie' ? <ShieldCheck size={24} /> : <TrendingDown size={24} />}
          </div>
          <div className="tco-verdict__body">
            {winnerCar ? (
              <>
                <h3>
                  {years} yılda ({(annualKm * years).toLocaleString('tr-TR')} km) kazanan:{' '}
                  <span>{winnerCar.brandName} {winnerCar.modelName}</span>
                </h3>
                <p>
                  Toplam sahip olma maliyetinde{' '}
                  <strong>{FMT.format(breakEven.savingsAtHorizon)}</strong> daha avantajlı
                  {breakEven.breakEvenYears !== null && breakEven.breakEvenYears <= 12
                    ? ` · Başlangıç fiyat farkı yaklaşık ${breakEven.breakEvenYears.toFixed(1)} yılda (${breakEven.breakEvenKm?.toLocaleString('tr-TR')} km) amorti oluyor.`
                    : ' · Hem alış fiyatında hem yıllık giderde önde.'}
                </p>
              </>
            ) : (
              <>
                <h3>İki araç {years} yılda neredeyse başa baş!</h3>
                <p>Kullanım alışkanlığınıza göre yıllık km ve şarj oranı ayarlarını değiştirip test edebilirsiniz.</p>
              </>
            )}
          </div>
          <Link
            href={`/karsilastir?models=${encodeURIComponent(`${carA.key},${carB.key}`)}`}
            className="tco-cmp-btn"
          >
            <GitCompareArrows size={15} />
            <span>Teknik + Donanım Karşılaştır</span>
          </Link>
        </section>

        {/* Interactive Sliders */}
        <section className="tco-controls">
          <div className="tco-slider-grid">
            <div className="tco-slider">
              <div className="tco-slider__head">
                <label>Yıllık Kullanım</label>
                <strong>{annualKm.toLocaleString('tr-TR')} km / yıl</strong>
              </div>
              <input
                type="range"
                min={5000}
                max={50000}
                step={2500}
                value={annualKm}
                onChange={(e) => setAnnualKm(Number(e.target.value))}
              />
            </div>

            <div className="tco-slider">
              <div className="tco-slider__head">
                <label>Sahiplik Süresi</label>
                <strong>{years} Yıl</strong>
              </div>
              <div className="tco-year-pills">
                {[1, 2, 3, 4, 5].map((y) => (
                  <button
                    key={y}
                    type="button"
                    className={`tco-ypill${years === y ? ' tco-ypill--on' : ''}`}
                    onClick={() => setYears(y)}
                  >
                    {y} Yıl
                  </button>
                ))}
              </div>
            </div>

            <div className="tco-slider">
              <div className="tco-slider__head">
                <label>Elektrikli Şarj Dağılımı</label>
                <strong>%{homeChargePct} Ev (AC) / %{100 - homeChargePct} DC</strong>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={10}
                value={homeChargePct}
                onChange={(e) => setHomeChargePct(Number(e.target.value))}
              />
            </div>
          </div>

          <button
            type="button"
            className="tco-energy-toggle"
            onClick={() => setShowEnergySettings((v) => !v)}
          >
            <Sliders size={14} />
            <span>
              {showEnergySettings ? 'Birim Fiyatları Gizle' : '2026 Yakıt & Elektrik Birim Fiyatlarını Düzenle'}
            </span>
          </button>

          {showEnergySettings && (
            <div className="tco-energy-inputs">
              <label>
                <span><Fuel size={12} /> Benzin (₺/L)</span>
                <input
                  type="number"
                  step={0.5}
                  value={energyPrices.benzinPerLiter}
                  onChange={(e) =>
                    setEnergyPrices((p) => ({ ...p, benzinPerLiter: Math.max(1, Number(e.target.value) || 0) }))
                  }
                />
              </label>
              <label>
                <span><Fuel size={12} /> Dizel (₺/L)</span>
                <input
                  type="number"
                  step={0.5}
                  value={energyPrices.dizelPerLiter}
                  onChange={(e) =>
                    setEnergyPrices((p) => ({ ...p, dizelPerLiter: Math.max(1, Number(e.target.value) || 0) }))
                  }
                />
              </label>
              <label>
                <span><Zap size={12} /> Ev Elektriği (₺/kWh)</span>
                <input
                  type="number"
                  step={0.2}
                  value={energyPrices.homeKwh}
                  onChange={(e) =>
                    setEnergyPrices((p) => ({ ...p, homeKwh: Math.max(0.5, Number(e.target.value) || 0) }))
                  }
                />
              </label>
              <label>
                <span><Zap size={12} /> DC Hızlı Şarj (₺/kWh)</span>
                <input
                  type="number"
                  step={0.5}
                  value={energyPrices.dcKwh}
                  onChange={(e) =>
                    setEnergyPrices((p) => ({ ...p, dcKwh: Math.max(1, Number(e.target.value) || 0) }))
                  }
                />
              </label>
            </div>
          )}
        </section>

        {/* Year-by-Year Cumulative Chart */}
        <section className="tco-chart">
          <div className="tco-chart__head">
            <h3>Yıl Bazlı Kümülatif Maliyet Karşılaştırması</h3>
            <div className="tco-legend">
              <span><i className="tco-leg-a" /> {carA.brandName} {carA.modelName}</span>
              <span><i className="tco-leg-b" /> {carB.brandName} {carB.modelName}</span>
            </div>
          </div>

          <div className="tco-bars">
            {Array.from({ length: years }, (_, idx) => {
              const valA = tcoA.yearlyCumulative[idx];
              const valB = tcoB.yearlyCumulative[idx];
              return (
                <div key={idx} className="tco-bar-row">
                  <span className="tco-bar-yr">{idx + 1}. Yıl</span>
                  <div className="tco-bar-tracks">
                    <div className="tco-bar-line">
                      <div className="tco-bar-fill tco-bar-fill--a" style={{ width: `${(valA / maxCum) * 100}%` }} />
                      <b>{FMT.format(valA)}</b>
                    </div>
                    <div className="tco-bar-line">
                      <div className="tco-bar-fill tco-bar-fill--b" style={{ width: `${(valB / maxCum) * 100}%` }} />
                      <b>{FMT.format(valB)}</b>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <style jsx global>{`
        .tco-page {
          position: relative;
          min-height: 100vh;
          padding: 7.5rem 1.5rem 6rem;
        }
        .tco-mesh {
          position: fixed;
          inset: 0;
          pointer-events: none;
          z-index: 0;
        }
        .tco-orb {
          position: absolute;
          border-radius: 50%;
          filter: blur(120px);
          opacity: 0.2;
        }
        .tco-orb--1 {
          width: 440px;
          height: 440px;
          top: -100px;
          right: 12%;
          background: radial-gradient(circle, rgba(16, 185, 129, 0.35), transparent 70%);
        }
        .tco-orb--2 {
          width: 420px;
          height: 420px;
          bottom: 5%;
          left: 8%;
          background: radial-gradient(circle, rgba(59, 130, 246, 0.3), transparent 70%);
        }
        .tco-inner {
          position: relative;
          z-index: 1;
          max-width: 1240px;
          margin: 0 auto;
        }
        .tco-hero {
          text-align: left;
          margin-bottom: 2rem;
          padding-bottom: 1.75rem;
          border-bottom: 1px solid var(--border-highlight);
        }
        .tco-hero__bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          flex-wrap: wrap;
          padding-bottom: 14px;
          margin-bottom: 20px;
          border-bottom: 1px solid var(--border-subtle);
        }
        .tco-crumbs {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 0.78rem;
          color: var(--fg-muted);
        }
        .tco-crumbs a {
          color: var(--fg-secondary);
          text-decoration: none;
        }
        .tco-meta-tag {
          font-family: var(--font-mono);
          font-size: 0.74rem;
          color: var(--fg-muted);
        }
        .tco-hero__grid {
          display: grid;
          grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
          gap: 28px;
          align-items: end;
        }
        .tco-title {
          margin: 0;
          font-size: clamp(1.9rem, 3.6vw, 2.85rem);
          font-weight: 800;
          line-height: 1.08;
          letter-spacing: -0.03em;
          color: var(--fg-primary);
        }
        .tco-sub {
          margin: 0;
          color: var(--fg-secondary);
          font-size: 0.94rem;
          line-height: 1.58;
        }
        @media (max-width: 900px) {
          .tco-hero__grid {
            grid-template-columns: minmax(0, 1fr);
            gap: 14px;
          }
        }
        .tco-pickers {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 1.25rem;
          margin-bottom: 1.25rem;
        }
        .tco-card {
          display: flex;
          flex-direction: column;
          padding: 1.35rem;
          border-radius: 18px;
          background: var(--bg-card);
          border: 1px solid var(--border-subtle);
        }
        .tco-card--win {
          border-color: rgba(16, 185, 129, 0.4);
          box-shadow: none;
        }
        .tco-card__top {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 0.7rem;
        }
        .tco-card__slot {
          font-size: 0.76rem;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          color: var(--fg-muted);
        }
        .tco-win-pill {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 4px 10px;
          border-radius: 99px;
          font-size: 0.72rem;
          font-weight: 750;
          background: rgba(16, 185, 129, 0.14);
          color: #10b981;
          border: 1px solid rgba(16, 185, 129, 0.3);
        }
        .tco-select-wrap {
          margin-bottom: 1rem;
        }
        .tco-card__stage {
          position: relative;
          height: 155px;
          margin-bottom: 0.85rem;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .tco-card__title {
          display: flex;
          justify-content: space-between;
          align-items: flex-end;
          gap: 1rem;
          margin-bottom: 1rem;
        }
        .tco-card__title small {
          display: block;
          font-size: 0.72rem;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          color: var(--fg-muted);
          font-weight: 700;
        }
        .tco-card__title h2 {
          font-size: 1.35rem;
          font-weight: 850;
          color: var(--fg-primary);
        }
        .tco-card__title span {
          font-size: 0.78rem;
          color: var(--fg-secondary);
        }
        .tco-card__price {
          font-size: 1.2rem;
          font-weight: 850;
          color: var(--fg-primary);
          white-space: nowrap;
        }
        .tco-kpis {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 0.6rem;
          margin-bottom: 0.9rem;
        }
        .tco-kpi {
          padding: 0.7rem 0.85rem;
          border-radius: 14px;
          background: var(--bg-glass-strong);
          border: 1px solid var(--border-subtle);
        }
        .tco-kpi--hl {
          background: rgba(16, 185, 129, 0.09);
          border-color: rgba(16, 185, 129, 0.28);
        }
        .tco-kpi small {
          display: block;
          font-size: 0.7rem;
          color: var(--fg-muted);
          margin-bottom: 2px;
        }
        .tco-kpi strong {
          font-size: 1rem;
          font-weight: 800;
          color: var(--fg-primary);
          display: inline-flex;
          align-items: center;
          gap: 5px;
        }
        .tco-ev-tag {
          font-style: normal;
          font-size: 0.65rem;
          padding: 1px 5px;
          border-radius: 6px;
          background: rgba(16, 185, 129, 0.2);
          color: #10b981;
        }
        .tco-breakdown {
          display: flex;
          flex-direction: column;
          gap: 0.42rem;
          padding: 0.8rem 0;
          border-top: 1px solid var(--border-subtle);
          border-bottom: 1px solid var(--border-subtle);
          margin-bottom: 0.85rem;
          font-size: 0.8rem;
          color: var(--fg-secondary);
        }
        .tco-breakdown > div {
          display: flex;
          justify-content: space-between;
          gap: 8px;
        }
        .tco-breakdown b {
          color: var(--fg-primary);
        }
        .tco-detail-link {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          padding: 0.65rem 1rem;
          border-radius: 12px;
          background: var(--bg-glass-strong);
          border: 1px solid var(--border-subtle);
          color: var(--fg-primary);
          font-size: 0.82rem;
          font-weight: 700;
          text-decoration: none;
        }
        .tco-verdict {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 1rem;
          padding: 1.2rem 1.4rem;
          border-radius: 20px;
          background: rgba(16, 185, 129, 0.1);
          border: 1px solid rgba(16, 185, 129, 0.3);
          margin-bottom: 1.25rem;
        }
        .tco-verdict__body {
          flex: 1;
          min-width: 220px;
        }
        .tco-cmp-btn {
          display: inline-flex;
          align-items: center;
          gap: 0.45rem;
          padding: 0.65rem 1rem;
          border-radius: 12px;
          background: var(--fg-primary);
          color: var(--bg-page);
          font-size: 0.82rem;
          font-weight: 700;
          text-decoration: none;
          white-space: nowrap;
        }
        .tco-verdict__icon {
          width: 48px;
          height: 48px;
          border-radius: 14px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: rgba(16, 185, 129, 0.18);
          color: #10b981;
          flex-shrink: 0;
        }
        .tco-verdict__body h3 {
          font-size: 1.08rem;
          font-weight: 800;
          color: var(--fg-primary);
          margin-bottom: 3px;
        }
        .tco-verdict__body h3 span {
          color: #10b981;
        }
        .tco-verdict__body p {
          font-size: 0.88rem;
          color: var(--fg-secondary);
        }
        .tco-controls {
          padding: 1.35rem;
          border-radius: 22px;
          background: var(--bg-card);
          border: 1px solid var(--border-subtle);
          margin-bottom: 1.25rem;
        }
        .tco-slider-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 1.25rem;
        }
        .tco-slider {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .tco-slider__head {
          display: flex;
          justify-content: space-between;
          font-size: 0.82rem;
          color: var(--fg-secondary);
        }
        .tco-slider__head strong {
          color: var(--fg-primary);
        }
        .tco-slider input[type='range'] {
          width: 100%;
          accent-color: #10b981;
        }
        .tco-year-pills {
          display: flex;
          gap: 0.4rem;
        }
        .tco-ypill {
          flex: 1;
          padding: 0.42rem 0.5rem;
          border-radius: 9px;
          background: var(--bg-glass-strong);
          border: 1px solid var(--border-subtle);
          color: var(--fg-secondary);
          font-size: 0.78rem;
          font-weight: 700;
          cursor: pointer;
        }
        .tco-ypill:not(.tco-ypill--on):hover {
          border-color: var(--border-highlight);
          color: var(--fg-primary);
        }
        .tco-ypill.tco-ypill--on,
        .tco-ypill.tco-ypill--on:hover {
          background: #10b981;
          color: #042f20;
          border-color: #10b981;
        }
        .tco-energy-toggle {
          margin-top: 1.1rem;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 0.5rem 0.9rem;
          border-radius: 10px;
          background: var(--bg-glass-strong);
          border: 1px solid var(--border-subtle);
          color: var(--fg-secondary);
          font-size: 0.8rem;
          font-weight: 650;
          cursor: pointer;
        }
        .tco-energy-inputs {
          margin-top: 0.9rem;
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 0.75rem;
        }
        .tco-energy-inputs label {
          display: flex;
          flex-direction: column;
          gap: 5px;
          font-size: 0.74rem;
          color: var(--fg-muted);
        }
        .tco-energy-inputs label span {
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }
        .tco-energy-inputs input {
          padding: 0.55rem 0.75rem;
          border-radius: 10px;
          background: var(--bg-glass-strong);
          border: 1px solid var(--border-highlight);
          color: var(--fg-primary);
          font-size: 0.88rem;
          font-weight: 700;
        }
        .tco-chart {
          padding: 1.4rem;
          border-radius: 22px;
          background: var(--bg-card);
          border: 1px solid var(--border-subtle);
        }
        .tco-chart__head {
          display: flex;
          flex-wrap: wrap;
          justify-content: space-between;
          align-items: center;
          gap: 0.75rem;
          margin-bottom: 1.15rem;
        }
        .tco-chart__head h3 {
          font-size: 1.05rem;
          font-weight: 800;
          color: var(--fg-primary);
        }
        .tco-legend {
          display: flex;
          gap: 1rem;
          font-size: 0.8rem;
          color: var(--fg-secondary);
        }
        .tco-legend span {
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }
        .tco-leg-a,
        .tco-leg-b {
          display: inline-block;
          width: 10px;
          height: 10px;
          border-radius: 3px;
        }
        .tco-leg-a {
          background: #10b981;
        }
        .tco-leg-b {
          background: #3b82f6;
        }
        .tco-bars {
          display: flex;
          flex-direction: column;
          gap: 0.85rem;
        }
        .tco-bar-row {
          display: grid;
          grid-template-columns: 58px 1fr;
          align-items: center;
          gap: 0.85rem;
        }
        .tco-bar-yr {
          font-size: 0.8rem;
          font-weight: 750;
          color: var(--fg-muted);
        }
        .tco-bar-tracks {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .tco-bar-line {
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .tco-bar-fill {
          height: 14px;
          border-radius: 99px;
          min-width: 12px;
        }
        .tco-bar-fill--a {
          background: linear-gradient(90deg, #10b981, #34d399);
        }
        .tco-bar-fill--b {
          background: linear-gradient(90deg, #3b82f6, #60a5fa);
        }
        .tco-bar-line b {
          font-size: 0.78rem;
          color: var(--fg-primary);
          white-space: nowrap;
        }

        /* ── Porcelain & Stone Light Mode Overrides ── */
        [data-theme='light'] .tco-mesh {
          display: none;
        }
        [data-theme='light'] .tco-badge {
          background: #e6f4ee;
          border-color: rgba(4, 120, 87, 0.26);
          color: #047857;
        }
        [data-theme='light'] .tco-accent {
          background: linear-gradient(135deg, #047857, #1d4ed8);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
        }
        [data-theme='light'] .tco-card,
        [data-theme='light'] .tco-controls,
        [data-theme='light'] .tco-chart {
          background: #ffffff;
          border-color: rgba(24, 24, 21, 0.11);
          box-shadow: var(--shadow-md);
        }
        [data-theme='light'] .tco-card--win {
          border-color: rgba(4, 120, 87, 0.42);
          box-shadow: 0 10px 30px -10px rgba(4, 120, 87, 0.14);
        }
        [data-theme='light'] .tco-card__stage {
          background: radial-gradient(ellipse 76% 58% at 50% 64%, #f1efe9 0%, transparent 74%);
          border-radius: 14px;
        }
        [data-theme='light'] .tco-win-pill,
        [data-theme='light'] .tco-ev-tag {
          background: #e6f4ee;
          color: #047857;
          border-color: rgba(4, 120, 87, 0.28);
        }
        [data-theme='light'] .tco-energy-inputs input {
          background: #f8f7f4;
          border-color: rgba(24, 24, 21, 0.16);
          color: #141412;
        }
        [data-theme='light'] .tco-kpi {
          background: #f8f7f4;
          border-color: rgba(24, 24, 21, 0.11);
        }
        [data-theme='light'] .tco-kpi--hl {
          background: #e6f4ee;
          border-color: rgba(4, 120, 87, 0.28);
        }
        [data-theme='light'] .tco-detail-link,
        [data-theme='light'] .tco-energy-toggle,
        [data-theme='light'] .tco-ypill {
          background: #f3f2ee;
          border-color: rgba(24, 24, 21, 0.14);
          color: #141412;
        }
        [data-theme='light'] .tco-detail-link:hover,
        [data-theme='light'] .tco-energy-toggle:hover,
        [data-theme='light'] .tco-ypill:not(.tco-ypill--on):hover {
          background: #eae8e1;
          border-color: rgba(24, 24, 21, 0.26);
          color: #141412;
        }
        [data-theme='light'] .tco-ypill.tco-ypill--on,
        [data-theme='light'] .tco-ypill.tco-ypill--on:hover {
          background: #047857;
          border-color: #047857;
          color: #ffffff;
        }
        [data-theme='light'] .tco-verdict {
          background: #e6f4ee;
          border-color: rgba(4, 120, 87, 0.30);
        }
        [data-theme='light'] .tco-verdict__icon {
          background: #ffffff;
          color: #047857;
          border: 1px solid rgba(4, 120, 87, 0.22);
        }
        [data-theme='light'] .tco-verdict__body h3 span {
          color: #047857;
        }
        [data-theme='light'] .tco-slider input[type='range'] {
          accent-color: #047857;
        }
        [data-theme='light'] .tco-leg-a,
        [data-theme='light'] .tco-bar-fill--a {
          background: #047857;
        }
        [data-theme='light'] .tco-leg-b,
        [data-theme='light'] .tco-bar-fill--b {
          background: #1d4ed8;
        }
        @media (max-width: 900px) {
          .tco-pickers,
          .tco-slider-grid {
            grid-template-columns: 1fr;
          }
          .tco-energy-inputs {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
      `}</style>
    </div>
  );
}

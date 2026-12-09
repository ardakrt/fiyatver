'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowUpRight,
  Bell,
  Bike,
  Check,
  CheckCircle2,
  Cog,
  Fuel,
  Gauge,
  Receipt,
  Ruler,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { BrandLogo } from '@/components/BrandLogo';
import SmartBackButton from '@/components/SmartBackButton';
import FavoriteButton from '@/components/FavoriteButton';
import VehicleStudioStage from '@/components/VehicleStudioStage';
import { isTransparentStudioImage } from '@/lib/media-thumb';
import { MOTO_LICENSE_META } from '@/lib/vehicle-specs';
import type { getMotorcycleModelDetail } from '@/lib/motorcycles';

const PriceAlertModal = dynamic(() => import('@/components/PriceAlertModal'), { ssr: false });
const PriceHistoryChart = dynamic(() => import('@/components/PriceHistoryChart'), {
  ssr: false,
  loading: () => <div className="ph-chart ph-chart--loading"><span>Grafik hazırlanıyor...</span></div>,
});

type MotoDetailData = NonNullable<Awaited<ReturnType<typeof getMotorcycleModelDetail>>>;

const FMT = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  maximumFractionDigits: 0,
});

export default function MotoDetailClient({ data }: { data: MotoDetailData }) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [alertOpen, setAlertOpen] = useState(false);
  const { isAuthenticated } = useAuth();

  const activeTrim = data.trims[selectedIdx] ?? data.trims[0];
  const licMeta = MOTO_LICENSE_META[activeTrim.licenseClass];
  const tax = activeTrim.tax;
  const mtv = activeTrim.mtv;
  const basePct = tax.grossPrice > 0 ? (tax.basePrice / tax.grossPrice) * 100 : 0;
  const otvPctBar = tax.grossPrice > 0 ? (tax.otvAmount / tax.grossPrice) * 100 : 0;
  const kdvPctBar = Math.max(0, 100 - basePct - otvPctBar);
  const warrantyLabel =
    data.warrantyKm && data.warrantyKm > 0
      ? `${data.warrantyYears} yıl / ${data.warrantyKm.toLocaleString('tr-TR')} km`
      : `${data.warrantyYears} yıl · Sınırsız km`;
  const priceTrendDiff =
    activeTrim.previousPrice && activeTrim.previousPrice > 0 && activeTrim.previousPrice !== activeTrim.effectivePrice
      ? activeTrim.effectivePrice - activeTrim.previousPrice
      : null;
  const priceTrendPct =
    priceTrendDiff && activeTrim.previousPrice
      ? (priceTrendDiff / activeTrim.previousPrice) * 100
      : null;
  const isEv = activeTrim.fuel === 'Elektrik';

  return (
    <main className="md-page">
      <div className="md-wrap">
        <nav className="md-crumb" aria-label="Sayfa yolu">
          <SmartBackButton
            fallbackHref={`/motosiklet?brand=${data.brand.slug}`}
            fallbackLabel={`${data.brand.name} Modelleri`}
            className="md-back-link"
            iconSize={14}
          />
          <span>/</span>
          <Link href={`/motosiklet/${data.brand.slug}`}>{data.brand.name} Fiyat Listesi</Link>
          <span>/</span>
          <strong>{data.name}</strong>
        </nav>

        {/* Hero Split */}
        <section className="md-hero">
          <div className="md-stage-col">
            {(() => {
              const isHd6Hero = isTransparentStudioImage(data.imageUrl);
              return (
                <div
                  className={`md-stage${isHd6Hero ? ' md-stage--hd6' : ''}`}
                  style={{ position: 'relative', overflow: 'hidden' }}
                >
                  <VehicleStudioStage
                    imageUrl={data.imageUrl}
                    alt={`${data.brand.name} ${data.name}`}
                    title={`${data.brand.name} ${data.name}`}
                    subtitle={`${activeTrim.name} · ${FMT.format(activeTrim.effectivePrice)}`}
                    variant={isHd6Hero ? 'open' : 'framed'}
                    defaultBackdrop={isHd6Hero ? 'auto' : 'light'}
                    fallbackKind="bike"
                    hintPosition="bottom-right"
                    imageSizes="(max-width: 900px) 100vw, 580px"
                  />
                </div>
              );
            })()}

            <div className="md-quick-specs">
              <div className="md-qspec">
                <Gauge size={15} />
                <div>
                  <small>Motor & Emisyon</small>
                  <strong>
                    {activeTrim.engineCc ? `${activeTrim.engineCc} cc` : activeTrim.fuel} · {activeTrim.emissionStd}
                  </strong>
                </div>
              </div>
              <div className="md-qspec">
                <Fuel size={15} />
                <div>
                  <small>Güç · Tork · Azami Hız</small>
                  <strong>
                    {activeTrim.powerHp} BG · {activeTrim.torqueNm} Nm · {activeTrim.topSpeedKmh} km/s
                  </strong>
                </div>
              </div>
              <div className="md-qspec">
                <Cog size={15} />
                <div>
                  <small>Şanzıman & Aktarma</small>
                  <strong>{activeTrim.gearboxLabel}</strong>
                </div>
              </div>
              <div className="md-qspec">
                <TrendingDown size={15} />
                <div>
                  <small>{isEv ? 'Tüketim & Menzil' : 'Tüketim (100 km)'}</small>
                  <strong>
                    {isEv
                      ? `${activeTrim.fuelConsumption.toString().replace('.', ',')} kWh · ~${FMT.format(activeTrim.costPer100Km)}`
                      : `${activeTrim.fuelConsumption.toString().replace('.', ',')} L · ~${FMT.format(activeTrim.costPer100Km)}`}
                  </strong>
                </div>
              </div>
              <div className="md-qspec">
                <Ruler size={15} />
                <div>
                  <small>Sele · Ağırlık · {isEv ? 'Batarya' : 'Depo'}</small>
                  <strong>
                    {activeTrim.seatHeightMm} mm · {activeTrim.wetWeightKg} kg ·{' '}
                    {isEv && activeTrim.batteryKwh
                      ? `${activeTrim.batteryKwh} kWh`
                      : `${activeTrim.tankVolumeL.toString().replace('.', ',')} L`}
                  </strong>
                </div>
              </div>
              <div className="md-qspec">
                <ShieldCheck size={15} />
                <div>
                  <small>Garanti & 2026 MTV</small>
                  <strong>
                    {warrantyLabel} · {mtv.annualMtv > 0 ? `MTV ${FMT.format(mtv.annualMtv)}` : 'MTV Muaf'}
                  </strong>
                </div>
              </div>
            </div>
          </div>

          <div className="md-info-col">
            <div className="md-badges">
              <Link
                href={`/motosiklet?brand=${data.brand.slug}`}
                className="md-brand-chip"
              >
                <BrandLogo name={data.brand.name} slug={data.brand.slug} />
                <span>{data.brand.name}</span>
              </Link>
              <span className="md-chip">{data.bodyLabel}</span>
              <span className="md-chip">{data.segment}</span>
              <span className={`md-chip md-chip--lic md-chip--${activeTrim.licenseClass}`}>
                {activeTrim.licenseClass} Ehliyet
              </span>
            </div>

            <h1 className="md-title">
              {data.brand.name} {data.name}
            </h1>
            <p className="md-sub">
              Seçili versiyon: <strong>{activeTrim.name}</strong> · {activeTrim.drivetrain} · Resmi Türkiye anahtar teslim fiyat listesi
            </p>

            {data.trims.length > 1 && (
              <div className="md-trim-tabs" role="tablist" aria-label="Versiyon seçimi">
                {data.trims.map((t, idx) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={idx === selectedIdx}
                    className={`md-trim-tab${idx === selectedIdx ? ' is-active' : ''}`}
                    onClick={() => setSelectedIdx(idx)}
                  >
                    <span>{t.name}</span>
                    <strong>{FMT.format(t.effectivePrice)}</strong>
                  </button>
                ))}
              </div>
            )}

            <div className="md-price-panel">
              <div>
                <span className="md-price-lbl">
                  {activeTrim.campaignPrice ? 'Resmi Kampanyalı Fiyat' : 'Resmi Liste Fiyatı'}
                </span>
                <div className="md-price-row">
                  <strong className="md-price-val">{FMT.format(activeTrim.effectivePrice)}</strong>
                  {activeTrim.campaignPrice && activeTrim.listPrice > activeTrim.campaignPrice && (
                    <span className="md-price-old">{FMT.format(activeTrim.listPrice)}</span>
                  )}
                  {priceTrendDiff !== null && priceTrendPct !== null && (
                    <span className={`md-trend-badge ${priceTrendDiff < 0 ? 'is-down' : 'is-up'}`}>
                      {priceTrendDiff < 0 ? <TrendingDown size={12} /> : <TrendingUp size={12} />}
                      {priceTrendDiff < 0 ? '' : '+'}
                      {priceTrendPct.toFixed(1).replace('.', ',')}% ({priceTrendDiff < 0 ? '' : '+'}
                      {FMT.format(priceTrendDiff)})
                    </span>
                  )}
                </div>
              </div>

              <div className="md-actions">
                <FavoriteButton modelId={data.id} />
                <button
                  type="button"
                  className="md-alert-btn"
                  onClick={() => setAlertOpen(true)}
                >
                  <Bell size={15} />
                  <span>Fiyat Alarmı</span>
                </button>
              </div>
            </div>

            {/* Version Highlights */}
            {activeTrim.highlights.length > 0 && (
              <div className="md-highlights-card">
                <div className="md-highlights-head">
                  <Sparkles size={14} />
                  <span>Donanım & Sürüş Öne Çıkanları</span>
                </div>
                <ul className="md-highlights-list">
                  {activeTrim.highlights.map((hl) => (
                    <li key={hl}>
                      <Check size={13} />
                      <span>{hl}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* 2026 Motorcycle ÖTV / KDV / MTV Breakdown */}
            <div className="md-tax-card">
              <div className="md-tax-card__head">
                <span className="md-tax-card__title">
                  <Receipt size={15} /> 2026 Motosiklet Vergi & MTV Kırılımı
                </span>
                <span className="md-tax-badge">{tax.bracketLabel}</span>
              </div>

              <div className="md-tax-bar" aria-hidden="true">
                <span className="md-tax-bar__base" style={{ width: `${basePct}%` }} />
                <span className="md-tax-bar__otv" style={{ width: `${otvPctBar}%` }} />
                <span className="md-tax-bar__kdv" style={{ width: `${kdvPctBar}%` }} />
              </div>

              <dl className="md-tax-grid">
                <div>
                  <dt>Vergisiz Matrah</dt>
                  <dd>{FMT.format(tax.basePrice)}</dd>
                </div>
                <div>
                  <dt>ÖTV (%{Math.round(tax.otvRate * 100)})</dt>
                  <dd>{FMT.format(tax.otvAmount)}</dd>
                </div>
                <div>
                  <dt>KDV (%20)</dt>
                  <dd>{FMT.format(tax.kdvAmount)}</dd>
                </div>
                <div>
                  <dt>Yıllık 2026 MTV</dt>
                  <dd>{mtv.annualMtv > 0 ? FMT.format(mtv.annualMtv) : 'Muaf'}</dd>
                </div>
              </dl>

              <p className="md-lic-note">
                <CheckCircle2 size={14} />
                <span>
                  <strong>{licMeta.label}:</strong> {licMeta.desc} · <strong>MTV Dilimi:</strong> {mtv.bracketLabel}
                </span>
              </p>
            </div>
          </div>
        </section>

        {/* Version / Trim Selector Table */}
        <section className="md-section">
          <h2 className="md-h2">Versiyonlar, Teknik Veriler ve Güncel Fiyatlar ({data.trims.length})</h2>
          <div className="md-table-wrap">
            <table className="md-table">
              <thead>
                <tr>
                  <th>Versiyon / Paket</th>
                  <th>Güç · Tork · Hız</th>
                  <th>Tüketim & 100 km</th>
                  <th>Ağırlık · Sele</th>
                  <th>Ehliyet & MTV</th>
                  <th className="num">Liste Fiyatı</th>
                  <th className="num">Güncel Fiyat</th>
                </tr>
              </thead>
              <tbody>
                {data.trims.map((t, idx) => {
                  const deltaFromBase = t.effectivePrice - data.minPrice;
                  const evRow = t.fuel === 'Elektrik';
                  return (
                    <tr
                      key={t.id}
                      className={idx === selectedIdx ? 'md-row--on' : ''}
                      onClick={() => setSelectedIdx(idx)}
                    >
                      <td>
                        <strong>{t.name}</strong>
                        <div className="md-row-sub">
                          {t.gearboxLabel}
                          {data.trims.length > 1 && (
                            <span className="md-delta-pill">
                              {deltaFromBase === 0 ? 'Baz' : `+${FMT.format(deltaFromBase)}`}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="muted">
                        <strong>{t.powerHp} BG · {t.torqueNm} Nm</strong>
                        <div className="md-row-sub">Azami {t.topSpeedKmh} km/s · {t.emissionStd}</div>
                      </td>
                      <td className="muted">
                        {evRow
                          ? `${t.fuelConsumption.toString().replace('.', ',')} kWh · ~${FMT.format(t.costPer100Km)}`
                          : `${t.fuelConsumption.toString().replace('.', ',')} L · ~${FMT.format(t.costPer100Km)}`}
                        <div className="md-row-sub">
                          {evRow && t.wltpRangeKm ? `${t.wltpRangeKm} km menzil` : `${t.tankVolumeL.toString().replace('.', ',')} L depo`}
                        </div>
                      </td>
                      <td className="muted">
                        {t.wetWeightKg} kg · {t.seatHeightMm} mm
                      </td>
                      <td>
                        <span className="md-chip">{t.licenseClass}</span>
                        <span className="md-row-mtv">
                          {t.mtv.annualMtv > 0 ? `MTV ${FMT.format(t.mtv.annualMtv)}` : 'MTV Muaf'}
                        </span>
                      </td>
                      <td className={`num${t.campaignPrice ? ' strike' : ''}`}>
                        {FMT.format(t.listPrice)}
                      </td>
                      <td className="num strong">{FMT.format(t.effectivePrice)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Price History Chart */}
        <section className="md-section">
          <h2 className="md-h2">Fiyat Geçmişi</h2>
          <div className="md-chart-box">
            <PriceHistoryChart modelId={data.id} />
          </div>
        </section>

        {/* Similar Budget Motorcycles */}
        {data.alternatives.length > 0 && (
          <section className="md-section">
            <div className="md-section-head">
              <h2 className="md-h2">Benzer Bütçedeki Motosikletler</h2>
              <Link href="/motosiklet" className="md-all-link">
                Tüm Modeller <ArrowUpRight size={14} />
              </Link>
            </div>
            <div className="md-alt-grid">
              {data.alternatives.map((alt) => (
                <Link
                  key={alt.id}
                  href={`/motosiklet/${alt.brandSlug}/${alt.slug}`}
                  className="md-alt-card"
                >
                  <div
                    className={`md-alt-card__stage${isTransparentStudioImage(alt.imageUrl) ? ' md-alt-card__stage--hd6' : ''}`}
                    style={{ position: 'relative', overflow: 'hidden' }}
                  >
                    {alt.imageUrl ? (
                      <Image
                        src={alt.imageUrl}
                        alt={`${alt.brandName} ${alt.name}`}
                        fill
                        sizes="280px"
                        style={{ objectFit: 'contain', padding: '10px' }}
                        unoptimized
                      />
                    ) : (
                      <Bike size={30} strokeWidth={1.2} opacity={0.4} />
                    )}
                  </div>
                  <div className="md-alt-card__info">
                    <span className="md-alt-card__brand">
                      {alt.brandName} · {alt.licenseClass}
                    </span>
                    <strong>{alt.name}</strong>
                    <span className="md-alt-card__price">{FMT.format(alt.minPrice)}</span>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>

      <PriceAlertModal
        open={alertOpen}
        onClose={() => setAlertOpen(false)}
        modelId={data.id}
        modelLabel={`${data.brand.name} ${data.name}`}
        currentPrice={activeTrim.effectivePrice}
        isAuthenticated={isAuthenticated}
      />

      <style jsx global>{`
        .md-page { min-height: 100vh; padding: 6.75rem 1.25rem 5rem; font-variant-numeric: tabular-nums; }
        .md-wrap { max-width: 1240px; margin: 0 auto; }
        .md-crumb { display: flex; align-items: center; gap: 0.45rem; font-size: 0.8rem; color: var(--fg-muted); margin-bottom: 1.4rem; flex-wrap: wrap; }
        .md-crumb a { display: inline-flex; align-items: center; gap: 0.3rem; color: var(--fg-secondary); text-decoration: none; font-weight: 600; }
        .md-crumb a:hover { color: var(--fg-primary); }
        .md-crumb strong { color: var(--fg-primary); }
        .md-hero { display: grid; grid-template-columns: 1.05fr 1fr; gap: 2rem; align-items: start; padding-bottom: 2.25rem; border-bottom: 1px solid var(--border-subtle); }
        .md-stage-col { display: flex; flex-direction: column; gap: 0.85rem; }
        .md-stage { position: relative; height: 360px; border-radius: 16px; background: #f5f6f8; border: 1px solid rgba(15, 23, 42, 0.08); display: flex; align-items: center; justify-content: center; overflow: hidden; color: #64748b; }
        .md-stage--hd6 { background: radial-gradient(ellipse at 50% 62%, rgba(255, 255, 255, 0.05), transparent 72%), var(--bg-glass); border: 1px solid var(--border-subtle); color: var(--fg-muted); }
        [data-theme='light'] .md-stage--hd6 { background: radial-gradient(ellipse at 50% 62%, rgba(15, 23, 42, 0.03), transparent 72%), var(--bg-glass); }
        .md-quick-specs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.65rem; }
        .md-qspec { display: flex; align-items: flex-start; gap: 0.6rem; padding: 0.78rem 0.85rem; border-radius: 12px; border: 1px solid var(--border-subtle); background: var(--bg-card); color: var(--fg-muted); }
        .md-qspec svg { flex-shrink: 0; margin-top: 2px; }
        .md-qspec small { display: block; font-size: 0.7rem; color: var(--fg-muted); margin-bottom: 1px; }
        .md-qspec strong { display: block; font-size: 0.82rem; font-weight: 700; color: var(--fg-primary); line-height: 1.3; }
        .md-trim-tabs { display: flex; flex-wrap: wrap; gap: 0.45rem; }
        .md-trim-tab { display: inline-flex; align-items: center; gap: 0.5rem; padding: 0.48rem 0.78rem; border-radius: 9px; border: 1px solid var(--border-subtle); background: var(--bg-card); color: var(--fg-secondary); font-size: 0.78rem; cursor: pointer; transition: border-color 0.15s, background-color 0.15s; }
        .md-trim-tab:hover { border-color: var(--border-highlight); color: var(--fg-primary); }
        .md-trim-tab.is-active { background: var(--fg-primary); color: var(--bg-page); border-color: var(--fg-primary); }
        .md-trim-tab strong { font-weight: 800; }
        .md-trend-badge { display: inline-flex; align-items: center; gap: 0.28rem; font-size: 0.73rem; font-weight: 700; padding: 2px 8px; border-radius: 99px; }
        .md-trend-badge.is-down { color: var(--accent-success); background: var(--accent-success-soft); }
        .md-trend-badge.is-up { color: var(--accent-amber); background: var(--accent-amber-soft); }
        .md-highlights-card { padding: 0.95rem 1.1rem; border-radius: 14px; border: 1px solid var(--border-subtle); background: var(--bg-card); display: flex; flex-direction: column; gap: 0.65rem; }
        .md-highlights-head { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.8rem; font-weight: 700; color: var(--fg-primary); }
        .md-highlights-list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.45rem 0.9rem; }
        .md-highlights-list li { display: flex; align-items: flex-start; gap: 0.4rem; font-size: 0.78rem; color: var(--fg-secondary); line-height: 1.35; }
        .md-highlights-list li svg { flex-shrink: 0; color: var(--accent-success); margin-top: 2px; }
        .md-row-sub { font-size: 0.72rem; font-weight: 500; color: var(--fg-muted); margin-top: 2px; display: flex; align-items: center; gap: 0.4rem; }
        .md-delta-pill { display: inline-block; padding: 1px 6px; border-radius: 99px; font-size: 0.68rem; font-weight: 700; background: var(--bg-surface); border: 1px solid var(--border-subtle); color: var(--fg-secondary); }
        .md-row-mtv { display: block; font-size: 0.7rem; color: var(--fg-muted); margin-top: 3px; }
        .md-info-col { display: flex; flex-direction: column; gap: 1rem; }
        .md-badges { display: flex; align-items: center; gap: 0.45rem; flex-wrap: wrap; }
        .md-brand-chip { display: inline-flex; align-items: center; gap: 0.5rem; padding: 4px 10px; border-radius: 7px; border: 1px solid var(--border-highlight); background: var(--bg-surface); color: var(--fg-primary); font-size: 0.75rem; font-weight: 700; text-decoration: none; }
        .md-brand-chip .card-icon, .md-brand-chip .card-icon.brand-logo-box--wide { width: auto; max-width: 52px; height: 18px; }
        .md-chip { display: inline-flex; align-items: center; padding: 3px 9px; border-radius: 7px; border: 1px solid var(--border-subtle); background: var(--bg-glass); color: var(--fg-secondary); font-size: 0.73rem; font-weight: 700; }
        .md-chip--B { color: var(--accent-success); border-color: rgba(16, 185, 129, 0.35); background: var(--accent-success-soft); }
        .md-chip--A1 { color: var(--accent-info); border-color: rgba(59, 130, 246, 0.35); background: var(--accent-info-soft); }
        .md-chip--A2 { color: var(--accent-amber); border-color: rgba(245, 158, 11, 0.35); background: var(--accent-amber-soft); }
        .md-chip--A { color: var(--accent-danger); border-color: rgba(239, 68, 68, 0.35); background: var(--accent-danger-soft); }
        .md-title { margin: 0; font-size: clamp(1.75rem, 3vw, 2.35rem); font-weight: 800; letter-spacing: -0.03em; line-height: 1.1; color: var(--fg-primary); }
        .md-sub { margin: -0.4rem 0 0; font-size: 0.86rem; color: var(--fg-secondary); }
        .md-price-panel { display: flex; align-items: center; justify-content: space-between; gap: 1rem; flex-wrap: wrap; padding: 1.1rem 1.2rem; border-radius: 14px; border: 1px solid var(--border-subtle); background: var(--bg-glass); }
        .md-price-lbl { display: block; font-size: 0.73rem; font-weight: 600; color: var(--fg-muted); margin-bottom: 0.25rem; }
        .md-price-row { display: flex; align-items: baseline; gap: 0.65rem; flex-wrap: wrap; }
        .md-price-val { font-size: 1.85rem; font-weight: 800; letter-spacing: -0.03em; color: var(--fg-primary); }
        .md-price-old { font-size: 0.95rem; color: var(--fg-muted); text-decoration: line-through; }
        .md-actions { display: flex; align-items: center; gap: 0.55rem; }
        .md-alert-btn { display: inline-flex; align-items: center; gap: 0.4rem; height: 38px; padding: 0 0.95rem; border-radius: 10px; border: 1px solid var(--border-subtle); background: var(--bg-surface); color: var(--fg-primary); font-size: 0.8rem; font-weight: 700; cursor: pointer; }
        .md-alert-btn:hover { border-color: var(--border-highlight); }
        .md-tax-card { padding: 1.1rem 1.2rem; border-radius: 14px; border: 1px solid var(--border-subtle); background: var(--bg-glass); display: flex; flex-direction: column; gap: 0.85rem; }
        .md-tax-card__head { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; flex-wrap: wrap; }
        .md-tax-card__title { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.82rem; font-weight: 700; color: var(--fg-primary); }
        .md-tax-badge { font-size: 0.72rem; font-weight: 700; color: var(--fg-secondary); padding: 2px 8px; border-radius: 6px; border: 1px solid var(--border-subtle); background: var(--bg-surface); }
        .md-tax-bar { display: flex; height: 7px; border-radius: 99px; overflow: hidden; background: var(--bg-surface); gap: 2px; }
        .md-tax-bar__base { background: var(--fg-primary); }
        .md-tax-bar__otv { background: #f59e0b; }
        .md-tax-bar__kdv { background: #60a5fa; }
        .md-tax-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.75rem; margin: 0; }
        .md-tax-grid dt { font-size: 0.71rem; color: var(--fg-muted); margin-bottom: 0.2rem; }
        .md-tax-grid dd { margin: 0; font-size: 0.92rem; font-weight: 800; color: var(--fg-primary); }
        .md-lic-note { margin: 0; padding-top: 0.75rem; border-top: 1px solid var(--border-subtle); display: flex; align-items: center; gap: 0.45rem; font-size: 0.78rem; color: var(--fg-secondary); }
        .md-section { margin-top: 2.5rem; }
        .md-section-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 1rem; }
        .md-h2 { font-size: 1.12rem; font-weight: 800; letter-spacing: -0.02em; color: var(--fg-primary); margin: 0 0 1rem; }
        .md-section-head .md-h2 { margin-bottom: 0; }
        .md-all-link { display: inline-flex; align-items: center; gap: 0.25rem; font-size: 0.8rem; font-weight: 700; color: var(--fg-secondary); text-decoration: none; }
        .md-all-link:hover { color: var(--fg-primary); }
        .md-table-wrap { overflow-x: auto; border-radius: 12px; border: 1px solid var(--border-subtle); background: var(--bg-glass); }
        .md-table { width: 100%; border-collapse: collapse; font-size: 0.84rem; }
        .md-table th { text-align: left; padding: 0.78rem 0.95rem; font-size: 0.71rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--fg-muted); border-bottom: 1px solid var(--border-subtle); white-space: nowrap; }
        .md-table td { padding: 0.8rem 0.95rem; border-bottom: 1px solid var(--border-subtle); color: var(--fg-primary); white-space: nowrap; cursor: pointer; }
        .md-table tbody tr:last-child td { border-bottom: none; }
        .md-table tbody tr:hover { background: var(--bg-surface); }
        .md-table tbody tr.md-row--on { background: var(--bg-surface); }
        .md-table .num { text-align: right; }
        .md-table .muted { color: var(--fg-secondary); }
        .md-table .strike { color: var(--fg-muted); text-decoration: line-through; }
        .md-table .strong { font-weight: 800; }
        .md-chart-box { padding: 1.25rem; border-radius: 14px; border: 1px solid var(--border-subtle); background: var(--bg-glass); }
        .md-alt-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.9rem; }
        .md-alt-card { display: flex; flex-direction: column; border-radius: 12px; border: 1px solid var(--border-subtle); background: var(--bg-glass); text-decoration: none; overflow: hidden; transition: border-color 0.15s; }
        .md-alt-card:hover { border-color: var(--border-highlight); }
        .md-alt-card__stage { position: relative; height: 140px; margin: 0.65rem 0.65rem 0; border-radius: 9px; background: #f5f6f8; display: flex; align-items: center; justify-content: center; overflow: hidden; color: #64748b; }
        .md-alt-card__stage--hd6 { background: radial-gradient(ellipse at 50% 65%, rgba(255, 255, 255, 0.04), transparent 74%), var(--bg-surface); border: 1px solid var(--border-subtle); color: var(--fg-muted); }
        [data-theme='light'] .md-alt-card__stage--hd6 { background: var(--bg-surface); }
        .md-alt-card__info { padding: 0.75rem 0.85rem 0.85rem; display: flex; flex-direction: column; gap: 0.2rem; }
        .md-alt-card__brand { font-size: 0.72rem; font-weight: 700; color: var(--fg-muted); }
        .md-alt-card__info strong { font-size: 0.94rem; font-weight: 800; color: var(--fg-primary); }
        .md-alt-card__price { font-size: 0.96rem; font-weight: 800; color: var(--fg-primary); margin-top: 0.2rem; }
        @media (max-width: 960px) {
          .md-hero { grid-template-columns: 1fr; }
          .md-stage { height: 270px; }
          .md-alt-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
        @media (max-width: 640px) {
          .md-quick-specs { grid-template-columns: 1fr; }
          .md-highlights-list { grid-template-columns: 1fr; }
          .md-tax-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .md-alt-grid { grid-template-columns: 1fr; }
        }
      `}</style>
    </main>
  );
}

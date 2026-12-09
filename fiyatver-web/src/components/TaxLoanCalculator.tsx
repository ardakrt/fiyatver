'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Calculator, ShieldCheck, Landmark, Percent, Info, Gauge, ArrowRight } from 'lucide-react';
import {
  calculateTurkeyTaxBreakdown,
  getBddkLoanRule,
  simulateVehicleLoan,
  OTV_EXEMPT_CEILING_2026,
} from '@/lib/turkey-tax';
import { calculateTco } from '@/lib/turkey-tco';

interface TaxLoanCalculatorProps {
  grossPrice: number;
  fuel: string | null;
  engine: string | null;
  trimName: string;
  brandSlug?: string;
  modelSlug?: string;
  modelKey?: string;
  vehicleCategory?: 'Binek' | 'Ticari' | string | null;
  bodyType?: string | null;
}

const FMT = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  maximumFractionDigits: 0,
});

const TERM_OPTIONS = [12, 24, 36, 48] as const;

export default function TaxLoanCalculator({
  grossPrice,
  fuel,
  engine,
  trimName,
  brandSlug,
  modelSlug,
  modelKey,
  vehicleCategory,
  bodyType,
}: TaxLoanCalculatorProps) {
  const [tab, setTab] = useState<'tax' | 'loan' | 'tco'>('tax');
  const [freeSimulation, setFreeSimulation] = useState(false);
  const [annualKm, setAnnualKm] = useState(15_000);

  const [parsedBrand, parsedModel] = modelKey ? modelKey.split('/') : [undefined, undefined];
  const resolvedBrandSlug = brandSlug ?? parsedBrand;
  const resolvedModelSlug = modelSlug ?? parsedModel;

  const tax = useMemo(
    () =>
      calculateTurkeyTaxBreakdown({
        grossPrice,
        fuel,
        engine,
        trimName,
        brandSlug: resolvedBrandSlug,
        modelSlug: resolvedModelSlug,
        vehicleCategory,
        bodyType,
      }),
    [grossPrice, fuel, engine, trimName, resolvedBrandSlug, resolvedModelSlug, vehicleCategory, bodyType]
  );

  const tco = useMemo(
    () => calculateTco({ grossPrice, fuel, engine, trimName, annualKm, years: 3 }),
    [grossPrice, fuel, engine, trimName, annualKm]
  );

  const bddk = useMemo(
    () => getBddkLoanRule(grossPrice, fuel, vehicleCategory),
    [grossPrice, fuel, vehicleCategory]
  );

  const effectiveMaxLoan = freeSimulation
    ? Math.round(grossPrice * 0.70)
    : bddk.isEligible
      ? bddk.maxLoanAmount
      : 0;

  const effectiveMinDown = Math.max(0, grossPrice - effectiveMaxLoan);
  const effectiveMaxMonths = freeSimulation ? 48 : bddk.isEligible ? bddk.maxMonths : 12;

  const [downPayment, setDownPayment] = useState<number>(() =>
    bddk.isEligible ? bddk.minDownPayment : Math.round(grossPrice * 0.5)
  );
  const [months, setMonths] = useState<number>(() =>
    bddk.isEligible ? bddk.maxMonths : 24
  );
  const [monthlyRate, setMonthlyRate] = useState<number>(3.49);

  const clampedDownPayment = useMemo(() => {
    if (!freeSimulation && !bddk.isEligible) return grossPrice;
    return Math.min(grossPrice, Math.max(effectiveMinDown, downPayment));
  }, [freeSimulation, bddk.isEligible, grossPrice, effectiveMinDown, downPayment]);

  const clampedMonths = Math.min(effectiveMaxMonths, months);

  const loan = useMemo(
    () =>
      simulateVehicleLoan({
        grossPrice,
        downPayment: clampedDownPayment,
        months: clampedMonths,
        nominalMonthlyRatePct: monthlyRate,
      }),
    [grossPrice, clampedDownPayment, clampedMonths, monthlyRate]
  );

  const basePct = grossPrice > 0 ? (tax.basePrice / grossPrice) * 100 : 0;
  const otvPct = grossPrice > 0 ? (tax.otvAmount / grossPrice) * 100 : 0;
  const kdvPct = grossPrice > 0 ? (tax.kdvAmount / grossPrice) * 100 : 0;

  return (
    <div className="tlc">
      <div className="tlc-tabs">
        <button
          type="button"
          className={`tlc-tab${tab === 'tax' ? ' tlc-tab--on' : ''}`}
          onClick={() => setTab('tax')}
        >
          <Percent size={14} />
          <span>ÖTV / KDV Kırılımı</span>
        </button>
        <button
          type="button"
          className={`tlc-tab${tab === 'loan' ? ' tlc-tab--on' : ''}`}
          onClick={() => setTab('loan')}
        >
          <Landmark size={14} />
          <span>Taşıt Kredisi (BDDK)</span>
        </button>
        <button
          type="button"
          className={`tlc-tab${tab === 'tco' ? ' tlc-tab--on' : ''}`}
          onClick={() => setTab('tco')}
        >
          <Gauge size={14} />
          <span>2026 MTV &amp; Yıllık Gider</span>
        </button>
      </div>

      {tab === 'tco' ? (
        <div className="tlc-body">
          <div className="tlc-head">
            <span className="tlc-bracket">
              <Gauge size={13} /> {tco.mtvLabel}
            </span>
            <span className="tlc-tax-share">
              Tahmini Tüketim: <strong>{tco.consumptionPer100Km} {tco.consumptionUnit}</strong>
            </span>
          </div>

          <div className="tlc-field">
            <div className="tlc-field__head">
              <label>Yıllık Kullanım Mesafesi</label>
              <strong>{annualKm.toLocaleString('tr-TR')} km / yıl</strong>
            </div>
            <input
              type="range"
              min={5000}
              max={45000}
              step={2500}
              value={annualKm}
              onChange={(e) => setAnnualKm(Number(e.target.value))}
            />
          </div>

          <div className="tlc-grid">
            <div className="tlc-cell tlc-cell--hl">
              <div>
                <small>2026 Yıllık MTV {tco.isElectricDiscounted ? '(%25 EV)' : ''}</small>
                <strong>{FMT.format(tco.annualMtv)}</strong>
              </div>
            </div>
            <div className="tlc-cell">
              <div>
                <small>Yıllık Yakıt / Şarj ({tco.costPerKm.toFixed(2)} ₺/km)</small>
                <strong>{FMT.format(tco.annualEnergyCost)}</strong>
              </div>
            </div>
            <div className="tlc-cell">
              <div>
                <small>Aylık Toplam Yürütme</small>
                <strong>{FMT.format(tco.monthlyRunningCost)} / ay</strong>
              </div>
            </div>
          </div>

          {modelKey && (
            <Link
              href={`/maliyet?models=${encodeURIComponent(modelKey)}`}
              className="tlc-maliyet-link"
            >
              <span>Başka bir araçla 5 yıllık amortisman &amp; maliyet kıyasla</span>
              <ArrowRight size={14} />
            </Link>
          )}
        </div>
      ) : tab === 'tax' ? (
        <div className="tlc-body">
          <div className="tlc-head">
            <span className="tlc-bracket">
              <Calculator size={13} /> {tax.bracketLabel}
            </span>
            <span className="tlc-tax-share">
              Toplam Vergi Yükü: <strong>%{tax.taxSharePct.toFixed(1)}</strong>
            </span>
          </div>

          <div className="tlc-bar" aria-label="Fiyat bileşenleri">
            <div className="tlc-bar__seg tlc-bar__base" style={{ width: `${basePct}%` }} />
            <div className="tlc-bar__seg tlc-bar__otv" style={{ width: `${otvPct}%` }} />
            <div className="tlc-bar__seg tlc-bar__kdv" style={{ width: `${kdvPct}%` }} />
          </div>

          <div className="tlc-grid">
            <div className="tlc-cell">
              <span className="tlc-dot tlc-dot--base" />
              <div>
                <small>Vergisiz Matrah</small>
                <strong>{FMT.format(tax.basePrice)}</strong>
              </div>
            </div>
            <div className="tlc-cell">
              <span className="tlc-dot tlc-dot--otv" />
              <div>
                <small>ÖTV (%{Math.round(tax.otvRate * 100)})</small>
                <strong>{FMT.format(tax.otvAmount)}</strong>
              </div>
            </div>
            <div className="tlc-cell">
              <span className="tlc-dot tlc-dot--kdv" />
              <div>
                <small>KDV (%20)</small>
                <strong>{FMT.format(tax.kdvAmount)}</strong>
              </div>
            </div>
          </div>

          {tax.otvExemptEligible && tax.otvExemptEstimatedPrice !== null ? (
            <div className="tlc-otv-box tlc-otv-box--ok">
              <ShieldCheck size={16} />
              <div className="tlc-otv-box__text">
                <strong>
                  2026 Engelli ÖTV Muafiyetine Uygun (%40+ Yerli Üretim
                  {tax.localFactoryLabel ? ` · ${tax.localFactoryLabel}` : ''})
                </strong>
                <span>
                  Tahmini ÖTV&apos;siz fiyat: <b>{FMT.format(tax.otvExemptEstimatedPrice)}</b>{' '}
                  (yaklaşık {FMT.format(tax.otvExemptSavings ?? 0)} ÖTV avantajı · 2026 üst limiti:{' '}
                  {FMT.format(OTV_EXEMPT_CEILING_2026)} · 10 yıl satmama şartı)
                </span>
              </div>
            </div>
          ) : (
            <div className="tlc-otv-box tlc-otv-box--no">
              <Info size={15} />
              <span>
                {tax.otvExemptIneligibleReason === 'imported'
                  ? 'Bu model Türkiye\'de en az %40 yerli katkı oranıyla üretilmediği (ithal araç) için 2026 Engelli ÖTV Muafiyeti kapsamı dışındadır.'
                  : tax.otvExemptIneligibleReason === 'both'
                    ? `Bu model hem ithal (%40 yerli üretim şartı dışı) hem de 2026 Engelli ÖTV Muafiyeti üst limitinin (${FMT.format(OTV_EXEMPT_CEILING_2026)}) üzerindedir.`
                    : `Bu versiyon yerli üretim olmasına rağmen 2026 Engelli ÖTV Muafiyeti üst limitinin (${FMT.format(OTV_EXEMPT_CEILING_2026)}) üzerindedir.`}
              </span>
            </div>
          )}
        </div>
      ) : (
        <div className="tlc-body">
          <div className="tlc-loan-top">
            <span className="tlc-bracket">
              <Landmark size={13} /> {bddk.bandLabel}
            </span>
            <label className="tlc-toggle">
              <input
                type="checkbox"
                checked={freeSimulation}
                onChange={(e) => {
                  const next = e.target.checked;
                  setFreeSimulation(next);
                  if (next) {
                    setDownPayment(Math.round(grossPrice * 0.4));
                    setMonths(24);
                  } else if (bddk.isEligible) {
                    setDownPayment(bddk.minDownPayment);
                    setMonths(bddk.maxMonths);
                  }
                }}
              />
              <span>Ticari / Serbest Simülasyon</span>
            </label>
          </div>

          {!freeSimulation && !bddk.isEligible ? (
            <div className="tlc-otv-box tlc-otv-box--no">
              <Info size={16} />
              <span>
                2026 BDDK kurallarına göre bu fatura değerinde bireysel taşıt kredisi
                kullandırılamamaktadır. Kurumsal/ticari finansman senaryosu görmek için{' '}
                <strong>Ticari / Serbest Simülasyon</strong> seçeneğini açabilirsiniz.
              </span>
            </div>
          ) : (
            <>
              <div className="tlc-inputs">
                <div className="tlc-field">
                  <div className="tlc-field__head">
                    <label>Peşinat</label>
                    <strong>
                      {FMT.format(clampedDownPayment)} (%
                      {Math.round((clampedDownPayment / Math.max(grossPrice, 1)) * 100)})
                    </strong>
                  </div>
                  <input
                    type="range"
                    min={effectiveMinDown}
                    max={grossPrice}
                    step={25000}
                    value={clampedDownPayment}
                    onChange={(e) => setDownPayment(Number(e.target.value))}
                  />
                </div>

                <div className="tlc-field-row">
                  <div className="tlc-field">
                    <label>Vade</label>
                    <div className="tlc-terms">
                      {TERM_OPTIONS.map((term) => {
                        const disabled = term > effectiveMaxMonths;
                        return (
                          <button
                            key={term}
                            type="button"
                            disabled={disabled}
                            className={`tlc-term${clampedMonths === term ? ' tlc-term--on' : ''}`}
                            onClick={() => setMonths(term)}
                          >
                            {term} Ay
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="tlc-field tlc-field--rate">
                    <label htmlFor={`rate-${trimName}`}>Aylık Faiz (%)</label>
                    <input
                      id={`rate-${trimName}`}
                      type="number"
                      min={0}
                      max={15}
                      step={0.05}
                      value={monthlyRate}
                      onChange={(e) => setMonthlyRate(Math.max(0, Number(e.target.value) || 0))}
                    />
                  </div>
                </div>
              </div>

              <div className="tlc-grid">
                <div className="tlc-cell tlc-cell--hl">
                  <div>
                    <small>Aylık Taksit (KKDF+BSMV dahil)</small>
                    <strong>{FMT.format(loan.monthlyPayment)}</strong>
                  </div>
                </div>
                <div className="tlc-cell">
                  <div>
                    <small>Kredi Tutarı</small>
                    <strong>{FMT.format(loan.principal)}</strong>
                  </div>
                </div>
                <div className="tlc-cell">
                  <div>
                    <small>Toplam Geri Ödeme</small>
                    <strong>{FMT.format(loan.totalRepayment)}</strong>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      <p className="tlc-disclaimer">
        * Bilgilendirme amaçlı tahmini hesaplamadır; bayi masrafları, MTV ve banka sigortaları hariçtir.
      </p>

      <style jsx global>{`
        .tlc-maliyet-link {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          padding: 0.62rem 0.95rem;
          border-radius: 12px;
          background: rgba(16, 185, 129, 0.12);
          border: 1px solid rgba(16, 185, 129, 0.3);
          color: #10b981;
          font-size: 0.8rem;
          font-weight: 700;
          text-decoration: none;
        }
        .tlc {
          margin-top: 0.75rem;
          padding: 1rem 1.15rem;
          border-radius: 16px;
          background: var(--bg-glass-strong);
          border: 1px solid var(--border-subtle);
        }
        .tlc-tabs {
          display: flex;
          gap: 0.45rem;
          margin-bottom: 0.9rem;
        }
        .tlc-tab {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 0.45rem 0.85rem;
          border-radius: 10px;
          background: transparent;
          border: 1px solid var(--border-subtle);
          color: var(--fg-secondary);
          font-size: 0.78rem;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.15s;
        }
        .tlc-tab:not(.tlc-tab--on):hover {
          border-color: var(--border-highlight);
          color: var(--fg-primary);
        }
        .tlc-tab.tlc-tab--on,
        .tlc-tab.tlc-tab--on:hover {
          background: var(--fg-primary);
          color: var(--bg-main);
          border-color: var(--fg-primary);
        }
        .tlc-body {
          display: flex;
          flex-direction: column;
          gap: 0.8rem;
        }
        .tlc-head,
        .tlc-loan-top {
          display: flex;
          flex-wrap: wrap;
          justify-content: space-between;
          align-items: center;
          gap: 8px;
          font-size: 0.78rem;
          color: var(--fg-secondary);
        }
        .tlc-bracket {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          font-weight: 650;
          color: var(--fg-primary);
        }
        .tlc-tax-share strong {
          color: #f59e0b;
        }
        .tlc-bar {
          display: flex;
          height: 10px;
          border-radius: 99px;
          overflow: hidden;
          background: var(--border-subtle);
        }
        .tlc-bar__base {
          background: #10b981;
        }
        .tlc-bar__otv {
          background: #f59e0b;
        }
        .tlc-bar__kdv {
          background: #3b82f6;
        }
        .tlc-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 0.65rem;
        }
        .tlc-cell {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 0.65rem 0.8rem;
          border-radius: 12px;
          background: var(--bg-card);
          border: 1px solid var(--border-subtle);
        }
        .tlc-cell--hl {
          border-color: rgba(16, 185, 129, 0.35);
          background: rgba(16, 185, 129, 0.08);
        }
        .tlc-cell small {
          display: block;
          font-size: 0.7rem;
          color: var(--fg-muted);
        }
        .tlc-cell strong {
          font-size: 0.94rem;
          font-weight: 800;
          color: var(--fg-primary);
        }
        .tlc-dot {
          width: 9px;
          height: 9px;
          border-radius: 50%;
          flex-shrink: 0;
        }
        .tlc-dot--base {
          background: #10b981;
        }
        .tlc-dot--otv {
          background: #f59e0b;
        }
        .tlc-dot--kdv {
          background: #3b82f6;
        }
        .tlc-otv-box {
          display: flex;
          align-items: flex-start;
          gap: 9px;
          padding: 0.7rem 0.85rem;
          border-radius: 12px;
          font-size: 0.78rem;
          line-height: 1.45;
        }
        .tlc-otv-box--ok {
          background: rgba(16, 185, 129, 0.1);
          border: 1px solid rgba(16, 185, 129, 0.28);
          color: var(--fg-secondary);
        }
        .tlc-otv-box--ok strong,
        .tlc-otv-box--ok b {
          color: #10b981;
        }
        .tlc-otv-box__text {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .tlc-otv-box--no {
          background: var(--bg-card);
          border: 1px solid var(--border-subtle);
          color: var(--fg-muted);
        }
        .tlc-toggle {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          font-size: 0.76rem;
          cursor: pointer;
          color: var(--fg-secondary);
        }
        .tlc-inputs {
          display: flex;
          flex-direction: column;
          gap: 0.75rem;
        }
        .tlc-field {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .tlc-field label {
          font-size: 0.74rem;
          font-weight: 650;
          color: var(--fg-muted);
        }
        .tlc-field__head {
          display: flex;
          justify-content: space-between;
          font-size: 0.8rem;
          color: var(--fg-primary);
        }
        .tlc-field input[type='range'] {
          width: 100%;
          accent-color: #10b981;
        }
        .tlc-field-row {
          display: flex;
          flex-wrap: wrap;
          justify-content: space-between;
          gap: 0.75rem;
          align-items: flex-end;
        }
        .tlc-terms {
          display: flex;
          gap: 0.35rem;
        }
        .tlc-term {
          padding: 0.42rem 0.7rem;
          border-radius: 9px;
          background: var(--bg-card);
          border: 1px solid var(--border-subtle);
          color: var(--fg-secondary);
          font-size: 0.76rem;
          font-weight: 700;
          cursor: pointer;
        }
        .tlc-term:not(.tlc-term--on):not(:disabled):hover {
          border-color: var(--border-highlight);
          color: var(--fg-primary);
        }
        .tlc-term.tlc-term--on,
        .tlc-term.tlc-term--on:hover {
          background: #10b981;
          color: #042f20;
          border-color: #10b981;
        }
        .tlc-term:disabled {
          opacity: 0.35;
          cursor: not-allowed;
        }
        .tlc-field--rate input {
          width: 96px;
          padding: 0.42rem 0.6rem;
          border-radius: 9px;
          background: var(--bg-card);
          border: 1px solid var(--border-subtle);
          color: var(--fg-primary);
          font-size: 0.82rem;
          font-weight: 700;
        }
        .tlc-disclaimer {
          margin-top: 0.7rem;
          font-size: 0.7rem;
          color: var(--fg-muted);
        }
        [data-theme='light'] .tlc {
          background: #f8f7f4;
          border-color: rgba(24, 24, 21, 0.11);
        }
        [data-theme='light'] .tlc-tab {
          background: #ffffff;
          border-color: rgba(24, 24, 21, 0.12);
          color: #474641;
        }
        [data-theme='light'] .tlc-tab:not(.tlc-tab--on):hover {
          border-color: rgba(24, 24, 21, 0.26);
          color: #141412;
        }
        [data-theme='light'] .tlc-tab.tlc-tab--on,
        [data-theme='light'] .tlc-tab.tlc-tab--on:hover {
          background: #141412;
          color: #ffffff;
          border-color: #141412;
        }
        [data-theme='light'] .tlc-tax-share strong {
          color: #9a5b04;
        }
        [data-theme='light'] .tlc-bar {
          background: #e5e3db;
        }
        [data-theme='light'] .tlc-bar__base,
        [data-theme='light'] .tlc-dot--base {
          background: #047857;
        }
        [data-theme='light'] .tlc-bar__otv,
        [data-theme='light'] .tlc-dot--otv {
          background: #b45309;
        }
        [data-theme='light'] .tlc-bar__kdv,
        [data-theme='light'] .tlc-dot--kdv {
          background: #1d4ed8;
        }
        [data-theme='light'] .tlc-cell {
          background: #ffffff;
          border-color: rgba(24, 24, 21, 0.12);
        }
        [data-theme='light'] .tlc-cell--hl {
          background: #e6f4ee;
          border-color: rgba(4, 120, 87, 0.3);
        }
        [data-theme='light'] .tlc-otv-box--ok {
          background: #e6f4ee;
          border-color: rgba(4, 120, 87, 0.28);
          color: #141412;
        }
        [data-theme='light'] .tlc-otv-box--ok strong,
        [data-theme='light'] .tlc-otv-box--ok b,
        [data-theme='light'] .tlc-otv-box--ok svg {
          color: #047857;
        }
        [data-theme='light'] .tlc-otv-box--no {
          background: #ffffff;
          border-color: rgba(24, 24, 21, 0.12);
          color: #474641;
        }
        [data-theme='light'] .tlc-field input[type='range'] {
          accent-color: #047857;
        }
        [data-theme='light'] .tlc-term.tlc-term--on,
        [data-theme='light'] .tlc-term.tlc-term--on:hover {
          background: #047857;
          border-color: #047857;
          color: #ffffff;
        }
        [data-theme='light'] .tlc-maliyet-link {
          background: #e6f4ee;
          border-color: rgba(4, 120, 87, 0.28);
          color: #047857;
        }
        @media (max-width: 640px) {
          .tlc-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
}

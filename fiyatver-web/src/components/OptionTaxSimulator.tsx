'use client';

import { useMemo, useState } from 'react';
import { AlertTriangle, Check, RotateCcw, ShieldAlert, ShieldCheck, Sliders } from 'lucide-react';
import { OTV_EXEMPT_CEILING_2026, simulateOptionsTaxImpact } from '@/lib/turkey-tax';

export interface ModelOptionItem {
  id: string;
  name: string;
  category: string | null;
  price: number;
}

export interface SimulatorTrimItem {
  id: string;
  name: string;
  engine: string | null;
  fuel: string | null;
  price: number;
  campaignPrice: number | null;
}

interface OptionTaxSimulatorProps {
  brandName: string;
  brandSlug: string;
  modelName: string;
  modelSlug: string;
  vehicleCategory: 'Binek' | 'Ticari' | string;
  bodyType: string | null;
  trims: SimulatorTrimItem[];
  options: ModelOptionItem[];
}

const FMT = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  maximumFractionDigits: 0,
});

export default function OptionTaxSimulator({
  brandName,
  brandSlug,
  modelName,
  modelSlug,
  vehicleCategory,
  bodyType,
  trims,
  options,
}: OptionTaxSimulatorProps) {
  const validTrims = useMemo(
    () => trims.filter((t) => (t.campaignPrice || t.price) > 0),
    [trims]
  );

  const [selectedTrimId, setSelectedTrimId] = useState<string>(
    () => validTrims[0]?.id ?? ''
  );
  const [selectedOptionIds, setSelectedOptionIds] = useState<Record<string, boolean>>({});

  const activeTrim = useMemo(
    () => validTrims.find((t) => t.id === selectedTrimId) ?? validTrims[0] ?? null,
    [validTrims, selectedTrimId]
  );

  const selectedOptions = useMemo(
    () => options.filter((o) => selectedOptionIds[o.id]),
    [options, selectedOptionIds]
  );

  const baseGrossPrice = activeTrim ? activeTrim.campaignPrice || activeTrim.price : 0;

  const sim = useMemo(() => {
    if (!activeTrim || baseGrossPrice <= 0) return null;
    return simulateOptionsTaxImpact({
      baseGrossPrice,
      selectedOptionPrices: selectedOptions.map((o) => o.price),
      fuel: activeTrim.fuel,
      engine: activeTrim.engine,
      trimName: activeTrim.name,
      brandSlug,
      modelSlug,
      vehicleCategory,
      bodyType,
    });
  }, [
    activeTrim,
    baseGrossPrice,
    selectedOptions,
    brandSlug,
    modelSlug,
    vehicleCategory,
    bodyType,
  ]);

  if (!activeTrim || !sim || options.length === 0) {
    return null;
  }

  const toggleOption = (id: string) => {
    setSelectedOptionIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const resetOptions = () => {
    setSelectedOptionIds({});
  };

  const basePct = Math.round(sim.baseBreakdown.otvRate * 100);
  const newPct = Math.round(sim.newBreakdown.otvRate * 100);
  const nextPct = sim.nextBracketRate !== null ? Math.round(sim.nextBracketRate * 100) : null;
  const isNearCliff = !sim.didJumpBracket && sim.currentBracketCeilingMatrah !== null && sim.matrahFillPct >= 86;

  return (
    <section className="ots-section" aria-labelledby="ots-heading">
      <div className="ots-head">
        <div>
          <h2 id="ots-heading" className="ots-title">
            Opsiyon Konfigüratörü ve ÖTV Dilim Sıçrama Simülatörü
          </h2>
          <p className="ots-sub">
            {brandName} {modelName} paketlerine fabrika opsiyonu eklediğinizde vergisiz matrah eşiğini ve olası ÖTV dilim sıçramasını canlı test edin.
          </p>
        </div>
        {selectedOptions.length > 0 && (
          <button type="button" className="ots-reset" onClick={resetOptions}>
            <RotateCcw size={14} />
            <span>Opsiyonları Sıfırla ({selectedOptions.length})</span>
          </button>
        )}
      </div>

      {validTrims.length > 1 && (
        <div className="ots-trim-bar" role="tablist" aria-label="Baz donanım seçimi">
          {validTrims.map((t) => {
            const p = t.campaignPrice || t.price;
            const active = t.id === activeTrim.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`ots-trim-pill${active ? ' ots-trim-pill--on' : ''}`}
                onClick={() => setSelectedTrimId(t.id)}
              >
                <span className="ots-trim-pill__name">{t.name}</span>
                <span className="ots-trim-pill__price">{FMT.format(p)}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="ots-layout">
        {/* Options Checklist */}
        <div className="ots-options">
          <div className="ots-options__bar">
            <span className="ots-options__count">
              <Sliders size={14} /> Fabrika Opsiyonları ({options.length})
            </span>
            <span className="ots-options__hint">Liste fiyatına ek vergi etkisini görmek için seçin</span>
          </div>

          <div className="ots-options__list">
            {options.map((opt) => {
              const checked = Boolean(selectedOptionIds[opt.id]);
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={`ots-opt${checked ? ' ots-opt--on' : ''}`}
                  onClick={() => toggleOption(opt.id)}
                  aria-pressed={checked}
                >
                  <span className={`ots-opt__box${checked ? ' ots-opt__box--on' : ''}`}>
                    {checked && <Check size={12} strokeWidth={3} />}
                  </span>
                  <span className="ots-opt__body">
                    <span className="ots-opt__name">{opt.name}</span>
                    {opt.category && <span className="ots-opt__cat">{opt.category}</span>}
                  </span>
                  <span className="ots-opt__price">+{FMT.format(opt.price)}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Tax & Bracket Impact Readout */}
        <div className={`ots-panel${sim.didJumpBracket ? ' ots-panel--jump' : ''}`}>
          {/* Matrah Threshold Meter */}
          <div className="ots-meter">
            <div className="ots-meter__row">
              <span className="ots-meter__lbl">
                Aktif Vergi Dilimi: <strong>%{newPct} ÖTV</strong>
              </span>
              {sim.currentBracketCeilingMatrah !== null ? (
                <span className="ots-meter__val">
                  Matrah Doluluğu: %{sim.matrahFillPct.toFixed(1)}
                </span>
              ) : (
                <span className="ots-meter__val">Üst Matrah Dilimi</span>
              )}
            </div>

            {sim.currentBracketCeilingMatrah !== null && (
              <>
                <div className="ots-meter__track" role="progressbar" aria-valuenow={Math.round(sim.matrahFillPct)} aria-valuemin={0} aria-valuemax={100}>
                  <div
                    className={`ots-meter__fill${
                      sim.didJumpBracket
                        ? ' ots-meter__fill--danger'
                        : isNearCliff
                          ? ' ots-meter__fill--warn'
                          : ''
                    }`}
                    style={{
                      transform: `scaleX(${Math.min(1, Math.max(0, sim.matrahFillPct / 100))})`,
                    }}
                  />
                </div>
                <div className="ots-meter__foot">
                  <span>Vergisiz Matrah: {FMT.format(sim.newBreakdown.basePrice)}</span>
                  <span>Dilim Eşiği: {FMT.format(sim.currentBracketCeilingMatrah)}</span>
                </div>
              </>
            )}

            {!sim.didJumpBracket && sim.safeTurnkeyOptionHeadroom !== null && nextPct !== null && (
              <div className={`ots-headroom${isNearCliff ? ' ots-headroom--warn' : ''}`}>
                <ShieldCheck size={15} />
                <span>
                  <strong>%{basePct} → %{nextPct} ÖTV</strong> sıçramasına yakalanmadan bu pakete en fazla{' '}
                  <strong>{FMT.format(sim.safeTurnkeyOptionHeadroom)}</strong> opsiyon ekleyebilirsiniz.
                </span>
              </div>
            )}
          </div>

          {sim.didJumpBracket && (
            <div className="ots-alert ots-alert--danger" role="alert">
              <AlertTriangle size={18} />
              <div>
                <strong>ÖTV Dilim Sıçraması Tespit Edildi (%{basePct} → %{newPct})</strong>
                <p>
                  Eklediğiniz {FMT.format(sim.listedOptionsTotal)} tutarındaki opsiyon, aracın vergisiz matrahını eşik üstüne taşıdığı için tüm araç{' '}
                  <strong>%{newPct} ÖTV</strong> dilimine girdi. Sırf dilim farkından doğan ek vergi yükü:{' '}
                  <strong>+{FMT.format(sim.bracketJumpExtraTax)}</strong>.
                </p>
              </div>
            </div>
          )}

          {sim.lostOtvExemption && (
            <div className="ots-alert ots-alert--warn" role="alert">
              <ShieldAlert size={18} />
              <div>
                <strong>2026 Engelli ÖTV Muafiyeti Üst Limiti Aşıldı</strong>
                <p>
                  Baz donanım muafiyete uygunken opsiyonlu fiyat {FMT.format(OTV_EXEMPT_CEILING_2026)} tavanını aştı. Muafiyet hakkını korumak için opsiyon seçimini azaltın.
                </p>
              </div>
            </div>
          )}

          {/* Invoice Breakdown Rows */}
          <dl className="ots-rows">
            <div className="ots-row">
              <dt>Baz Paket Anahtar Teslim ({activeTrim.name})</dt>
              <dd>{FMT.format(baseGrossPrice)}</dd>
            </div>
            <div className="ots-row">
              <dt>Seçilen Opsiyon Liste Toplamı ({selectedOptions.length} adet)</dt>
              <dd>+{FMT.format(sim.listedOptionsTotal)}</dd>
            </div>
            {sim.didJumpBracket && (
              <div className="ots-row ots-row--jump">
                <dt>Dilim Sıçraması Ek Vergi Farkı (%{basePct} → %{newPct})</dt>
                <dd>+{FMT.format(sim.bracketJumpExtraTax)}</dd>
              </div>
            )}
            <div className="ots-row ots-row--sub">
              <dt>Yeni Vergisiz Matrah</dt>
              <dd>{FMT.format(sim.newBreakdown.basePrice)}</dd>
            </div>
            <div className="ots-row ots-row--sub">
              <dt>Toplam ÖTV (%{newPct}) + KDV (%20)</dt>
              <dd>{FMT.format(sim.newBreakdown.totalTaxAmount)}</dd>
            </div>
            <div className="ots-row ots-row--total">
              <dt>Opsiyonlu Anahtar Teslim Fiyat</dt>
              <dd>
                <strong>{FMT.format(sim.newBreakdown.grossPrice)}</strong>
                {sim.actualTurnkeyIncrease > 0 && (
                  <small>Faturaya net yansıyan: +{FMT.format(sim.actualTurnkeyIncrease)}</small>
                )}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <style jsx>{`
        .ots-section {
          margin-top: 2rem;
          padding: 1.5rem;
          border-radius: 16px;
          background: var(--bg-glass);
          border: 1px solid var(--border-subtle);
          font-variant-numeric: tabular-nums;
        }
        .ots-head {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 1rem;
          flex-wrap: wrap;
          margin-bottom: 1.25rem;
        }
        .ots-title {
          font-size: 1.2rem;
          font-weight: 800;
          letter-spacing: -0.02em;
          color: var(--fg-primary);
          margin: 0;
        }
        .ots-sub {
          font-size: 0.85rem;
          color: var(--fg-secondary);
          margin: 0.35rem 0 0;
          max-width: 68ch;
          line-height: 1.5;
        }
        .ots-reset {
          display: inline-flex;
          align-items: center;
          gap: 0.4rem;
          padding: 0.48rem 0.85rem;
          border-radius: 10px;
          border: 1px solid var(--border-subtle);
          background: var(--bg-surface);
          color: var(--fg-secondary);
          font-size: 0.78rem;
          font-weight: 600;
          cursor: pointer;
          transition: border-color 0.15s, color 0.15s;
        }
        .ots-reset:hover {
          border-color: var(--border-highlight);
          color: var(--fg-primary);
        }
        .ots-trim-bar {
          display: flex;
          gap: 0.5rem;
          overflow-x: auto;
          padding-bottom: 0.75rem;
          margin-bottom: 1rem;
          border-bottom: 1px solid var(--border-subtle);
        }
        .ots-trim-pill {
          display: inline-flex;
          align-items: center;
          gap: 0.55rem;
          padding: 0.5rem 0.85rem;
          border-radius: 10px;
          border: 1px solid var(--border-subtle);
          background: transparent;
          color: var(--fg-secondary);
          font-size: 0.8rem;
          cursor: pointer;
          white-space: nowrap;
          transition: background 0.15s, border-color 0.15s, color 0.15s;
        }
        .ots-trim-pill:not(.ots-trim-pill--on):hover {
          border-color: var(--border-highlight);
          color: var(--fg-primary);
        }
        .ots-trim-pill.ots-trim-pill--on,
        .ots-trim-pill.ots-trim-pill--on:hover {
          background: var(--fg-primary);
          color: var(--bg-main);
          border-color: var(--fg-primary);
          font-weight: 700;
        }
        .ots-trim-pill__price {
          opacity: 0.82;
          font-size: 0.75rem;
        }
        .ots-layout {
          display: grid;
          grid-template-columns: 1.08fr 1fr;
          gap: 1.25rem;
          align-items: start;
        }
        .ots-options__bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 0.5rem;
          margin-bottom: 0.65rem;
          flex-wrap: wrap;
        }
        .ots-options__count {
          display: inline-flex;
          align-items: center;
          gap: 0.4rem;
          font-size: 0.82rem;
          font-weight: 700;
          color: var(--fg-primary);
        }
        .ots-options__hint {
          font-size: 0.74rem;
          color: var(--fg-muted);
        }
        .ots-options__list {
          display: flex;
          flex-direction: column;
          gap: 0.45rem;
        }
        .ots-opt {
          display: flex;
          align-items: center;
          gap: 0.75rem;
          width: 100%;
          text-align: left;
          padding: 0.72rem 0.9rem;
          border-radius: 12px;
          border: 1px solid var(--border-subtle);
          background: var(--bg-surface);
          color: var(--fg-primary);
          cursor: pointer;
          transition: border-color 0.15s, background 0.15s;
        }
        .ots-opt:hover {
          border-color: var(--border-highlight);
        }
        .ots-opt--on {
          border-color: var(--accent-success, #10b981);
          background: rgba(16, 185, 129, 0.08);
        }
        .ots-opt__box {
          width: 18px;
          height: 18px;
          border-radius: 5px;
          border: 1px solid var(--border-highlight);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          color: var(--bg-main);
        }
        .ots-opt__box--on {
          background: var(--accent-success);
          border-color: var(--accent-success);
          color: #ffffff;
        }
        .ots-opt__body {
          display: flex;
          flex-direction: column;
          gap: 0.12rem;
          flex: 1;
          min-width: 0;
        }
        .ots-opt__name {
          font-size: 0.84rem;
          font-weight: 600;
          color: var(--fg-primary);
        }
        .ots-opt__cat {
          font-size: 0.71rem;
          color: var(--fg-muted);
        }
        .ots-opt__price {
          font-size: 0.83rem;
          font-weight: 700;
          color: var(--fg-primary);
          white-space: nowrap;
        }
        .ots-panel {
          padding: 1.15rem;
          border-radius: 14px;
          border: 1px solid var(--border-subtle);
          background: var(--bg-surface);
          display: flex;
          flex-direction: column;
          gap: 0.95rem;
        }
        .ots-panel--jump {
          border-color: rgba(239, 68, 68, 0.5);
        }
        .ots-meter {
          display: flex;
          flex-direction: column;
          gap: 0.45rem;
        }
        .ots-meter__row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 0.8rem;
          color: var(--fg-secondary);
        }
        .ots-meter__row strong {
          color: var(--fg-primary);
        }
        .ots-meter__val {
          font-weight: 700;
          color: var(--fg-primary);
        }
        .ots-meter__track {
          height: 8px;
          border-radius: 99px;
          background: var(--border-subtle);
          overflow: hidden;
        }
        .ots-meter__fill {
          width: 100%;
          height: 100%;
          border-radius: 99px;
          background: #10b981;
          transform-origin: left center;
          transition: transform 0.22s ease-out, background-color 0.2s;
        }
        .ots-meter__fill--warn {
          background: #f59e0b;
        }
        .ots-meter__fill--danger {
          background: #ef4444;
        }
        .ots-meter__foot {
          display: flex;
          justify-content: space-between;
          font-size: 0.73rem;
          color: var(--fg-muted);
        }
        .ots-headroom {
          margin-top: 0.25rem;
          padding: 0.6rem 0.75rem;
          border-radius: 10px;
          border: 1px solid rgba(16, 185, 129, 0.28);
          background: rgba(16, 185, 129, 0.08);
          color: var(--fg-primary);
          font-size: 0.78rem;
          line-height: 1.45;
          display: flex;
          align-items: flex-start;
          gap: 0.5rem;
        }
        .ots-headroom--warn {
          border-color: rgba(245, 158, 11, 0.35);
          background: rgba(245, 158, 11, 0.1);
        }
        .ots-alert {
          padding: 0.75rem 0.85rem;
          border-radius: 12px;
          display: flex;
          align-items: flex-start;
          gap: 0.65rem;
          font-size: 0.8rem;
          line-height: 1.45;
        }
        .ots-alert strong {
          display: block;
          margin-bottom: 0.2rem;
          font-size: 0.83rem;
        }
        .ots-alert p {
          margin: 0;
        }
        .ots-alert--danger {
          border: 1px solid rgba(239, 68, 68, 0.45);
          background: rgba(239, 68, 68, 0.1);
          color: var(--fg-primary);
        }
        .ots-alert--warn {
          border: 1px solid rgba(245, 158, 11, 0.42);
          background: rgba(245, 158, 11, 0.1);
          color: var(--fg-primary);
        }
        .ots-rows {
          margin: 0;
          display: flex;
          flex-direction: column;
          gap: 0.5rem;
        }
        .ots-row {
          display: flex;
          justify-content: space-between;
          align-items: baseline;
          gap: 0.75rem;
          font-size: 0.82rem;
        }
        .ots-row dt {
          color: var(--fg-secondary);
        }
        .ots-row dd {
          margin: 0;
          font-weight: 600;
          color: var(--fg-primary);
          text-align: right;
        }
        .ots-row--jump dt,
        .ots-row--jump dd {
          color: #ef4444;
          font-weight: 700;
        }
        .ots-row--sub {
          font-size: 0.76rem;
          opacity: 0.86;
        }
        .ots-row--total {
          margin-top: 0.35rem;
          padding-top: 0.7rem;
          border-top: 1px solid var(--border-subtle);
          align-items: center;
        }
        .ots-row--total dt {
          font-weight: 700;
          color: var(--fg-primary);
          font-size: 0.88rem;
        }
        .ots-row--total dd strong {
          display: block;
          font-size: 1.18rem;
          font-weight: 800;
          color: var(--fg-primary);
        }
        .ots-row--total dd small {
          display: block;
          font-size: 0.72rem;
          color: var(--fg-muted);
          font-weight: 500;
        }
        @media (max-width: 920px) {
          .ots-layout {
            grid-template-columns: 1fr;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .ots-meter__fill,
          .ots-opt,
          .ots-trim-pill,
          .ots-reset {
            transition: none;
          }
        }
      `}</style>
    </section>
  );
}

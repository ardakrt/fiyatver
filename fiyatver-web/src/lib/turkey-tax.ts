export const OTV_EXEMPT_CEILING_2026 = 2_873_900; // 2026 Engelli ÖTV Muafiyeti anahtar teslim üst limiti (TL)
export const OTV_EXEMPT_LOCAL_CONTENT_MIN_PCT = 40; // 27.12.2024 RG (9321 sayılı CK) en az %40 yerli katkı şartı
export const KDV_RATE = 0.20;
export const LOAN_TAX_MULTIPLIER = 1.30; // %15 KKDF + %15 BSMV

export interface LocalContentInfo {
  factory: string;
}

/**
 * 2026 Sanayi ve Teknoloji Bakanlığı kriterlerine göre Türkiye'de üretilen ve
 * en az %40 yerli katkı oranı şartını sağlayan binek otomobiller (brandSlug/modelSlug).
 */
export const TURKISH_LOCAL_CONTENT_40_MODELS: Record<string, LocalContentInfo> = {
  'togg/t10x': { factory: 'Gemlik · Togg' },
  'togg/t10f': { factory: 'Gemlik · Togg' },
  'fiat/egea-sedan': { factory: 'Bursa · Tofaş' },
  'fiat/egea-cross': { factory: 'Bursa · Tofaş' },
  'renault/clio': { factory: 'Bursa · Oyak Renault' },
  'renault/duster': { factory: 'Bursa · Oyak Renault' },
  'renault/megane-sedan': { factory: 'Bursa · Oyak Renault' },
  'renault/boreal': { factory: 'Bursa · Oyak Renault' },
  'toyota/corolla': { factory: 'Sakarya · Toyota TMMT' },
  'toyota/c-hr': { factory: 'Sakarya · Toyota TMMT' },
  'hyundai/i10': { factory: 'İzmit · Hyundai Assan' },
  'hyundai/i20': { factory: 'İzmit · Hyundai Assan' },
  'hyundai/bayon': { factory: 'İzmit · Hyundai Assan' },
  'hyundai/ioniq-3': { factory: 'İzmit · Hyundai Assan' },
};

export function getTurkishLocalContentInfo(
  brandSlug?: string | null,
  modelSlug?: string | null
): LocalContentInfo | null {
  if (!brandSlug || !modelSlug) return null;
  const key = `${brandSlug.trim().toLowerCase()}/${modelSlug.trim().toLowerCase()}`;
  return TURKISH_LOCAL_CONTENT_40_MODELS[key] ?? null;
}

export function isTurkishLocalContentEligible(
  brandSlug?: string | null,
  modelSlug?: string | null
): boolean {
  return getTurkishLocalContentInfo(brandSlug, modelSlug) !== null;
}

export function isOtvExemptEligible2026(
  grossPrice: number,
  brandSlug?: string | null,
  modelSlug?: string | null
): boolean {
  return (
    grossPrice > 0 &&
    grossPrice <= OTV_EXEMPT_CEILING_2026 &&
    isTurkishLocalContentEligible(brandSlug, modelSlug)
  );
}

export interface TaxBreakdown {
  grossPrice: number;
  basePrice: number; // Vergisiz matrah
  otvRate: number; // e.g. 0.80 -> %80
  otvAmount: number;
  kdvAmount: number;
  totalTaxAmount: number;
  taxSharePct: number;
  isLocalContentEligible: boolean;
  localFactoryLabel: string | null;
  otvExemptEligible: boolean;
  otvExemptIneligibleReason: 'imported' | 'over_ceiling' | 'both' | null;
  otvExemptEstimatedPrice: number | null;
  otvExemptSavings: number | null;
  bracketLabel: string;
}

export interface BddkLoanRule {
  maxLoanRatio: number; // 0..0.70
  maxMonths: number; // 0, 12, 24, 36, 48
  maxLoanAmount: number;
  minDownPayment: number;
  bandLabel: string;
  isEligible: boolean;
}

export interface LoanSimulation {
  principal: number;
  downPayment: number;
  months: number;
  nominalMonthlyRatePct: number;
  effectiveMonthlyRatePct: number;
  monthlyPayment: number;
  totalRepayment: number;
  totalInterestAndTax: number;
}

function parseDisplacementCc(engine: string | null | undefined, trimName: string): number | null {
  const text = `${engine ?? ''} ${trimName}`;
  // Match explicit cc / cm3 like "1.498 cm³", "1598cc", "1998 cc"
  const ccMatch = text.match(/(\d[.,]?\d{3})\s*(?:cc|cm[³3]?)\b/i);
  if (ccMatch) {
    const val = Number(ccMatch[1].replace(/[.,]/g, ''));
    if (val >= 600 && val <= 8000) return val;
  }
  // Match liter notation like "1.0", "1.2", "1.5", "1.6", "2.0", "3.0"
  const literMatch = text.match(/\b([0-6][.,][0-9])\s*(?:L|T|TSI|TFSI|TDI|PureTech|EcoBoost|TCe|dCi|CRDi|BlueHDi|e-TSI|MHEV|Hybrid|Hibrit|GDi|TGDi|V6|V8|i)?\b/i);
  if (literMatch) {
    const liters = Number(literMatch[1].replace(',', '.'));
    if (liters >= 0.6 && liters <= 6.8) {
      return Math.round(liters * 1000);
    }
  }
  return null;
}

function parsePowerKw(engine: string | null | undefined, trimName: string): number | null {
  const text = `${engine ?? ''} ${trimName}`;
  const kwMatch = text.match(/(\d{2,3}(?:[.,]\d+)?)\s*kW\b/i);
  if (kwMatch) {
    return Number(kwMatch[1].replace(',', '.'));
  }
  // Approximate kW from hp / bg / ps (1 kW ≈ 1.36 hp)
  const hpMatch = text.match(/(\d{2,3})\s*(?:hp|bg|ps)\b/i);
  if (hpMatch) {
    return Math.round(Number(hpMatch[1]) / 1.35962);
  }
  return null;
}

export interface Bracket {
  maxMatrah: number;
  rate: number;
  label: string;
}

export interface OptionTaxSimulation {
  baseBreakdown: TaxBreakdown;
  newBreakdown: TaxBreakdown;
  listedOptionsTotal: number;
  optionsBaseMatrah: number;
  actualTurnkeyIncrease: number;
  bracketJumpExtraTax: number;
  didJumpBracket: boolean;
  lostOtvExemption: boolean;
  currentBracketCeilingMatrah: number | null; // null if already in top bracket
  matrahFillPct: number; // 0..100 within current bracket ceiling
  safeTurnkeyOptionHeadroom: number | null; // max listed option TL before jumping bracket
  nextBracketRate: number | null;
}

function getOtvBrackets(params: {
  grossPrice: number;
  fuel?: string | null;
  engine?: string | null;
  trimName?: string;
  vehicleCategory?: 'Binek' | 'Ticari' | string | null;
  bodyType?: string | null;
}): Bracket[] {
  const fuel = (params.fuel ?? '').toLowerCase();
  const trimName = params.trimName ?? '';
  const text = `${params.engine ?? ''} ${trimName}`.toLowerCase();
  const isCommercial = params.vehicleCategory === 'Ticari';
  const body = (params.bodyType ?? '').toLowerCase();

  if (isCommercial) {
    if (body === 'pickup') {
      const is4x4 = /\b(?:4x4|4wd|awd)\b/i.test(text);
      return [
        is4x4
          ? { maxMatrah: Infinity, rate: 0.50, label: 'Ticari Pick-Up 4x4 (%50 ÖTV)' }
          : { maxMatrah: Infinity, rate: 0.04, label: 'Ticari Pick-Up 4x2 (%4 ÖTV)' },
      ];
    }
    if (body === 'mpv' && /minib[üu]s|16\+1|14\+1/i.test(text)) {
      return [{ maxMatrah: Infinity, rate: 0.09, label: 'Ticari Minibüs (%9 ÖTV)' }];
    }
    if (body === 'panelvan') {
      if (fuel === 'elektrik') {
        return [{ maxMatrah: Infinity, rate: 0.10, label: 'Elektrikli Ticari Van (%10 ÖTV)' }];
      }
      return [{ maxMatrah: Infinity, rate: 0.04, label: 'Ticari Panelvan / Kamyonet (%4 ÖTV)' }];
    }
    if (fuel === 'elektrik') {
      return [{ maxMatrah: Infinity, rate: 0.10, label: 'Elektrikli Hafif Ticari (%10 ÖTV)' }];
    }
    return [{ maxMatrah: Infinity, rate: 0.15, label: 'Hafif Ticari Combi (%15 ÖTV)' }];
  }

  if (fuel === 'elektrik') {
    const kw = parsePowerKw(params.engine, trimName);
    const isOver160 = kw !== null ? kw > 160 : params.grossPrice > 3_100_000;
    if (!isOver160) {
      return [
        { maxMatrah: 1_650_000, rate: 0.25, label: 'Elektrikli (≤160 kW · %25 ÖTV)' },
        { maxMatrah: Infinity, rate: 0.55, label: 'Elektrikli (≤160 kW · %55 ÖTV)' },
      ];
    }
    return [
      { maxMatrah: 1_650_000, rate: 0.65, label: 'Elektrikli (>160 kW · %65 ÖTV)' },
      { maxMatrah: Infinity, rate: 0.75, label: 'Elektrikli (>160 kW · %75 ÖTV)' },
    ];
  }

  const cc = parseDisplacementCc(params.engine, trimName) ?? (params.grossPrice > 6_500_000 ? 2500 : 1500);
  if (cc <= 1400) {
    return [
      { maxMatrah: 650_000, rate: 0.70, label: '≤1400 cc (%70 ÖTV)' },
      { maxMatrah: 900_000, rate: 0.75, label: '≤1400 cc (%75 ÖTV)' },
      { maxMatrah: 1_100_000, rate: 0.80, label: '≤1400 cc (%80 ÖTV)' },
      { maxMatrah: Infinity, rate: 0.90, label: '≤1400 cc (%90 ÖTV)' },
    ];
  }
  if (cc <= 1600) {
    return [
      { maxMatrah: 850_000, rate: 0.75, label: '1400–1600 cc (%75 ÖTV)' },
      { maxMatrah: 1_100_000, rate: 0.80, label: '1400–1600 cc (%80 ÖTV)' },
      { maxMatrah: 1_650_000, rate: 0.90, label: '1400–1600 cc (%90 ÖTV)' },
      { maxMatrah: Infinity, rate: 1.00, label: '1400–1600 cc (%100 ÖTV)' },
    ];
  }
  if (cc <= 2000) {
    return [
      { maxMatrah: 1_650_000, rate: 1.50, label: '1600–2000 cc (%150 ÖTV)' },
      { maxMatrah: Infinity, rate: 1.70, label: '1600–2000 cc (%170 ÖTV)' },
    ];
  }
  return [{ maxMatrah: Infinity, rate: 2.20, label: '>2000 cc (%220 ÖTV)' }];
}

function solveOtvBracket(
  grossPrice: number,
  brackets: Bracket[]
): { rate: number; basePrice: number; label: string; bracketIndex: number } {
  for (let i = 0; i < brackets.length; i++) {
    const b = brackets[i];
    const candidateBase = grossPrice / ((1 + b.rate) * (1 + KDV_RATE));
    if (candidateBase <= b.maxMatrah) {
      return { rate: b.rate, basePrice: candidateBase, label: b.label, bracketIndex: i };
    }
  }
  const topIdx = brackets.length - 1;
  const top = brackets[topIdx];
  return {
    rate: top.rate,
    basePrice: grossPrice / ((1 + top.rate) * (1 + KDV_RATE)),
    label: top.label,
    bracketIndex: topIdx,
  };
}

/**
 * Computes estimated 2026 Turkey ÖTV + %20 KDV breakdown from turnkey (anahtar teslim) price.
 */
export function calculateTurkeyTaxBreakdown(params: {
  grossPrice: number;
  fuel?: string | null;
  engine?: string | null;
  trimName?: string;
  brandSlug?: string | null;
  modelSlug?: string | null;
  vehicleCategory?: 'Binek' | 'Ticari' | string | null;
  bodyType?: string | null;
}): TaxBreakdown {
  const grossPrice = Math.max(0, Math.round(params.grossPrice));
  const brackets = getOtvBrackets(params);
  const solved = solveOtvBracket(grossPrice, brackets);

  const basePrice = Math.round(solved.basePrice);
  const otvAmount = Math.round(basePrice * solved.rate);
  const kdvAmount = Math.max(0, grossPrice - basePrice - otvAmount);
  const totalTaxAmount = otvAmount + kdvAmount;
  const taxSharePct = grossPrice > 0 ? (totalTaxAmount / grossPrice) * 100 : 0;

  const localInfo = getTurkishLocalContentInfo(params.brandSlug, params.modelSlug);
  const isLocalContentEligible = localInfo !== null;
  const underCeiling = grossPrice > 0 && grossPrice <= OTV_EXEMPT_CEILING_2026;
  const otvExemptEligible = underCeiling && isLocalContentEligible;
  const otvExemptIneligibleReason: TaxBreakdown['otvExemptIneligibleReason'] = otvExemptEligible
    ? null
    : !isLocalContentEligible && !underCeiling
      ? 'both'
      : !isLocalContentEligible
        ? 'imported'
        : 'over_ceiling';
  const otvExemptEstimatedPrice = otvExemptEligible ? Math.round(basePrice * (1 + KDV_RATE)) : null;
  const otvExemptSavings =
    otvExemptEstimatedPrice !== null ? Math.max(0, grossPrice - otvExemptEstimatedPrice) : null;

  return {
    grossPrice,
    basePrice,
    otvRate: solved.rate,
    otvAmount,
    kdvAmount,
    totalTaxAmount,
    taxSharePct,
    isLocalContentEligible,
    localFactoryLabel: localInfo?.factory ?? null,
    otvExemptEligible,
    otvExemptIneligibleReason,
    otvExemptEstimatedPrice,
    otvExemptSavings,
    bracketLabel: solved.label,
  };
}

/**
 * Simulates adding factory options to a base trim and detects 2026 ÖTV matrah bracket jumps
 * and 2.873.900 TL ÖTV exemption ceiling breaches.
 */
export function simulateOptionsTaxImpact(params: {
  baseGrossPrice: number;
  selectedOptionPrices: number[];
  fuel?: string | null;
  engine?: string | null;
  trimName?: string;
  brandSlug?: string | null;
  modelSlug?: string | null;
  vehicleCategory?: 'Binek' | 'Ticari' | string | null;
  bodyType?: string | null;
}): OptionTaxSimulation {
  const brackets = getOtvBrackets({
    grossPrice: params.baseGrossPrice,
    fuel: params.fuel,
    engine: params.engine,
    trimName: params.trimName,
    vehicleCategory: params.vehicleCategory,
    bodyType: params.bodyType,
  });

  const baseBreakdown = calculateTurkeyTaxBreakdown({
    grossPrice: params.baseGrossPrice,
    fuel: params.fuel,
    engine: params.engine,
    trimName: params.trimName,
    brandSlug: params.brandSlug,
    modelSlug: params.modelSlug,
    vehicleCategory: params.vehicleCategory,
    bodyType: params.bodyType,
  });

  const baseSolved = solveOtvBracket(params.baseGrossPrice, brackets);
  const currentBracket = brackets[baseSolved.bracketIndex];
  const nextBracket =
    baseSolved.bracketIndex + 1 < brackets.length ? brackets[baseSolved.bracketIndex + 1] : null;

  const baseMultiplier = (1 + baseSolved.rate) * (1 + KDV_RATE);
  const listedOptionsTotal = Math.round(
    params.selectedOptionPrices.reduce((sum, v) => sum + (Number.isFinite(v) && v > 0 ? v : 0), 0)
  );
  const optionsBaseMatrah = listedOptionsTotal / baseMultiplier;
  const combinedMatrah = baseSolved.basePrice + optionsBaseMatrah;

  let targetBracket = brackets[brackets.length - 1];
  for (const b of brackets) {
    if (combinedMatrah <= b.maxMatrah) {
      targetBracket = b;
      break;
    }
  }

  const didJumpBracket = targetBracket.rate > baseSolved.rate + 0.0001;
  const newGrossPrice = didJumpBracket
    ? Math.round(combinedMatrah * (1 + targetBracket.rate) * (1 + KDV_RATE))
    : Math.round(params.baseGrossPrice + listedOptionsTotal);

  const newBreakdown = calculateTurkeyTaxBreakdown({
    grossPrice: newGrossPrice,
    fuel: params.fuel,
    engine: params.engine,
    trimName: params.trimName,
    brandSlug: params.brandSlug,
    modelSlug: params.modelSlug,
    vehicleCategory: params.vehicleCategory,
    bodyType: params.bodyType,
  });

  const actualTurnkeyIncrease = Math.max(0, newGrossPrice - Math.round(params.baseGrossPrice));
  const bracketJumpExtraTax = didJumpBracket
    ? Math.max(0, actualTurnkeyIncrease - listedOptionsTotal)
    : 0;

  const hasCeiling = Number.isFinite(currentBracket.maxMatrah);
  const currentBracketCeilingMatrah = hasCeiling ? currentBracket.maxMatrah : null;
  const matrahFillPct = hasCeiling
    ? Math.min(100, Math.max(0, (combinedMatrah / currentBracket.maxMatrah) * 100))
    : 100;
  const remainingBaseMatrah = hasCeiling
    ? Math.max(0, currentBracket.maxMatrah - baseSolved.basePrice)
    : null;
  const safeTurnkeyOptionHeadroom =
    remainingBaseMatrah !== null ? Math.floor(remainingBaseMatrah * baseMultiplier) : null;

  const lostOtvExemption =
    baseBreakdown.otvExemptEligible && !newBreakdown.otvExemptEligible;

  return {
    baseBreakdown,
    newBreakdown,
    listedOptionsTotal,
    optionsBaseMatrah: Math.round(optionsBaseMatrah),
    actualTurnkeyIncrease,
    bracketJumpExtraTax,
    didJumpBracket,
    lostOtvExemption,
    currentBracketCeilingMatrah,
    matrahFillPct,
    safeTurnkeyOptionHeadroom,
    nextBracketRate: nextBracket?.rate ?? null,
  };
}

/**
 * Returns 2026 BDDK vehicle loan caps based on invoice value, powertrain, and category.
 */
export function getBddkLoanRule(
  grossPrice: number,
  fuel?: string | null,
  vehicleCategory?: 'Binek' | 'Ticari' | string | null
): BddkLoanRule {
  if (vehicleCategory === 'Ticari') {
    return buildRule(
      grossPrice,
      0.75,
      48,
      'Ticari Araç Kredisi (Vergi Levhalı / KOBİ %75 · 48 Ay)'
    );
  }
  const isElectric = (fuel ?? '').toLowerCase() === 'elektrik';

  if (isElectric) {
    if (grossPrice <= 2_500_000) {
      return buildRule(grossPrice, 0.70, 48, 'Elektrikli ≤ 2,5M TL (BDDK %70 / 48 Ay)');
    }
    if (grossPrice <= 5_000_000) {
      return buildRule(grossPrice, 0.50, 36, 'Elektrikli 2,5M–5M TL (BDDK %50 / 36 Ay)');
    }
    if (grossPrice <= 6_500_000) {
      return buildRule(grossPrice, 0.30, 24, 'Elektrikli 5M–6,5M TL (BDDK %30 / 24 Ay)');
    }
    if (grossPrice <= 7_500_000) {
      return buildRule(grossPrice, 0.20, 12, 'Elektrikli 6,5M–7,5M TL (BDDK %20 / 12 Ay)');
    }
    return buildRule(grossPrice, 0, 0, 'Elektrikli > 7,5M TL (Bireysel BDDK sınırı üstü)');
  }

  if (grossPrice <= 400_000) {
    return buildRule(grossPrice, 0.70, 48, '≤ 400.000 TL (BDDK %70 / 48 Ay)');
  }
  if (grossPrice <= 800_000) {
    return buildRule(grossPrice, 0.50, 36, '400K–800K TL (BDDK %50 / 36 Ay)');
  }
  if (grossPrice <= 1_200_000) {
    return buildRule(grossPrice, 0.30, 24, '800K–1,2M TL (BDDK %30 / 24 Ay)');
  }
  if (grossPrice <= 2_000_000) {
    return buildRule(grossPrice, 0.20, 12, '1,2M–2M TL (BDDK %20 / 12 Ay)');
  }
  return buildRule(grossPrice, 0, 0, '> 2.000.000 TL (Bireysel BDDK sınırı üstü)');
}

function buildRule(grossPrice: number, maxLoanRatio: number, maxMonths: number, bandLabel: string): BddkLoanRule {
  const maxLoanAmount = Math.round(grossPrice * maxLoanRatio);
  const minDownPayment = Math.max(0, Math.round(grossPrice - maxLoanAmount));
  return {
    maxLoanRatio,
    maxMonths,
    maxLoanAmount,
    minDownPayment,
    bandLabel,
    isEligible: maxLoanRatio > 0 && maxMonths > 0,
  };
}

/**
 * Standard annuity loan payment including Turkish %15 KKDF + %15 BSMV on monthly interest.
 */
export function simulateVehicleLoan(params: {
  grossPrice: number;
  downPayment: number;
  months: number;
  nominalMonthlyRatePct: number; // e.g. 3.49 for %3.49 monthly
}): LoanSimulation {
  const grossPrice = Math.max(0, Math.round(params.grossPrice));
  const downPayment = Math.min(grossPrice, Math.max(0, Math.round(params.downPayment)));
  const principal = Math.max(0, grossPrice - downPayment);
  const months = Math.max(1, Math.round(params.months));
  const nominalMonthlyRatePct = Math.max(0, params.nominalMonthlyRatePct);
  const effectiveMonthlyRatePct = nominalMonthlyRatePct * LOAN_TAX_MULTIPLIER;
  const r = effectiveMonthlyRatePct / 100;

  let monthlyPayment = 0;
  if (principal > 0) {
    if (r === 0) {
      monthlyPayment = principal / months;
    } else {
      const factor = Math.pow(1 + r, months);
      monthlyPayment = (principal * r * factor) / (factor - 1);
    }
  }

  const roundedMonthly = Math.round(monthlyPayment);
  const totalRepayment = roundedMonthly * months;
  const totalInterestAndTax = Math.max(0, totalRepayment - principal);

  return {
    principal,
    downPayment,
    months,
    nominalMonthlyRatePct,
    effectiveMonthlyRatePct,
    monthlyPayment: roundedMonthly,
    totalRepayment,
    totalInterestAndTax,
  };
}


/**
 * 2026 Türkiye Motosiklet ÖTV & KDV Hesaplayıcısı
 * - İçten yanmalı ≤ 250 cc: %8 ÖTV + %20 KDV
 * - İçten yanmalı > 250 cc: %37 ÖTV + %20 KDV
 * - Elektrikli motosikletler: ≤ 20 kW %3, > 20 kW %37 (mevzuat dilimi)
 */
export function calculateMotorcycleTaxBreakdown(params: {
  grossPrice: number;
  engineCc?: number | null;
  fuel?: string | null;
  powerHp?: number | null;
}): TaxBreakdown {
  const gross = Math.max(0, Number(params.grossPrice) || 0);
  const cc = params.engineCc ?? 0;
  const hp = params.powerHp ?? 0;
  const isElectric = params.fuel === 'Elektrik';

  let otvRate = 0.08;
  let otvLabel = 'Motosiklet ≤250cc · %8 ÖTV';

  if (isElectric) {
    const kw = hp > 0 ? hp * 0.7355 : 5;
    if (kw <= 20) {
      otvRate = 0.03;
      otvLabel = 'Elektrikli Motosiklet (≤20 kW) · %3 ÖTV';
    } else {
      otvRate = 0.37;
      otvLabel = 'Elektrikli Motosiklet (>20 kW) · %37 ÖTV';
    }
  } else if (cc > 250 || (cc === 0 && hp > 28)) {
    otvRate = 0.37;
    otvLabel = 'Motosiklet >250cc · %37 ÖTV';
  }

  const multiplier = (1 + otvRate) * (1 + KDV_RATE);
  const basePrice = Math.round(gross / multiplier);
  const otvAmount = Math.round(basePrice * otvRate);
  const kdvAmount = Math.max(0, Math.round(gross - basePrice - otvAmount));
  const totalTaxAmount = otvAmount + kdvAmount;
  const taxSharePct = gross > 0 ? (totalTaxAmount / gross) * 100 : 0;

  return {
    grossPrice: gross,
    basePrice,
    otvRate,
    otvAmount,
    kdvAmount,
    totalTaxAmount,
    taxSharePct,
    isLocalContentEligible: false,
    localFactoryLabel: null,
    otvExemptEligible: false,
    otvExemptIneligibleReason: null,
    otvExemptEstimatedPrice: null,
    otvExemptSavings: null,
    bracketLabel: otvLabel,
  };
}

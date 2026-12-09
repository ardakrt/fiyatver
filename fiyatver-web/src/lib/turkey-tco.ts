export interface EnergyUnitPrices {
  benzinPerLiter: number; // TL / L
  dizelPerLiter: number; // TL / L
  homeKwh: number; // TL / kWh (mesken)
  dcKwh: number; // TL / kWh (hızlı şarj)
}

export const DEFAULT_ENERGY_PRICES_2026: EnergyUnitPrices = {
  benzinPerLiter: 73.0,
  dizelPerLiter: 88.9,
  homeKwh: 3.8,
  dcKwh: 13.5,
};

export interface MtvEstimate {
  annualMtv: number;
  semiAnnualMtv: number;
  bracketLabel: string;
  isElectricDiscounted: boolean;
}

export interface TcoResult {
  grossPrice: number;
  annualMtv: number;
  mtvLabel: string;
  isElectricDiscounted: boolean;
  consumptionPer100Km: number;
  consumptionUnit: 'L/100km' | 'kWh/100km';
  costPerKm: number;
  annualEnergyCost: number;
  annualMaintenanceCost: number;
  annualInsuranceCost: number;
  annualRunningCost: number;
  monthlyRunningCost: number;
  totalRunningCost: number;
  totalOwnershipCost: number; // purchase + N-year running costs
  yearlyCumulative: number[]; // length = years
}

function parseCc(engine: string | null | undefined, trimName: string): number | null {
  const text = `${engine ?? ''} ${trimName}`;
  const ccMatch = text.match(/(\d[.,]?\d{3})\s*(?:cc|cm[³3]?)\b/i);
  if (ccMatch) {
    const v = Number(ccMatch[1].replace(/[.,]/g, ''));
    if (v >= 600 && v <= 8000) return v;
  }
  const literMatch = text.match(
    /\b([0-6][.,][0-9])\s*(?:L|T|TSI|TFSI|TDI|PureTech|EcoBoost|TCe|dCi|CRDi|BlueHDi|e-TSI|MHEV|Hybrid|Hibrit|GDi|TGDi|V6|V8|i)?\b/i
  );
  if (literMatch) {
    const l = Number(literMatch[1].replace(',', '.'));
    if (l >= 0.6 && l <= 6.8) return Math.round(l * 1000);
  }
  return null;
}

function parseKw(engine: string | null | undefined, trimName: string): number | null {
  const text = `${engine ?? ''} ${trimName}`;
  const kwMatch = text.match(/(\d{2,3}(?:[.,]\d+)?)\s*kW\b/i);
  if (kwMatch) return Number(kwMatch[1].replace(',', '.'));
  const hpMatch = text.match(/(\d{2,3})\s*(?:hp|bg|ps)\b/i);
  if (hpMatch) return Math.round(Number(hpMatch[1]) / 1.35962);
  return null;
}

/**
 * 2026 Turkey MTV (1–3 yaş sıfır otomobil) hesaplaması.
 * Tam elektrikli araçlar yasal olarak eşdeğer tarifenin %25'ini öder.
 */
export function calculate2026Mtv(params: {
  grossPrice: number;
  fuel?: string | null;
  engine?: string | null;
  trimName?: string;
}): MtvEstimate {
  const fuel = (params.fuel ?? '').toLowerCase();
  const trimName = params.trimName ?? '';
  const isHighValueBand = params.grossPrice >= 1_200_000;
  const valueMultiplier = isHighValueBand ? 1.15 : 1.0;

  if (fuel === 'elektrik') {
    const kw = parseKw(params.engine, trimName) ?? (params.grossPrice > 3_500_000 ? 185 : 150);
    let base: number;
    let label: string;
    if (kw <= 70) {
      base = 1438;
      label = 'Elektrikli ≤70 kW (%25 MTV)';
    } else if (kw <= 85) {
      base = 2504;
      label = 'Elektrikli 70–85 kW (%25 MTV)';
    } else if (kw <= 105) {
      base = 4426;
      label = 'Elektrikli 85–105 kW (%25 MTV)';
    } else if (kw <= 120) {
      base = 6975;
      label = 'Elektrikli 105–120 kW (%25 MTV)';
    } else if (kw <= 150) {
      base = 10460;
      label = 'Elektrikli 120–150 kW (%25 MTV)';
    } else if (kw <= 180) {
      base = 14587;
      label = 'Elektrikli 150–180 kW (%25 MTV)';
    } else if (kw <= 210) {
      base = 22215;
      label = 'Elektrikli 180–210 kW (%25 MTV)';
    } else if (kw <= 240) {
      base = 34930;
      label = 'Elektrikli 210–240 kW (%25 MTV)';
    } else {
      base = 57170;
      label = 'Elektrikli >240 kW (%25 MTV)';
    }
    const annualMtv = Math.round(base * valueMultiplier);
    return {
      annualMtv,
      semiAnnualMtv: Math.round(annualMtv / 2),
      bracketLabel: label,
      isElectricDiscounted: true,
    };
  }

  const cc = parseCc(params.engine, trimName) ?? (params.grossPrice > 6_000_000 ? 2500 : 1500);
  let base: number;
  let label: string;
  if (cc <= 1300) {
    base = 5750;
    label = '≤1300 cc (1–3 Yaş)';
  } else if (cc <= 1600) {
    base = 10016;
    label = '1301–1600 cc (1–3 Yaş)';
  } else if (cc <= 1800) {
    base = 17705;
    label = '1601–1800 cc (1–3 Yaş)';
  } else if (cc <= 2000) {
    base = 27898;
    label = '1801–2000 cc (1–3 Yaş)';
  } else if (cc <= 2500) {
    base = 41840;
    label = '2001–2500 cc (1–3 Yaş)';
  } else if (cc <= 3000) {
    base = 58347;
    label = '2501–3000 cc (1–3 Yaş)';
  } else if (cc <= 3500) {
    base = 88859;
    label = '3001–3500 cc (1–3 Yaş)';
  } else if (cc <= 4000) {
    base = 139721;
    label = '3501–4000 cc (1–3 Yaş)';
  } else {
    base = 228681;
    label = '>4000 cc (1–3 Yaş)';
  }

  const annualMtv = Math.round(base * valueMultiplier);
  return {
    annualMtv,
    semiAnnualMtv: Math.round(annualMtv / 2),
    bracketLabel: label,
    isElectricDiscounted: false,
  };
}

export function estimateDefaultConsumption(params: {
  fuel?: string | null;
  engine?: string | null;
  trimName?: string;
  grossPrice?: number;
}): { value: number; unit: 'L/100km' | 'kWh/100km' } {
  const fuel = (params.fuel ?? '').toLowerCase();
  if (fuel === 'elektrik') {
    const kw = parseKw(params.engine, params.trimName ?? '') ?? 150;
    return { value: kw > 200 ? 19.5 : kw < 100 ? 14.5 : 16.8, unit: 'kWh/100km' };
  }
  if (fuel === 'hybrid') {
    return { value: 4.8, unit: 'L/100km' };
  }
  if (fuel === 'dizel') {
    const cc = parseCc(params.engine, params.trimName ?? '') ?? 1500;
    return { value: cc > 1800 ? 6.2 : 5.2, unit: 'L/100km' };
  }
  const cc = parseCc(params.engine, params.trimName ?? '') ?? 1500;
  if (cc <= 1200) return { value: 5.9, unit: 'L/100km' };
  if (cc <= 1600) return { value: 6.8, unit: 'L/100km' };
  if (cc <= 2000) return { value: 8.1, unit: 'L/100km' };
  return { value: 10.4, unit: 'L/100km' };
}

export function calculateTco(params: {
  grossPrice: number;
  fuel?: string | null;
  engine?: string | null;
  trimName?: string;
  annualKm: number;
  years: number;
  homeChargeRatio?: number; // 0..1 (default 0.70 -> %70 evde AC, %30 DC)
  energyPrices?: EnergyUnitPrices;
  customConsumption?: number;
}): TcoResult {
  const grossPrice = Math.max(0, Math.round(params.grossPrice));
  const annualKm = Math.max(1000, params.annualKm);
  const years = Math.min(10, Math.max(1, Math.round(params.years)));
  const energyPrices = params.energyPrices ?? DEFAULT_ENERGY_PRICES_2026;
  const homeRatio = Math.min(1, Math.max(0, params.homeChargeRatio ?? 0.7));

  const mtv = calculate2026Mtv(params);
  const defaultCons = estimateDefaultConsumption(params);
  const cons = params.customConsumption && params.customConsumption > 0
    ? params.customConsumption
    : defaultCons.value;

  const fuel = (params.fuel ?? '').toLowerCase();
  let unitPrice: number;
  if (fuel === 'elektrik') {
    unitPrice = energyPrices.homeKwh * homeRatio + energyPrices.dcKwh * (1 - homeRatio);
  } else if (fuel === 'dizel') {
    unitPrice = energyPrices.dizelPerLiter;
  } else {
    unitPrice = energyPrices.benzinPerLiter;
  }

  const costPerKm = (cons / 100) * unitPrice;
  const annualEnergyCost = Math.round(costPerKm * annualKm);

  // Realistic Turkey 2026 annual maintenance + kasko/trafik estimate
  const isElectric = fuel === 'elektrik';
  const annualMaintenanceCost = isElectric
    ? Math.round(9_000 + (annualKm / 15_000) * 5_000)
    : Math.round(18_000 + (annualKm / 15_000) * 10_000);
  const annualInsuranceCost = Math.round(
    Math.min(140_000, Math.max(18_000, grossPrice * 0.017))
  );

  const annualRunningCost =
    annualEnergyCost + mtv.annualMtv + annualMaintenanceCost + annualInsuranceCost;
  const monthlyRunningCost = Math.round(annualRunningCost / 12);
  const totalRunningCost = annualRunningCost * years;
  const totalOwnershipCost = grossPrice + totalRunningCost;

  const yearlyCumulative = Array.from(
    { length: years },
    (_, idx) => grossPrice + annualRunningCost * (idx + 1)
  );

  return {
    grossPrice,
    annualMtv: mtv.annualMtv,
    mtvLabel: mtv.bracketLabel,
    isElectricDiscounted: mtv.isElectricDiscounted,
    consumptionPer100Km: cons,
    consumptionUnit: defaultCons.unit,
    costPerKm,
    annualEnergyCost,
    annualMaintenanceCost,
    annualInsuranceCost,
    annualRunningCost,
    monthlyRunningCost,
    totalRunningCost,
    totalOwnershipCost,
    yearlyCumulative,
  };
}

export interface BreakEvenAnalysis {
  winner: 'A' | 'B' | 'tie';
  savingsAtHorizon: number;
  breakEvenYears: number | null; // null if same car is cheaper both upfront and running
  breakEvenKm: number | null;
}

export function calculateBreakEven(
  tcoA: TcoResult,
  tcoB: TcoResult,
  annualKm: number
): BreakEvenAnalysis {
  const diffTotal = tcoA.totalOwnershipCost - tcoB.totalOwnershipCost;
  const winner: 'A' | 'B' | 'tie' =
    Math.abs(diffTotal) < 1000 ? 'tie' : diffTotal < 0 ? 'A' : 'B';
  const savingsAtHorizon = Math.abs(diffTotal);

  const priceDiff = tcoA.grossPrice - tcoB.grossPrice; // >0 means A is more expensive upfront
  const runDiff = tcoB.annualRunningCost - tcoA.annualRunningCost; // >0 means A is cheaper per year

  let breakEvenYears: number | null = null;
  let breakEvenKm: number | null = null;

  if (priceDiff > 0 && runDiff > 0) {
    breakEvenYears = priceDiff / runDiff;
    breakEvenKm = Math.round(breakEvenYears * annualKm);
  } else if (priceDiff < 0 && runDiff < 0) {
    breakEvenYears = Math.abs(priceDiff) / Math.abs(runDiff);
    breakEvenKm = Math.round(breakEvenYears * annualKm);
  }

  return {
    winner,
    savingsAtHorizon,
    breakEvenYears,
    breakEvenKm,
  };
}

/**
 * 2026 Turkey Motorcycle MTV (1–3 yaş sıfır motosiklet, 58 Seri No'lu MTV Genel Tebliği).
 * 0–99 cc muaf, elektrikli motosikletler eşdeğer tarifenin %25'ini öder.
 */
export function calculateMotorcycle2026Mtv(params: {
  engineCc?: number | null;
  fuel?: string | null;
  powerHp?: number | null;
}): MtvEstimate {
  const isEv = (params.fuel ?? '').toLowerCase() === 'elektrik';
  const cc = params.engineCc && params.engineCc > 0 ? params.engineCc : null;

  if (isEv) {
    const hp = params.powerHp ?? 10;
    const equivBase = hp > 90 ? 5719 : hp > 35 ? 2214 : 1069;
    const annualMtv = Math.round(equivBase * 0.25);
    return {
      annualMtv,
      semiAnnualMtv: Math.round(annualMtv / 2),
      bracketLabel: 'Elektrikli Motosiklet (%25 MTV)',
      isElectricDiscounted: true,
    };
  }

  if (!cc || cc < 100) {
    return {
      annualMtv: 0,
      semiAnnualMtv: 0,
      bracketLabel: '≤99 cc (MTV Muaf)',
      isElectricDiscounted: false,
    };
  }

  let annualMtv: number;
  let bracketLabel: string;
  if (cc <= 250) {
    annualMtv = 1069;
    bracketLabel = '100–250 cc (1–3 Yaş)';
  } else if (cc <= 650) {
    annualMtv = 2214;
    bracketLabel = '251–650 cc (1–3 Yaş)';
  } else if (cc <= 1200) {
    annualMtv = 5719;
    bracketLabel = '651–1200 cc (1–3 Yaş)';
  } else {
    annualMtv = 13876;
    bracketLabel = '1201+ cc (1–3 Yaş)';
  }

  return {
    annualMtv,
    semiAnnualMtv: Math.round(annualMtv / 2),
    bracketLabel,
    isElectricDiscounted: false,
  };
}

import { effectivePrice, type LatestPrice } from '../_lib/queries';
import { CATEGORY_ORDER, isValidCampaign, type Category } from './_lib';

export interface StatModel {
  isActive: boolean;
  vehicleCategory: string;
  trims: Array<{ id: string; isActive: boolean }>;
}

export interface PriceStats {
  activeTrims: number;
  min: number | null;
  max: number | null;
  campaigns: number;
  lastPriceAt: Date | null;
}

/** Price stats over active trims (range, campaigns); last price date over every trim. */
export function trimPriceStats(trims: Array<{ id: string; isActive: boolean }>, latest: Map<string, LatestPrice>): PriceStats {
  let activeTrims = 0;
  let min: number | null = null;
  let max: number | null = null;
  let campaigns = 0;
  let lastPriceAt: Date | null = null;
  for (const t of trims) {
    const p = latest.get(t.id);
    if (p && (!lastPriceAt || p.date > lastPriceAt)) lastPriceAt = p.date;
    if (!t.isActive) continue;
    activeTrims += 1;
    if (!p) continue;
    const eff = effectivePrice(p.amount, p.campaignAmount);
    if (eff !== null) {
      min = min === null ? eff : Math.min(min, eff);
      max = max === null ? eff : Math.max(max, eff);
    }
    if (isValidCampaign(p.amount, p.campaignAmount)) campaigns += 1;
  }
  return { activeTrims, min, max, campaigns, lastPriceAt };
}

export interface BrandStats extends PriceStats {
  totalModels: number;
  activeModels: number;
  byCat: Record<Category, number>;
  motorcycleOnly: boolean;
}

/** Aggregates a brand's catalog. Trims of unpublished models are not counted as active. */
export function brandStats(models: StatModel[], latest: Map<string, LatestPrice>): BrandStats {
  const byCat: Record<Category, number> = { Binek: 0, Ticari: 0, Motosiklet: 0 };
  const active = models.filter((m) => m.isActive);
  for (const m of active) {
    if ((CATEGORY_ORDER as readonly string[]).includes(m.vehicleCategory)) byCat[m.vehicleCategory as Category] += 1;
  }
  const trims = models.flatMap((m) => (m.isActive ? m.trims : m.trims.map((t) => ({ id: t.id, isActive: false }))));
  const pool = active.length ? active : models;
  return {
    ...trimPriceStats(trims, latest),
    totalModels: models.length,
    activeModels: active.length,
    byCat,
    motorcycleOnly: pool.length > 0 && pool.every((m) => m.vehicleCategory === 'Motosiklet'),
  };
}

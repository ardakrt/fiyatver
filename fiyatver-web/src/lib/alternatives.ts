import { unstable_cache } from 'next/cache';
import { getCarTrimSnapshot } from '@/lib/car-catalog-snapshot';

export interface BudgetIndexedModel {
  modelId: string;
  brandId: string;
  brandName: string;
  brandSlug: string;
  modelName: string;
  modelSlug: string;
  imageUrl: string | null;
  minPrice: number;
  primaryFuel: string | null;
  primaryGear: string | null;
}

export interface AlternativeModelItem {
  modelId: string;
  brandName: string;
  brandSlug: string;
  modelName: string;
  modelSlug: string;
  imageUrl: string | null;
  minPrice: number;
  primaryFuel: string | null;
  primaryGear: string | null;
  priceDiff: number;
  priceDiffPct: number;
}

const getBudgetModelIndex = unstable_cache(
  async (): Promise<BudgetIndexedModel[]> => {
    const trims = await getCarTrimSnapshot();
    const byModel = new Map<string, BudgetIndexedModel>();

    for (const t of trims) {
      const p = t.prices[0];
      if (!p || !p.amount || p.amount <= 0) continue;
      const eff =
        p.campaignAmount && p.campaignAmount > 0 && p.campaignAmount < p.amount
          ? p.campaignAmount
          : p.amount;
      const prev = byModel.get(t.model.id);
      if (!prev || eff < prev.minPrice) {
        byModel.set(t.model.id, {
          modelId: t.model.id,
          brandId: t.model.brandId,
          brandName: t.model.brand.name,
          brandSlug: t.model.brand.slug,
          modelName: t.model.name,
          modelSlug: t.model.slug,
          imageUrl: t.model.imageUrl,
          minPrice: eff,
          primaryFuel: t.fuel,
          primaryGear: t.gear,
        });
      }
    }
    return Array.from(byModel.values());
  },
  ['model-budget-index-v4'],
  { revalidate: 1800, tags: ['models', 'brands'] }
);

export async function getSimilarBudgetModels(
  modelId: string,
  brandId: string,
  targetPrice: number,
  limit = 6
): Promise<AlternativeModelItem[]> {
  if (!Number.isFinite(targetPrice) || targetPrice <= 0) return [];
  const index = await getBudgetModelIndex();

  const pickWithin = (band: number, rivalOnly: boolean) => {
    const low = targetPrice * (1 - band);
    const high = targetPrice * (1 + band);
    return index
      .filter((m) => {
        if (m.modelId === modelId) return false;
        if (rivalOnly && m.brandId === brandId) return false;
        return m.minPrice >= low && m.minPrice <= high;
      })
      .sort(
        (a, b) =>
          Math.abs(a.minPrice - targetPrice) - Math.abs(b.minPrice - targetPrice)
      );
  };

  const candidates = pickWithin(0.15, true);
  if (candidates.length < limit) {
    const widerRivals = pickWithin(0.22, true);
    const seen = new Set(candidates.map((c) => c.modelId));
    for (const m of widerRivals) {
      if (!seen.has(m.modelId)) {
        candidates.push(m);
        seen.add(m.modelId);
      }
    }
  }
  if (candidates.length < limit) {
    const sameBrand = pickWithin(0.18, false);
    const seen = new Set(candidates.map((c) => c.modelId));
    for (const m of sameBrand) {
      if (!seen.has(m.modelId)) {
        candidates.push(m);
        seen.add(m.modelId);
      }
    }
  }

  // Prefer distinct brands so the user sees diverse rivals
  const picked: BudgetIndexedModel[] = [];
  const brandUsed = new Set<string>();
  for (const c of candidates) {
    if (picked.length >= limit) break;
    if (!brandUsed.has(c.brandId)) {
      picked.push(c);
      brandUsed.add(c.brandId);
    }
  }
  if (picked.length < limit) {
    const pickedIds = new Set(picked.map((p) => p.modelId));
    for (const c of candidates) {
      if (picked.length >= limit) break;
      if (!pickedIds.has(c.modelId)) {
        picked.push(c);
        pickedIds.add(c.modelId);
      }
    }
  }

  return picked.map((m) => {
    const priceDiff = m.minPrice - targetPrice;
    return {
      modelId: m.modelId,
      brandName: m.brandName,
      brandSlug: m.brandSlug,
      modelName: m.modelName,
      modelSlug: m.modelSlug,
      imageUrl: m.imageUrl,
      minPrice: m.minPrice,
      primaryFuel: m.primaryFuel,
      primaryGear: m.primaryGear,
      priceDiff,
      priceDiffPct: Number(((priceDiff / targetPrice) * 100).toFixed(1)),
    };
  });
}

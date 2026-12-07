import { unstable_cache } from 'next/cache';
import { prisma } from '@/lib/prisma';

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
    const models = await prisma.model.findMany({
      where: { isActive: true, vehicleCategory: { not: 'Motosiklet' }, brand: { isActive: true } },
      select: {
        id: true,
        name: true,
        slug: true,
        imageUrl: true,
        brandId: true,
        brand: { select: { name: true, slug: true } },
        trims: {
          where: { isActive: true },
          select: {
            fuel: true,
            gear: true,
            prices: {
              orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
              take: 1,
              select: { amount: true, campaignAmount: true },
            },
          },
        },
      },
    });

    const out: BudgetIndexedModel[] = [];
    for (const m of models) {
      let bestPrice = Infinity;
      let primaryFuel: string | null = null;
      let primaryGear: string | null = null;
      for (const t of m.trims) {
        const p = t.prices[0];
        if (!p || !p.amount || p.amount <= 0) continue;
        const eff =
          p.campaignAmount && p.campaignAmount > 0 && p.campaignAmount < p.amount
            ? p.campaignAmount
            : p.amount;
        if (eff < bestPrice) {
          bestPrice = eff;
          primaryFuel = t.fuel;
          primaryGear = t.gear;
        }
      }
      if (Number.isFinite(bestPrice)) {
        out.push({
          modelId: m.id,
          brandId: m.brandId,
          brandName: m.brand.name,
          brandSlug: m.brand.slug,
          modelName: m.name,
          modelSlug: m.slug,
          imageUrl: m.imageUrl,
          minPrice: bestPrice,
          primaryFuel,
          primaryGear,
        });
      }
    }
    return out;
  },
  ['model-budget-index-v3'],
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

import { unstable_cache } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { isOtvExemptEligible2026 } from '@/lib/turkey-tax';

export interface MarketTopItem {
  rank: number;
  modelId: string;
  brandName: string;
  brandSlug: string;
  modelName: string;
  modelSlug: string;
  trimName: string;
  engine: string | null;
  fuel: string | null;
  gear: string | null;
  imageUrl: string | null;
  listPrice: number;
  campaignPrice: number | null;
  effectivePrice: number;
  savingsAmount: number;
  discountPct: number;
}

export interface MarketFuelStat {
  fuel: string;
  label: string;
  modelCount: number;
  trimCount: number;
  sharePct: number;
  avgPrice: number;
  minPrice: number;
  cheapestBrandSlug: string;
  cheapestModelSlug: string;
  cheapestLabel: string;
}

export interface MarketPriceBand {
  id: string;
  label: string;
  count: number;
  sharePct: number;
}

export interface MarketBrandRow {
  brandName: string;
  brandSlug: string;
  modelCount: number;
  trimCount: number;
  minPrice: number;
  avgPrice: number;
  maxPrice: number;
  campaignCount: number;
  evModelCount: number;
  cheapestModelName: string;
  cheapestModelSlug: string;
}

export interface MarketPriceChange {
  trimId: string;
  brandName: string;
  brandSlug: string;
  modelName: string;
  modelSlug: string;
  trimName: string;
  imageUrl: string | null;
  prevPrice: number;
  currentPrice: number;
  deltaAmount: number;
  deltaPct: number;
  date: string;
}

export interface MarketIndexData {
  summary: {
    brandCount: number;
    modelCount: number;
    trimCount: number;
    avgStartingPrice: number;
    medianStartingPrice: number;
    otvExemptModelCount: number;
    activeCampaignCount: number;
    evModelCount: number;
    cheapestModel: {
      brandName: string;
      brandSlug: string;
      modelName: string;
      modelSlug: string;
      trimName: string;
      price: number;
      imageUrl: string | null;
    } | null;
    mostExpensiveModel: {
      brandName: string;
      brandSlug: string;
      modelName: string;
      modelSlug: string;
      trimName: string;
      price: number;
      imageUrl: string | null;
    } | null;
    generatedAt: string;
  };
  fuelStats: MarketFuelStat[];
  priceBands: MarketPriceBand[];
  topLists: {
    cheapestAutomatic: MarketTopItem[];
    cheapestElectric: MarketTopItem[];
    cheapestHybrid: MarketTopItem[];
    topCampaigns: MarketTopItem[];
  };
  brandLeaderboard: MarketBrandRow[];
  recentChanges: MarketPriceChange[];
}

const FUEL_LABELS: Record<string, string> = {
  Benzin: 'Benzin',
  Hybrid: 'Hibrit',
  Elektrik: 'Elektrikli',
  Dizel: 'Dizel',
};

interface RawTrimEntry {
  trimId: string;
  trimName: string;
  engine: string | null;
  fuel: string | null;
  gear: string | null;
  modelId: string;
  modelName: string;
  modelSlug: string;
  imageUrl: string | null;
  brandId: string;
  brandName: string;
  brandSlug: string;
  listPrice: number;
  campaignPrice: number | null;
  effectivePrice: number;
  savingsAmount: number;
  discountPct: number;
}

function toTopList(entries: RawTrimEntry[], limit = 10): MarketTopItem[] {
  return entries.slice(0, limit).map((e, idx) => ({
    rank: idx + 1,
    modelId: e.modelId,
    brandName: e.brandName,
    brandSlug: e.brandSlug,
    modelName: e.modelName,
    modelSlug: e.modelSlug,
    trimName: e.trimName,
    engine: e.engine,
    fuel: e.fuel,
    gear: e.gear,
    imageUrl: e.imageUrl,
    listPrice: e.listPrice,
    campaignPrice: e.campaignPrice,
    effectivePrice: e.effectivePrice,
    savingsAmount: e.savingsAmount,
    discountPct: e.discountPct,
  }));
}

export const getMarketIndex = unstable_cache(
  async (): Promise<MarketIndexData> => {
    const trims = await prisma.trim.findMany({
      where: {
        isActive: true,
        model: {
          isActive: true,
          vehicleCategory: { not: 'Motosiklet' },
          brand: { isActive: true },
        },
      },
      select: {
        id: true,
        name: true,
        engine: true,
        fuel: true,
        gear: true,
        model: {
          select: {
            id: true,
            name: true,
            slug: true,
            imageUrl: true,
            brandId: true,
            brand: {
              select: { name: true, slug: true },
            },
          },
        },
        prices: {
          orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
          take: 2,
          select: {
            amount: true,
            campaignAmount: true,
            date: true,
          },
        },
      },
    });

    const cheapestByModel = new Map<string, RawTrimEntry>();
    const autoByModel = new Map<string, RawTrimEntry>();
    const evByModel = new Map<string, RawTrimEntry>();
    const hybridByModel = new Map<string, RawTrimEntry>();
    const bestCampaignByModel = new Map<string, RawTrimEntry>();

    const fuelModelMaps = new Map<string, Map<string, RawTrimEntry>>();
    const fuelTrimCounts = new Map<string, number>();

    const brandAcc = new Map<
      string,
      {
        brandName: string;
        brandSlug: string;
        trimCount: number;
        campaignCount: number;
        models: Map<string, RawTrimEntry>;
        evModels: Set<string>;
      }
    >();

    const recentChanges: MarketPriceChange[] = [];
    let activeCampaignCount = 0;
    let pricedTrimCount = 0;

    for (const t of trims) {
      const latest = t.prices[0];
      if (!latest || !latest.amount || latest.amount <= 0) continue;
      pricedTrimCount += 1;

      const listPrice = latest.amount;
      const campaignPrice =
        latest.campaignAmount && latest.campaignAmount > 0 && latest.campaignAmount < listPrice
          ? latest.campaignAmount
          : null;
      const effectivePrice = campaignPrice ?? listPrice;
      const savingsAmount = campaignPrice ? listPrice - campaignPrice : 0;
      const discountPct = campaignPrice ? (savingsAmount / listPrice) * 100 : 0;

      if (campaignPrice) activeCampaignCount += 1;

      const entry: RawTrimEntry = {
        trimId: t.id,
        trimName: t.name,
        engine: t.engine,
        fuel: t.fuel,
        gear: t.gear,
        modelId: t.model.id,
        modelName: t.model.name,
        modelSlug: t.model.slug,
        imageUrl: t.model.imageUrl,
        brandId: t.model.brandId,
        brandName: t.model.brand.name,
        brandSlug: t.model.brand.slug,
        listPrice,
        campaignPrice,
        effectivePrice,
        savingsAmount,
        discountPct,
      };

      const prevModelEntry = cheapestByModel.get(t.model.id);
      if (!prevModelEntry || effectivePrice < prevModelEntry.effectivePrice) {
        cheapestByModel.set(t.model.id, entry);
      }

      if (t.gear === 'Otomatik') {
        const cur = autoByModel.get(t.model.id);
        if (!cur || effectivePrice < cur.effectivePrice) {
          autoByModel.set(t.model.id, entry);
        }
      }

      if (t.fuel === 'Elektrik') {
        const cur = evByModel.get(t.model.id);
        if (!cur || effectivePrice < cur.effectivePrice) {
          evByModel.set(t.model.id, entry);
        }
      }

      if (t.fuel === 'Hybrid') {
        const cur = hybridByModel.get(t.model.id);
        if (!cur || effectivePrice < cur.effectivePrice) {
          hybridByModel.set(t.model.id, entry);
        }
      }

      if (savingsAmount > 0) {
        const cur = bestCampaignByModel.get(t.model.id);
        if (
          !cur ||
          savingsAmount > cur.savingsAmount ||
          (savingsAmount === cur.savingsAmount && discountPct > cur.discountPct)
        ) {
          bestCampaignByModel.set(t.model.id, entry);
        }
      }

      if (t.fuel) {
        fuelTrimCounts.set(t.fuel, (fuelTrimCounts.get(t.fuel) ?? 0) + 1);
        let fMap = fuelModelMaps.get(t.fuel);
        if (!fMap) {
          fMap = new Map<string, RawTrimEntry>();
          fuelModelMaps.set(t.fuel, fMap);
        }
        const cur = fMap.get(t.model.id);
        if (!cur || effectivePrice < cur.effectivePrice) {
          fMap.set(t.model.id, entry);
        }
      }

      let bAcc = brandAcc.get(t.model.brandId);
      if (!bAcc) {
        bAcc = {
          brandName: t.model.brand.name,
          brandSlug: t.model.brand.slug,
          trimCount: 0,
          campaignCount: 0,
          models: new Map<string, RawTrimEntry>(),
          evModels: new Set<string>(),
        };
        brandAcc.set(t.model.brandId, bAcc);
      }
      bAcc.trimCount += 1;
      if (campaignPrice) bAcc.campaignCount += 1;
      if (t.fuel === 'Elektrik') bAcc.evModels.add(t.model.id);
      const curBrandModel = bAcc.models.get(t.model.id);
      if (!curBrandModel || effectivePrice < curBrandModel.effectivePrice) {
        bAcc.models.set(t.model.id, entry);
      }

      const prevPriceRow = t.prices[1];
      if (prevPriceRow && prevPriceRow.amount > 0) {
        const prevEff =
          prevPriceRow.campaignAmount &&
          prevPriceRow.campaignAmount > 0 &&
          prevPriceRow.campaignAmount < prevPriceRow.amount
            ? prevPriceRow.campaignAmount
            : prevPriceRow.amount;
        const deltaAmount = effectivePrice - prevEff;
        if (Math.abs(deltaAmount) >= 5000) {
          recentChanges.push({
            trimId: t.id,
            brandName: t.model.brand.name,
            brandSlug: t.model.brand.slug,
            modelName: t.model.name,
            modelSlug: t.model.slug,
            trimName: t.name,
            imageUrl: t.model.imageUrl,
            prevPrice: prevEff,
            currentPrice: effectivePrice,
            deltaAmount,
            deltaPct: (deltaAmount / prevEff) * 100,
            date: latest.date.toISOString(),
          });
        }
      }
    }

    const allModelsSorted = Array.from(cheapestByModel.values()).sort(
      (a, b) => a.effectivePrice - b.effectivePrice
    );
    const modelCount = allModelsSorted.length;

    const avgStartingPrice =
      modelCount > 0
        ? Math.round(allModelsSorted.reduce((s, m) => s + m.effectivePrice, 0) / modelCount)
        : 0;

    const medianStartingPrice =
      modelCount > 0
        ? modelCount % 2 === 1
          ? allModelsSorted[Math.floor(modelCount / 2)].effectivePrice
          : Math.round(
              (allModelsSorted[modelCount / 2 - 1].effectivePrice +
                allModelsSorted[modelCount / 2].effectivePrice) /
                2
            )
        : 0;

    const otvExemptModelCount = allModelsSorted.filter((m) =>
      isOtvExemptEligible2026(m.effectivePrice, m.brandSlug, m.modelSlug)
    ).length;

    const cheapestRaw = allModelsSorted[0] ?? null;
    const mostExpensiveRaw = allModelsSorted[modelCount - 1] ?? null;

    // Fuel stats
    const totalFuelModelSlots = Array.from(fuelModelMaps.values()).reduce(
      (sum, map) => sum + map.size,
      0
    );
    const fuelStats: MarketFuelStat[] = Array.from(fuelModelMaps.entries())
      .map(([fuel, mMap]) => {
        const list = Array.from(mMap.values()).sort((a, b) => a.effectivePrice - b.effectivePrice);
        const avg =
          list.length > 0
            ? Math.round(list.reduce((s, x) => s + x.effectivePrice, 0) / list.length)
            : 0;
        const minEntry = list[0];
        return {
          fuel,
          label: FUEL_LABELS[fuel] ?? fuel,
          modelCount: list.length,
          trimCount: fuelTrimCounts.get(fuel) ?? 0,
          sharePct:
            totalFuelModelSlots > 0
              ? Number(((list.length / totalFuelModelSlots) * 100).toFixed(1))
              : 0,
          avgPrice: avg,
          minPrice: minEntry?.effectivePrice ?? 0,
          cheapestBrandSlug: minEntry?.brandSlug ?? '',
          cheapestModelSlug: minEntry?.modelSlug ?? '',
          cheapestLabel: minEntry ? `${minEntry.brandName} ${minEntry.modelName}` : '—',
        };
      })
      .sort((a, b) => b.modelCount - a.modelCount);

    // Price bands (starting prices across active models)
    const bandDefs: Array<{ id: string; label: string; min: number; max: number }> = [
      { id: 'u15', label: '1,5 Milyon ₺ Altı', min: 0, max: 1_500_000 },
      { id: '15-20', label: '1,5 – 2,0 Milyon ₺', min: 1_500_000, max: 2_000_000 },
      { id: '20-30', label: '2,0 – 3,0 Milyon ₺', min: 2_000_000, max: 3_000_000 },
      { id: '30-50', label: '3,0 – 5,0 Milyon ₺', min: 3_000_000, max: 5_000_000 },
      { id: '50p', label: '5,0 Milyon ₺ Üzeri', min: 5_000_000, max: Number.POSITIVE_INFINITY },
    ];
    const priceBands: MarketPriceBand[] = bandDefs.map((b) => {
      const count = allModelsSorted.filter(
        (m) => m.effectivePrice >= b.min && m.effectivePrice < b.max
      ).length;
      return {
        id: b.id,
        label: b.label,
        count,
        sharePct: modelCount > 0 ? Number(((count / modelCount) * 100).toFixed(1)) : 0,
      };
    });

    // Top 10 lists
    const cheapestAutomatic = toTopList(
      Array.from(autoByModel.values()).sort((a, b) => a.effectivePrice - b.effectivePrice)
    );
    const cheapestElectric = toTopList(
      Array.from(evByModel.values()).sort((a, b) => a.effectivePrice - b.effectivePrice)
    );
    const cheapestHybrid = toTopList(
      Array.from(hybridByModel.values()).sort((a, b) => a.effectivePrice - b.effectivePrice)
    );
    const topCampaigns = toTopList(
      Array.from(bestCampaignByModel.values()).sort(
        (a, b) => b.savingsAmount - a.savingsAmount || b.discountPct - a.discountPct
      )
    );

    // Brand leaderboard
    const brandLeaderboard: MarketBrandRow[] = Array.from(brandAcc.values())
      .map((b) => {
        const models = Array.from(b.models.values()).sort(
          (a, c) => a.effectivePrice - c.effectivePrice
        );
        const minEntry = models[0];
        const maxEntry = models[models.length - 1];
        const avgPrice =
          models.length > 0
            ? Math.round(models.reduce((s, m) => s + m.effectivePrice, 0) / models.length)
            : 0;
        return {
          brandName: b.brandName,
          brandSlug: b.brandSlug,
          modelCount: models.length,
          trimCount: b.trimCount,
          minPrice: minEntry?.effectivePrice ?? 0,
          avgPrice,
          maxPrice: maxEntry?.effectivePrice ?? 0,
          campaignCount: b.campaignCount,
          evModelCount: b.evModels.size,
          cheapestModelName: minEntry?.modelName ?? '',
          cheapestModelSlug: minEntry?.modelSlug ?? '',
        };
      })
      .sort((a, b) => a.minPrice - b.minPrice);

    recentChanges.sort(
      (a, b) =>
        new Date(b.date).getTime() - new Date(a.date).getTime() ||
        Math.abs(b.deltaPct) - Math.abs(a.deltaPct)
    );

    return {
      summary: {
        brandCount: brandLeaderboard.length,
        modelCount,
        trimCount: pricedTrimCount,
        avgStartingPrice,
        medianStartingPrice,
        otvExemptModelCount,
        activeCampaignCount,
        evModelCount: evByModel.size,
        cheapestModel: cheapestRaw
          ? {
              brandName: cheapestRaw.brandName,
              brandSlug: cheapestRaw.brandSlug,
              modelName: cheapestRaw.modelName,
              modelSlug: cheapestRaw.modelSlug,
              trimName: cheapestRaw.trimName,
              price: cheapestRaw.effectivePrice,
              imageUrl: cheapestRaw.imageUrl,
            }
          : null,
        mostExpensiveModel: mostExpensiveRaw
          ? {
              brandName: mostExpensiveRaw.brandName,
              brandSlug: mostExpensiveRaw.brandSlug,
              modelName: mostExpensiveRaw.modelName,
              modelSlug: mostExpensiveRaw.modelSlug,
              trimName: mostExpensiveRaw.trimName,
              price: mostExpensiveRaw.effectivePrice,
              imageUrl: mostExpensiveRaw.imageUrl,
            }
          : null,
        generatedAt: new Date().toISOString(),
      },
      fuelStats,
      priceBands,
      topLists: {
        cheapestAutomatic,
        cheapestElectric,
        cheapestHybrid,
        topCampaigns,
      },
      brandLeaderboard,
      recentChanges: recentChanges.slice(0, 12),
    };
  },
  ['market-index-v5'],
  { revalidate: 1800, tags: ['models', 'brands', 'deals'] }
);

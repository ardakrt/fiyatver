import { unstable_cache } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { isOtvExemptEligible2026 } from '@/lib/turkey-tax';

export interface DealItem {
  trimId: string;
  trimName: string;
  engine: string | null;
  fuel: string | null;
  gear: string | null;
  modelId: string;
  modelName: string;
  modelSlug: string;
  imageUrl: string | null;
  brandName: string;
  brandSlug: string;
  listPrice: number;
  campaignPrice: number | null;
  effectivePrice: number;
  savingsAmount: number;
  discountPct: number;
  prevPrice: number | null;
  priceDropAmount: number;
  priceDropPct: number;
  otvExemptEligible: boolean;
  updatedAt: string;
}

export interface DealsOverview {
  campaigns: DealItem[];
  priceDrops: DealItem[];
  otvExemptPicks: DealItem[];
  budgetPicks: DealItem[];
  stats: {
    campaignCount: number;
    maxSavingsAmount: number;
    maxDiscountPct: number;
    otvExemptModelCount: number;
    cheapestZeroKmPrice: number | null;
  };
}

export const getDealsOverview = unstable_cache(
  async (): Promise<DealsOverview> => {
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

    const campaigns: DealItem[] = [];
    const priceDrops: DealItem[] = [];
    const cheapestByModel = new Map<string, DealItem>();

    for (const t of trims) {
      const latest = t.prices[0];
      if (!latest || !latest.amount || latest.amount <= 0) continue;

      const listPrice = latest.amount;
      const campaignPrice =
        latest.campaignAmount && latest.campaignAmount > 0 && latest.campaignAmount < listPrice
          ? latest.campaignAmount
          : null;
      const effectivePrice = campaignPrice ?? listPrice;

      const savingsAmount = campaignPrice ? listPrice - campaignPrice : 0;
      const discountPct = campaignPrice && listPrice > 0 ? (savingsAmount / listPrice) * 100 : 0;

      const prev = t.prices[1];
      const prevEffective = prev ? prev.campaignAmount ?? prev.amount : null;
      const priceDropAmount =
        prevEffective && prevEffective > effectivePrice ? prevEffective - effectivePrice : 0;
      const priceDropPct =
        prevEffective && prevEffective > effectivePrice
          ? (priceDropAmount / prevEffective) * 100
          : 0;

      const item: DealItem = {
        trimId: t.id,
        trimName: t.name,
        engine: t.engine,
        fuel: t.fuel,
        gear: t.gear,
        modelId: t.model.id,
        modelName: t.model.name,
        modelSlug: t.model.slug,
        imageUrl: t.model.imageUrl,
        brandName: t.model.brand.name,
        brandSlug: t.model.brand.slug,
        listPrice,
        campaignPrice,
        effectivePrice,
        savingsAmount,
        discountPct,
        prevPrice: prevEffective,
        priceDropAmount,
        priceDropPct,
        otvExemptEligible: isOtvExemptEligible2026(
          effectivePrice,
          t.model.brand.slug,
          t.model.slug
        ),
        updatedAt: latest.date.toISOString(),
      };

      if (campaignPrice) {
        campaigns.push(item);
      }

      if (priceDropAmount >= 5000) {
        priceDrops.push(item);
      }

      const existingModel = cheapestByModel.get(t.model.id);
      if (!existingModel || item.effectivePrice < existingModel.effectivePrice) {
        cheapestByModel.set(t.model.id, item);
      }
    }

    campaigns.sort((a, b) => b.savingsAmount - a.savingsAmount || b.discountPct - a.discountPct);
    priceDrops.sort((a, b) => b.priceDropPct - a.priceDropPct || b.priceDropAmount - a.priceDropAmount);

    const allCheapestModels = Array.from(cheapestByModel.values()).sort(
      (a, b) => a.effectivePrice - b.effectivePrice
    );

    const budgetPicks = allCheapestModels.slice(0, 24);
    const otvExemptPicks = allCheapestModels.filter((m) => m.otvExemptEligible);

    const maxSavingsAmount = campaigns.length > 0 ? campaigns[0].savingsAmount : 0;
    const maxDiscountPct =
      campaigns.length > 0 ? Math.max(...campaigns.map((c) => c.discountPct)) : 0;

    return {
      campaigns,
      priceDrops,
      otvExemptPicks,
      budgetPicks,
      stats: {
        campaignCount: campaigns.length,
        maxSavingsAmount,
        maxDiscountPct,
        otvExemptModelCount: otvExemptPicks.length,
        cheapestZeroKmPrice: allCheapestModels[0]?.effectivePrice ?? null,
      },
    };
  },
  ['deals-overview-v5'],
  { revalidate: 1800, tags: ['deals', 'models'] }
);

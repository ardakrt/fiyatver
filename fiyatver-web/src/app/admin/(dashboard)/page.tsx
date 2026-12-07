import { prisma } from '@/lib/prisma';
import { getRecentActivities } from '@/lib/activity-log';
import { requireAdminPage } from '@/lib/admin-guard';
import DashboardClient, {
  type AdminOverviewData,
  type CampaignSpotlightItem,
  type PopularModelItem,
  type PriceMovementItem,
} from './DashboardClient';

async function getOverviewData(): Promise<AdminOverviewData> {
  const [
    brandCount,
    models,
    trimsWithPrices,
    priceCount,
    optionCount,
    userCount,
    favoriteCount,
    activeAlertCount,
    latestPriceRow,
  ] = await Promise.all([
    prisma.brand.count({ where: { isActive: true } }),
    prisma.model.findMany({
      where: { isActive: true, brand: { isActive: true } },
      select: {
        id: true,
        name: true,
        slug: true,
        imageUrl: true,
        vehicleCategory: true,
        bodyType: true,
        brand: { select: { name: true, slug: true } },
        _count: {
          select: {
            favorites: true,
            priceAlerts: { where: { isActive: true } },
            trims: { where: { isActive: true } },
          },
        },
      },
    }),
    prisma.trim.findMany({
      where: { isActive: true, model: { isActive: true, brand: { isActive: true } } },
      select: {
        id: true,
        name: true,
        fuel: true,
        gear: true,
        modelId: true,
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
    }),
    prisma.price.count({ where: { trim: { isActive: true } } }),
    prisma.option.count({
      where: { isActive: true, model: { isActive: true, brand: { isActive: true } } },
    }),
    prisma.profile.count(),
    prisma.favorite.count(),
    prisma.priceAlert.count({ where: { isActive: true } }),
    prisma.price.findFirst({
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      select: { date: true },
    }),
  ]);

  const modelById = new Map(models.map((m) => [m.id, m]));

  let binekCount = 0;
  let ticariCount = 0;
  let motoCount = 0;
  let missingImageCount = 0;
  let missingBodyTypeCount = 0;
  const bodyCounts = new Map<string, number>();

  for (const m of models) {
    if (m.vehicleCategory === 'Ticari') ticariCount++;
    else if (m.vehicleCategory === 'Motosiklet') motoCount++;
    else binekCount++;

    if (!m.imageUrl || m.imageUrl.trim() === '') missingImageCount++;
    if (!m.bodyType) missingBodyTypeCount++;
    else bodyCounts.set(m.bodyType, (bodyCounts.get(m.bodyType) ?? 0) + 1);
  }

  const fuelCounts: Record<string, number> = {
    Benzin: 0,
    Hybrid: 0,
    Elektrik: 0,
    Dizel: 0,
  };

  let unpricedTrimCount = 0;
  const binekEffectivePrices: number[] = [];
  let cheapestBinek: AdminOverviewData['cheapestBinek'] = null;

  const campaigns: CampaignSpotlightItem[] = [];
  const movements: PriceMovementItem[] = [];

  for (const t of trimsWithPrices) {
    const model = modelById.get(t.modelId);
    if (!model) continue;

    if (t.fuel && t.fuel in fuelCounts) {
      fuelCounts[t.fuel] += 1;
    }

    const latest = t.prices[0];
    const prev = t.prices[1];

    if (!latest || latest.amount <= 0) {
      unpricedTrimCount++;
      continue;
    }

    const hasCampaign =
      latest.campaignAmount !== null &&
      latest.campaignAmount > 0 &&
      latest.campaignAmount < latest.amount;

    const effectiveLatest = hasCampaign && latest.campaignAmount ? latest.campaignAmount : latest.amount;

    if (model.vehicleCategory === 'Binek' && effectiveLatest > 100_000) {
      binekEffectivePrices.push(effectiveLatest);
      if (!cheapestBinek || effectiveLatest < cheapestBinek.price) {
        cheapestBinek = {
          brandName: model.brand.name,
          modelName: model.name,
          trimName: t.name,
          price: effectiveLatest,
          href: `/fiyatlar/${model.brand.slug}/${model.slug}`,
        };
      }
    }

    if (hasCampaign && latest.campaignAmount) {
      const discountTl = latest.amount - latest.campaignAmount;
      const discountPct = (discountTl / latest.amount) * 100;
      if (discountPct >= 0.5 && discountPct <= 45) {
        campaigns.push({
          trimId: t.id,
          brandName: model.brand.name,
          brandSlug: model.brand.slug,
          modelName: model.name,
          modelSlug: model.slug,
          trimName: t.name,
          imageUrl: model.imageUrl,
          vehicleCategory: model.vehicleCategory,
          listPrice: latest.amount,
          campaignPrice: latest.campaignAmount,
          discountTl,
          discountPct: Math.round(discountPct * 10) / 10,
        });
      }
    }

    if (prev && prev.amount > 0) {
      const prevEffective =
        prev.campaignAmount && prev.campaignAmount > 0 && prev.campaignAmount < prev.amount
          ? prev.campaignAmount
          : prev.amount;
      const deltaTl = effectiveLatest - prevEffective;
      const absPct = Math.abs(deltaTl / prevEffective) * 100;
      if (Math.abs(deltaTl) >= 1_000 && absPct <= 50) {
        movements.push({
          trimId: t.id,
          brandName: model.brand.name,
          brandSlug: model.brand.slug,
          modelName: model.name,
          modelSlug: model.slug,
          trimName: t.name,
          imageUrl: model.imageUrl,
          vehicleCategory: model.vehicleCategory,
          prevPrice: prevEffective,
          newPrice: effectiveLatest,
          deltaTl,
          deltaPct: Math.round((deltaTl / prevEffective) * 1000) / 10,
          dateIso: latest.date.toISOString(),
        });
      }
    }
  }

  binekEffectivePrices.sort((a, b) => a - b);
  const medianBinekPrice =
    binekEffectivePrices.length > 0
      ? binekEffectivePrices[Math.floor(binekEffectivePrices.length / 2)]
      : null;

  campaigns.sort((a, b) => b.discountTl - a.discountTl);
  const avgDiscountTl =
    campaigns.length > 0
      ? Math.round(campaigns.reduce((s, c) => s + c.discountTl, 0) / campaigns.length)
      : 0;

  movements.sort((a, b) => {
    const timeDiff = new Date(b.dateIso).getTime() - new Date(a.dateIso).getTime();
    if (timeDiff !== 0) return timeDiff;
    return Math.abs(b.deltaTl) - Math.abs(a.deltaTl);
  });

  // Deduplicate campaigns by model so the spotlight showcases diverse vehicles
  const seenCampaignModels = new Set<string>();
  const diverseCampaigns: CampaignSpotlightItem[] = [];
  for (const c of campaigns) {
    const key = `${c.brandSlug}/${c.modelSlug}`;
    if (seenCampaignModels.has(key)) continue;
    seenCampaignModels.add(key);
    diverseCampaigns.push(c);
    if (diverseCampaigns.length >= 6) break;
  }

  const seenMovementModels = new Set<string>();
  const diverseMovements: PriceMovementItem[] = [];
  for (const mv of movements) {
    const key = `${mv.brandSlug}/${mv.modelSlug}`;
    if (seenMovementModels.has(key)) continue;
    seenMovementModels.add(key);
    diverseMovements.push(mv);
    if (diverseMovements.length >= 6) break;
  }

  const bodyBreakdown = Array.from(bodyCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([bodyType, count]) => ({ bodyType, count }));

  const trackedModels: PopularModelItem[] = models
    .map((m) => ({
      id: m.id,
      brandName: m.brand.name,
      brandSlug: m.brand.slug,
      modelName: m.name,
      modelSlug: m.slug,
      imageUrl: m.imageUrl,
      favorites: m._count.favorites,
      alerts: m._count.priceAlerts,
      trims: m._count.trims,
    }))
    .sort((a, b) => b.favorites + b.alerts - (a.favorites + a.alerts) || b.trims - a.trims)
    .slice(0, 5);

  return {
    brandCount,
    modelCount: models.length,
    binekCount,
    ticariCount,
    motoCount,
    trimCount: trimsWithPrices.length,
    campaignTrimCount: campaigns.length,
    avgDiscountTl,
    priceCount,
    optionCount,
    userCount,
    favoriteCount,
    activeAlertCount,
    missingImageCount,
    missingBodyTypeCount,
    unpricedTrimCount,
    medianBinekPrice,
    cheapestBinek,
    lastPriceSyncIso: latestPriceRow?.date ? latestPriceRow.date.toISOString() : null,
    fuelCounts,
    bodyBreakdown,
    topCampaigns: diverseCampaigns,
    recentMovements: diverseMovements,
    popularModels: trackedModels,
  };
}

export default async function AdminDashboard() {
  await requireAdminPage();
  const [data, activities] = await Promise.all([getOverviewData(), getRecentActivities(10)]);
  const serialized = activities.map((a) => ({
    ...a,
    createdAt: a.createdAt.toISOString(),
  }));
  return <DashboardClient data={data} activities={serialized} />;
}

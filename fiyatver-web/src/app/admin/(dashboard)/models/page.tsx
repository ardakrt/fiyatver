import { Suspense } from 'react';
import { prisma } from '@/lib/prisma';
import { requireAdminPage } from '@/lib/admin-guard';
import ModelsClient, { type AdminModelItem } from './ModelsClient';

async function getModels(): Promise<AdminModelItem[]> {
  const [models, latestPrices] = await Promise.all([
    prisma.model.findMany({
      where: { isActive: true, brand: { isActive: true } },
      orderBy: [{ brand: { name: 'asc' } }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        slug: true,
        imageUrl: true,
        vehicleCategory: true,
        bodyType: true,
        trunkVolumeL: true,
        createdAt: true,
        brand: { select: { name: true, slug: true } },
        trims: {
          where: { isActive: true },
          select: { fuel: true, gear: true },
        },
        _count: {
          select: {
            trims: { where: { isActive: true } },
            options: { where: { isActive: true } },
            favorites: true,
            priceAlerts: { where: { isActive: true } },
          },
        },
      },
    }),
    prisma.price.findMany({
      where: { trim: { isActive: true, model: { isActive: true, brand: { isActive: true } } } },
      distinct: ['trimId'],
      orderBy: [{ trimId: 'asc' }, { date: 'desc' }],
      select: {
        amount: true,
        campaignAmount: true,
        trim: { select: { modelId: true } },
      },
    }),
  ]);

  const aggByModel = new Map<
    string,
    { minPrice: number | null; maxPrice: number | null; campaignCount: number; maxDiscountPct: number }
  >();

  for (const p of latestPrices) {
    const modelId = p.trim.modelId;
    const cur = aggByModel.get(modelId) ?? {
      minPrice: null,
      maxPrice: null,
      campaignCount: 0,
      maxDiscountPct: 0,
    };

    const hasCampaign =
      p.campaignAmount !== null && p.campaignAmount > 0 && p.campaignAmount < p.amount;
    const effective = hasCampaign && p.campaignAmount ? p.campaignAmount : p.amount;

    if (effective > 0) {
      if (cur.minPrice === null || effective < cur.minPrice) cur.minPrice = effective;
      if (cur.maxPrice === null || effective > cur.maxPrice) cur.maxPrice = effective;
    }
    if (hasCampaign && p.campaignAmount) {
      cur.campaignCount += 1;
      const pct = Math.round(((p.amount - p.campaignAmount) / p.amount) * 1000) / 10;
      if (pct > cur.maxDiscountPct) cur.maxDiscountPct = pct;
    }

    aggByModel.set(modelId, cur);
  }

  return models.map((m) => {
    const fuels = Array.from(
      new Set(
        m.trims
          .map((t): string | null => (t.fuel === 'Hybrid' ? 'Hibrit' : t.fuel))
          .filter((f): f is string => Boolean(f))
      )
    );
    const agg = aggByModel.get(m.id);

    return {
      id: m.id,
      name: m.name,
      slug: m.slug,
      imageUrl: m.imageUrl,
      vehicleCategory: m.vehicleCategory,
      bodyType: m.bodyType,
      trunkVolumeL: m.trunkVolumeL,
      createdAt: m.createdAt.toISOString(),
      brand: m.brand,
      fuels,
      trimCount: m._count.trims,
      optionCount: m._count.options,
      favoriteCount: m._count.favorites,
      alertCount: m._count.priceAlerts,
      minPrice: agg?.minPrice ?? null,
      maxPrice: agg?.maxPrice ?? null,
      campaignCount: agg?.campaignCount ?? 0,
      maxDiscountPct: agg?.maxDiscountPct ?? 0,
    };
  });
}

export default async function AdminModelsPage() {
  await requireAdminPage();
  const models = await getModels();
  return (
    <Suspense fallback={<div style={{ minHeight: '40vh' }} />}>
      <ModelsClient models={models} />
    </Suspense>
  );
}

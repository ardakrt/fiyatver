import { prisma } from '@/lib/prisma';
import { requireAdminPage } from '@/lib/admin-guard';
import BrandsClient, { type AdminBrandItem } from './BrandsClient';

async function getBrandsWithDetails(): Promise<AdminBrandItem[]> {
  const [brands, latestTrimPrices] = await Promise.all([
    prisma.brand.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        slug: true,
        createdAt: true,
        models: {
          where: { isActive: true },
          select: {
            id: true,
            imageUrl: true,
            vehicleCategory: true,
            _count: {
              select: {
                trims: { where: { isActive: true } },
                options: { where: { isActive: true } },
              },
            },
          },
        },
      },
    }),
    prisma.price.findMany({
      where: {
        trim: { isActive: true, model: { isActive: true, brand: { isActive: true } } },
      },
      distinct: ['trimId'],
      orderBy: [{ trimId: 'asc' }, { date: 'desc' }],
      select: {
        amount: true,
        campaignAmount: true,
        date: true,
        trim: {
          select: {
            model: { select: { brandId: true } },
          },
        },
      },
    }),
  ]);

  const priceAggByBrand = new Map<
    string,
    { minPrice: number | null; maxPrice: number | null; campaignCount: number; lastDate: Date | null }
  >();

  for (const row of latestTrimPrices) {
    const brandId = row.trim.model.brandId;
    const cur = priceAggByBrand.get(brandId) ?? {
      minPrice: null,
      maxPrice: null,
      campaignCount: 0,
      lastDate: null,
    };

    const hasCampaign =
      row.campaignAmount !== null && row.campaignAmount > 0 && row.campaignAmount < row.amount;
    const effective = hasCampaign && row.campaignAmount ? row.campaignAmount : row.amount;

    if (effective > 0) {
      if (cur.minPrice === null || effective < cur.minPrice) cur.minPrice = effective;
      if (cur.maxPrice === null || effective > cur.maxPrice) cur.maxPrice = effective;
    }
    if (hasCampaign) cur.campaignCount += 1;
    if (!cur.lastDate || row.date > cur.lastDate) cur.lastDate = row.date;

    priceAggByBrand.set(brandId, cur);
  }

  return brands.map((b) => {
    let binekCount = 0;
    let ticariCount = 0;
    let motoCount = 0;
    let trimCount = 0;
    let optionCount = 0;
    let missingImageCount = 0;

    for (const m of b.models) {
      if (m.vehicleCategory === 'Ticari') ticariCount++;
      else if (m.vehicleCategory === 'Motosiklet') motoCount++;
      else binekCount++;

      trimCount += m._count.trims;
      optionCount += m._count.options;
      if (!m.imageUrl || m.imageUrl.trim() === '') missingImageCount++;
    }

    const pAgg = priceAggByBrand.get(b.id);

    return {
      id: b.id,
      name: b.name,
      slug: b.slug,
      createdAt: b.createdAt.toISOString(),
      modelCount: b.models.length,
      binekCount,
      ticariCount,
      motoCount,
      trimCount,
      optionCount,
      missingImageCount,
      campaignCount: pAgg?.campaignCount ?? 0,
      minPrice: pAgg?.minPrice ?? null,
      maxPrice: pAgg?.maxPrice ?? null,
      lastSyncIso: pAgg?.lastDate ? pAgg.lastDate.toISOString() : null,
    };
  });
}

export default async function AdminBrandsPage() {
  await requireAdminPage();
  const brands = await getBrandsWithDetails();
  return <BrandsClient brands={brands} />;
}

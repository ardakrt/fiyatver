import { prisma } from '@/lib/prisma';
import { requireAdminPage } from '@/lib/admin-guard';
import HealthClient, { type BrandAuditItem, type CatalogAuditData } from './HealthClient';

async function getCatalogAuditData(): Promise<CatalogAuditData> {
  const brands = await prisma.brand.findMany({
    where: { isActive: true },
    orderBy: { name: 'asc' },
    select: {
      id: true,
      name: true,
      slug: true,
      models: {
        where: { isActive: true },
        select: {
          id: true,
          name: true,
          slug: true,
          imageUrl: true,
          bodyType: true,
          vehicleCategory: true,
          _count: {
            select: { options: { where: { isActive: true } } },
          },
          trims: {
            where: { isActive: true },
            select: {
              prices: {
                orderBy: { date: 'desc' },
                take: 1,
                select: { amount: true, campaignAmount: true, date: true },
              },
            },
          },
        },
      },
    },
  });

  const nowMs = Date.now();
  let totalMissingImages = 0;
  let staleBrands = 0;

  const brandItems: BrandAuditItem[] = brands.map((brand) => {
    const modelCount = brand.models.length;
    let trimCount = 0;
    let optionCount = 0;
    let campaignCount = 0;
    let latestDate: Date | null = null;

    const missingPhotoModels: Array<{ id: string; name: string }> = [];
    const unpricedModels: Array<{ id: string; name: string }> = [];

    for (const m of brand.models) {
      trimCount += m.trims.length;
      optionCount += m._count.options;

      if (!m.imageUrl || m.imageUrl.trim() === '') {
        missingPhotoModels.push({ id: m.id, name: m.name });
      }

      let modelHasPrice = false;
      for (const t of m.trims) {
        const p = t.prices[0];
        if (p && p.amount > 0) {
          modelHasPrice = true;
          if (p.campaignAmount && p.campaignAmount > 0 && p.campaignAmount < p.amount) {
            campaignCount++;
          }
          if (!latestDate || p.date > latestDate) {
            latestDate = p.date;
          }
        }
      }

      if (!modelHasPrice) {
        unpricedModels.push({ id: m.id, name: m.name });
      }
    }

    totalMissingImages += missingPhotoModels.length;

    const daysSinceSync = latestDate
      ? Math.floor((nowMs - latestDate.getTime()) / (1000 * 60 * 60 * 24))
      : null;

    if (daysSinceSync !== null && daysSinceSync > 7) {
      staleBrands++;
    }

    const issues: string[] = [];
    if (modelCount === 0) issues.push('Aktif model tanımlı değil');
    if (trimCount === 0) issues.push('Donanım paketi yok');
    if (unpricedModels.length > 0) issues.push(`${unpricedModels.length} modelde fiyat yok`);
    if (missingPhotoModels.length > 0) issues.push(`${missingPhotoModels.length} modelde fotoğraf eksik`);
    if (daysSinceSync !== null && daysSinceSync > 10) {
      issues.push(`${daysSinceSync} gündür fiyat güncellenmedi`);
    }

    const status: 'ok' | 'warning' | 'error' =
      modelCount === 0 || trimCount === 0
        ? 'error'
        : issues.length > 0
          ? 'warning'
          : 'ok';

    return {
      id: brand.id,
      name: brand.name,
      slug: brand.slug,
      modelCount,
      trimCount,
      optionCount,
      campaignCount,
      latestPriceDate: latestDate ? latestDate.toISOString() : null,
      daysSinceSync,
      status,
      issues,
      missingPhotoModels,
      unpricedModels,
    };
  });

  return {
    totalBrands: brandItems.length,
    totalModels: brandItems.reduce((s, b) => s + b.modelCount, 0),
    totalTrims: brandItems.reduce((s, b) => s + b.trimCount, 0),
    okCount: brandItems.filter((b) => b.status === 'ok').length,
    warnCount: brandItems.filter((b) => b.status === 'warning').length,
    errCount: brandItems.filter((b) => b.status === 'error').length,
    totalMissingImages,
    staleBrands,
    brands: brandItems,
  };
}

export default async function HealthPage() {
  await requireAdminPage();
  const data = await getCatalogAuditData();
  return <HealthClient data={data} />;
}

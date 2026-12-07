import { prisma } from '@/lib/prisma';
import { requireAdminPage } from '@/lib/admin-guard';
import HealthClient from './HealthClient';

async function getHealthData() {
  const brands = await prisma.brand.findMany({
    where: { isActive: true },
    select: {
      name: true,
      slug: true,
      models: {
        where: { isActive: true },
        select: {
          trims: {
            where: { isActive: true },
            select: {
              prices: {
                orderBy: { date: 'desc' },
                take: 1,
                select: { amount: true, date: true },
              },
            },
          },
        },
      },
    },
    orderBy: { name: 'asc' },
  });

  const brandHealth = brands.map((brand) => {
    const modelCount = brand.models.length;
    const trimCount = brand.models.reduce((sum, m) => sum + m.trims.length, 0);
    const allPrices = brand.models.flatMap((m) => m.trims.flatMap((t) => t.prices));
    const latestPrice =
      allPrices.length > 0
        ? allPrices.reduce((latest, p) => (p.date > latest.date ? p : latest))
        : null;

    const warnings: string[] = [];
    if (modelCount === 0) warnings.push('Hiç model yok');
    if (trimCount === 0) warnings.push('Hiç paket yok');
    if (!latestPrice) warnings.push('Hiç fiyat kaydı yok');

    const zeroTrims = brand.models
      .flatMap((m) => m.trims)
      .filter((t) => {
        const p = t.prices[0];
        return p && p.amount === 0;
      });
    if (zeroTrims.length > 0) warnings.push(`${zeroTrims.length} pakette fiyat 0 TL`);

    const status: 'ok' | 'warning' | 'error' =
      warnings.length === 0 ? 'ok' : trimCount === 0 || modelCount === 0 ? 'error' : 'warning';

    return {
      name: brand.name,
      slug: brand.slug,
      modelCount,
      trimCount,
      latestPriceDate: latestPrice?.date?.toISOString() || null,
      status,
      warnings,
    };
  });

  return {
    totalBrands: brands.length,
    totalModels: brandHealth.reduce((s, b) => s + b.modelCount, 0),
    totalTrims: brandHealth.reduce((s, b) => s + b.trimCount, 0),
    okCount: brandHealth.filter((b) => b.status === 'ok').length,
    warnCount: brandHealth.filter((b) => b.status === 'warning').length,
    errCount: brandHealth.filter((b) => b.status === 'error').length,
    brands: brandHealth,
  };
}

export default async function HealthPage() {
  await requireAdminPage();
  const data = await getHealthData();
  return <HealthClient data={data} />;
}

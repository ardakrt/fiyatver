import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdminUser } from '@/lib/admin-guard';

export async function GET() {
  const adminCheck = await requireAdminUser();
  if (!adminCheck.ok) {
    return adminCheck.response;
  }

  try {
    const brands = await prisma.brand.findMany({
      select: {
        id: true,
        name: true,
        slug: true,
        models: {
          where: { isActive: true },
          select: {
            id: true,
            trims: {
              where: { isActive: true },
              select: {
                id: true,
                prices: {
                  select: { amount: true, date: true },
                  orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
                  take: 1,
                },
              },
            },
          },
        },
      },
      orderBy: { name: 'asc' }
    });

    const brandHealth = brands.map(brand => {
      const modelCount = brand.models.length;
      const trimCount = brand.models.reduce((sum, m) => sum + m.trims.length, 0);
      const allPrices = brand.models.flatMap(m => m.trims.flatMap(t => t.prices));
      const latestPrice = allPrices.length > 0
        ? allPrices.reduce((latest, p) => p.date > latest.date ? p : latest)
        : null;

      const warnings: string[] = [];
      if (modelCount === 0) warnings.push('Hiç model yok');
      if (trimCount === 0) warnings.push('Hiç paket yok');
      if (!latestPrice) warnings.push('Hiç fiyat kaydı yok');

      const zeroTrims = brand.models.flatMap(m => m.trims).filter(t => {
        const p = t.prices[0];
        return p && p.amount === 0;
      });
      if (zeroTrims.length > 0) warnings.push(`${zeroTrims.length} pakette fiyat 0 TL`);

      const status: 'ok' | 'warning' | 'error' =
        warnings.length === 0 ? 'ok' :
        (trimCount === 0 || modelCount === 0) ? 'error' : 'warning';

      return {
        id: brand.id,
        name: brand.name,
        slug: brand.slug,
        modelCount,
        trimCount,
        latestPriceDate: latestPrice?.date || null,
        status,
        warnings,
      };
    });

    const totalModels = brandHealth.reduce((s, b) => s + b.modelCount, 0);
    const totalTrims = brandHealth.reduce((s, b) => s + b.trimCount, 0);

    return NextResponse.json(
      {
        totalBrands: brands.length,
        totalModels,
        totalTrims,
        okCount: brandHealth.filter(b => b.status === 'ok').length,
        warnCount: brandHealth.filter(b => b.status === 'warning').length,
        errCount: brandHealth.filter(b => b.status === 'error').length,
        brands: brandHealth,
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

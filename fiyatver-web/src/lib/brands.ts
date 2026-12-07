import { unstable_cache } from 'next/cache';
import { prisma } from '@/lib/prisma';

export const getBrands = unstable_cache(
  async () => {
    const brands = await prisma.brand.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        slug: true,
        models: {
          where: { isActive: true },
          select: { vehicleCategory: true },
        },
      },
    });

    return brands.map(({ models, ...b }) => {
      let binekCount = 0;
      let ticariCount = 0;
      for (const m of models) {
        if (m.vehicleCategory === 'Ticari') ticariCount++;
        else binekCount++;
      }
      return {
        ...b,
        _count: { models: models.length },
        binekCount,
        ticariCount,
      };
    });
  },
  ['brands-catalog-v2'],
  { revalidate: 1800, tags: ['brands', 'models'] }
);

export const getHomeStats = unstable_cache(
  async () => {
    const [brandCount, modelCount, trimCount] = await Promise.all([
      prisma.brand.count({ where: { isActive: true } }),
      prisma.model.count({ where: { isActive: true, brand: { isActive: true } } }),
      prisma.trim.count({
        where: { isActive: true, model: { isActive: true, brand: { isActive: true } } },
      }),
    ]);

    return { brandCount, modelCount, trimCount };
  },
  ['home-stats-v1'],
  { revalidate: 1800, tags: ['stats', 'brands', 'models'] }
);

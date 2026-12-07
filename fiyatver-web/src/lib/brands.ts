import { unstable_cache } from 'next/cache';
import { prisma } from '@/lib/prisma';

export const getBrands = unstable_cache(
  async () => {
    const brands = await prisma.brand.findMany({
      where: {
        isActive: true,
        models: { some: { isActive: true, vehicleCategory: { not: 'Motosiklet' } } },
      },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        slug: true,
        models: {
          where: { isActive: true, vehicleCategory: { not: 'Motosiklet' } },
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
  ['brands-catalog-v3'],
  { revalidate: 1800, tags: ['brands', 'models'] }
);

export const getHomeStats = unstable_cache(
  async () => {
    const [brandCount, modelCount, trimCount] = await Promise.all([
      prisma.brand.count({
        where: {
          isActive: true,
          models: { some: { isActive: true, vehicleCategory: { not: 'Motosiklet' } } },
        },
      }),
      prisma.model.count({
        where: {
          isActive: true,
          vehicleCategory: { not: 'Motosiklet' },
          brand: { isActive: true },
        },
      }),
      prisma.trim.count({
        where: {
          isActive: true,
          model: {
            isActive: true,
            vehicleCategory: { not: 'Motosiklet' },
            brand: { isActive: true },
          },
        },
      }),
    ]);

    return { brandCount, modelCount, trimCount };
  },
  ['home-stats-v2'],
  { revalidate: 1800, tags: ['stats', 'brands', 'models'] }
);

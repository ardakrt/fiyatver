import type { MetadataRoute } from 'next';
import { prisma } from '@/lib/prisma';
import { getSiteUrl } from '@/lib/seo';
import { SEO_CATEGORIES } from '@/lib/seo-categories';

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getSiteUrl();
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, lastModified: now, changeFrequency: 'daily', priority: 1.0 },
    { url: `${baseUrl}/motosiklet`, lastModified: now, changeFrequency: 'daily', priority: 0.96 },
    { url: `${baseUrl}/fiyat-degisimleri`, lastModified: now, changeFrequency: 'hourly', priority: 0.94 },
    { url: `${baseUrl}/firsatlar`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${baseUrl}/piyasa`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${baseUrl}/markalar`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${baseUrl}/maliyet`, lastModified: now, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${baseUrl}/arac-oner`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/karsilastir`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/gizlilik`, lastModified: now, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${baseUrl}/kullanim-kosullari`, lastModified: now, changeFrequency: 'yearly', priority: 0.2 },
  ];

  const categoryRoutes: MetadataRoute.Sitemap = SEO_CATEGORIES.map((c) => ({
    url: `${baseUrl}/kategori/${c.slug}`,
    lastModified: now,
    changeFrequency: 'daily',
    priority: 0.88,
  }));

  try {
    const [latestPriceAgg, carBrands, motoBrands, models] = await Promise.all([
      prisma.price.aggregate({ _max: { date: true } }),
      prisma.brand.findMany({
        where: {
          isActive: true,
          models: {
            some: {
              isActive: true,
              vehicleCategory: { not: 'Motosiklet' },
              trims: { some: { isActive: true, prices: { some: { amount: { gt: 0 } } } } },
            },
          },
        },
        select: { slug: true, updatedAt: true },
      }),
      prisma.brand.findMany({
        where: {
          isActive: true,
          models: {
            some: {
              isActive: true,
              vehicleCategory: 'Motosiklet',
              trims: { some: { isActive: true, prices: { some: { amount: { gt: 0 } } } } },
            },
          },
        },
        select: { slug: true, updatedAt: true },
      }),
      prisma.model.findMany({
        where: {
          isActive: true,
          brand: { isActive: true },
          trims: { some: { isActive: true, prices: { some: { amount: { gt: 0 } } } } },
        },
        select: {
          slug: true,
          vehicleCategory: true,
          updatedAt: true,
          brand: { select: { slug: true } },
        },
      }),
    ]);

    const latestSyncDate = latestPriceAgg._max.date ?? now;
    const datedStaticRoutes = staticRoutes.map((r) => ({ ...r, lastModified: latestSyncDate }));
    const datedCategoryRoutes = categoryRoutes.map((r) => ({ ...r, lastModified: latestSyncDate }));

    const carBrandRoutes: MetadataRoute.Sitemap = carBrands.map((b) => ({
      url: `${baseUrl}/fiyatlar/${b.slug}`,
      lastModified: b.updatedAt > latestSyncDate ? b.updatedAt : latestSyncDate,
      changeFrequency: 'daily',
      priority: 0.85,
    }));

    const motoBrandRoutes: MetadataRoute.Sitemap = motoBrands.map((b) => ({
      url: `${baseUrl}/motosiklet/${b.slug}`,
      lastModified: b.updatedAt > latestSyncDate ? b.updatedAt : latestSyncDate,
      changeFrequency: 'daily',
      priority: 0.85,
    }));

    const modelRoutes: MetadataRoute.Sitemap = models.map((m) => ({
      url:
        m.vehicleCategory === 'Motosiklet'
          ? `${baseUrl}/motosiklet/${m.brand.slug}/${m.slug}`
          : `${baseUrl}/fiyatlar/${m.brand.slug}/${m.slug}`,
      lastModified: m.updatedAt,
      changeFrequency: 'daily',
      priority: 0.75,
    }));

    return [...datedStaticRoutes, ...datedCategoryRoutes, ...carBrandRoutes, ...motoBrandRoutes, ...modelRoutes];
  } catch {
    return [...staticRoutes, ...categoryRoutes];
  }
}

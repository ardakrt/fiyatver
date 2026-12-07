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
    { url: `${baseUrl}/fiyat-degisimleri`, lastModified: now, changeFrequency: 'hourly', priority: 0.94 },
    { url: `${baseUrl}/firsatlar`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${baseUrl}/piyasa`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${baseUrl}/markalar`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${baseUrl}/maliyet`, lastModified: now, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${baseUrl}/arac-oner`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/karsilastir`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
  ];

  const categoryRoutes: MetadataRoute.Sitemap = SEO_CATEGORIES.map((c) => ({
    url: `${baseUrl}/kategori/${c.slug}`,
    lastModified: now,
    changeFrequency: 'daily',
    priority: 0.88,
  }));

  try {
    const [brands, models] = await Promise.all([
      prisma.brand.findMany({
        where: { isActive: true },
        select: { slug: true, updatedAt: true },
      }),
      prisma.model.findMany({
        where: { isActive: true, brand: { isActive: true } },
        select: {
          slug: true,
          updatedAt: true,
          brand: { select: { slug: true } },
        },
      }),
    ]);

    const brandRoutes: MetadataRoute.Sitemap = brands.map((b) => ({
      url: `${baseUrl}/fiyatlar/${b.slug}`,
      lastModified: b.updatedAt,
      changeFrequency: 'daily',
      priority: 0.85,
    }));

    const modelRoutes: MetadataRoute.Sitemap = models.map((m) => ({
      url: `${baseUrl}/fiyatlar/${m.brand.slug}/${m.slug}`,
      lastModified: m.updatedAt,
      changeFrequency: 'daily',
      priority: 0.75,
    }));

    return [...staticRoutes, ...categoryRoutes, ...brandRoutes, ...modelRoutes];
  } catch {
    return [...staticRoutes, ...categoryRoutes];
  }
}

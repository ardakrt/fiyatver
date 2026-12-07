import { prisma } from '@/lib/prisma';
import { requireAdminPage } from '@/lib/admin-guard';
import BrandsClient from './BrandsClient';

async function getBrands() {
  return await prisma.brand.findMany({
    orderBy: { name: 'asc' },
    include: {
      _count: {
        select: { models: true },
      },
      models: {
        select: {
          _count: {
            select: { trims: true },
          },
        },
      },
    },
  });
}

export default async function AdminBrandsPage() {
  await requireAdminPage();
  const brands = await getBrands();

  const brandsWithStats = brands.map((b) => ({
    id: b.id,
    name: b.name,
    slug: b.slug,
    createdAt: b.createdAt.toISOString(),
    modelCount: b._count.models,
    trimCount: b.models.reduce((sum, m) => sum + m._count.trims, 0),
  }));

  return <BrandsClient brands={brandsWithStats} />;
}

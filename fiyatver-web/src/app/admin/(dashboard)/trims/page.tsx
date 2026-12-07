import { prisma } from '@/lib/prisma';
import { requireAdminPage } from '@/lib/admin-guard';
import TrimsClient from './TrimsClient';

async function getTrims() {
  const trims = await prisma.trim.findMany({
    take: 100,
    orderBy: { createdAt: 'desc' },
    include: {
      model: {
        select: {
          name: true,
          brand: {
            select: {
              name: true,
            },
          },
        },
      },
      _count: {
        select: { prices: true },
      },
    },
  });

  return trims.map((trim) => ({
    id: trim.id,
    name: trim.name,
    engine: trim.engine,
    gear: trim.gear,
    fuel: trim.fuel,
    model: {
      name: trim.model.name,
      brand: {
        name: trim.model.brand.name,
      },
    },
    _count: trim._count,
  }));
}

export default async function AdminTrimsPage() {
  await requireAdminPage();
  const trims = await getTrims();
  return <TrimsClient trims={trims} />;
}

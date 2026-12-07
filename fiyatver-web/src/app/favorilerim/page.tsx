import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import FavoritesClient from './_components/FavoritesClient';

export default async function FavoritesPage() {
  const user = await getCurrentUser();

  if (!user) {
    return <FavoritesClient initialFavorites={null} />;
  }

  const favorites = await prisma.favorite.findMany({
    where: {
      userId: user.id,
      model: { isActive: true, brand: { isActive: true } },
    },
    select: {
      id: true,
      modelId: true,
      createdAt: true,
      model: {
        select: {
          name: true,
          slug: true,
          brand: { select: { name: true, slug: true } },
          _count: { select: { trims: { where: { isActive: true } } } },
          trims: {
            where: { isActive: true },
            orderBy: { name: 'asc' },
            select: {
              id: true,
              name: true,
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
    orderBy: { createdAt: 'desc' },
  });

  return <FavoritesClient initialFavorites={favorites} />;
}

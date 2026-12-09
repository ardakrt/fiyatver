import type { Metadata } from 'next';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import FavoritesClient from './_components/FavoritesClient';

export const metadata: Metadata = {
  title: 'Garajım & Favori Araçlar - FiyatVer',
  description:
    'Kaydettiğiniz sıfır kilometre araçları güncel resmi fiyatlarıyla tek ekranda izleyin, fiyat geçmişini inceleyin ve yan yana karşılaştırın.',
  robots: { index: false, follow: false },
};

export default async function FavoritesPage() {
  const user = await getCurrentUser();

  if (!user) {
    return <FavoritesClient initialFavorites={null} initialAlerts={[]} isAuthenticated={false} />;
  }

  const [favorites, alerts] = await Promise.all([
    prisma.favorite.findMany({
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
            id: true,
            name: true,
            slug: true,
            imageUrl: true,
            bodyType: true,
            vehicleCategory: true,
            brand: { select: { name: true, slug: true } },
            _count: { select: { trims: { where: { isActive: true } } } },
            trims: {
              where: { isActive: true },
              orderBy: { name: 'asc' },
              select: {
                id: true,
                name: true,
                fuel: true,
                gear: true,
                engine: true,
                powerHp: true,
                wltpRangeKm: true,
                prices: {
                  orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
                  take: 1,
                  select: { amount: true, campaignAmount: true, date: true },
                },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.priceAlert.findMany({
      where: { userId: user.id, isActive: true },
      select: {
        modelId: true,
        targetPrice: true,
        baselinePrice: true,
      },
    }),
  ]);

  return (
    <FavoritesClient
      initialFavorites={favorites}
      initialAlerts={alerts}
      isAuthenticated={true}
    />
  );
}

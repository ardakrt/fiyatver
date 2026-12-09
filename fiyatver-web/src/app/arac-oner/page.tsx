import { Suspense } from 'react';
import { unstable_cache } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { isOtvExemptEligible2026 } from '@/lib/turkey-tax';
import RecommendClient from './_components/RecommendClient';
import { Metadata } from 'next';

export const revalidate = 1800;

export const metadata: Metadata = {
  title: 'Bana Araç Öner - FiyatVer',
  description:
    'Bütçenize ve ihtiyaçlarınıza en uygun araçları filtreleyin ve anında bulun. Yakıt tipi, vites, marka ve fiyat aralığına göre arayın.',
  alternates: { canonical: '/arac-oner' },
  openGraph: {
    url: '/arac-oner',
    title: 'Bana Araç Öner — Bütçeye Göre Sıfır Araç Bulucu | FiyatVer',
    description:
      'Bütçenize, yakıt tipine ve vites tercihlerinize göre en uygun sıfır kilometre otomobilleri anında listeleyin.',
  },
};

const getRecommendModels = unstable_cache(
  async () => {
    const trims = await prisma.trim.findMany({
      where: {
        isActive: true,
        model: { isActive: true, vehicleCategory: { not: 'Motosiklet' }, brand: { isActive: true } },
      },
      select: {
        id: true,
        name: true,
        fuel: true,
        gear: true,
        engine: true,
        powerHp: true,
        torqueNm: true,
        drivetrain: true,
        fuelConsumption: true,
        wltpRangeKm: true,
        model: {
          select: {
            id: true,
            name: true,
            slug: true,
            imageUrl: true,
            vehicleCategory: true,
            bodyType: true,
            trunkVolumeL: true,
            segment: true,
            seats: true,
            euroNcapStars: true,
            warrantyYears: true,
            brand: {
              select: { name: true, slug: true },
            },
          },
        },
        prices: {
          orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
          take: 2,
          select: { amount: true, campaignAmount: true },
        },
      },
    });

    const modelsMap = new Map<
      string,
      {
        id: string;
        name: string;
        slug: string;
        imageUrl: string | null;
        vehicleCategory: string;
        bodyType: string | null;
        trunkVolumeL: number | null;
        segment: string | null;
        seats: number | null;
        euroNcapStars: number | null;
        warrantyYears: number | null;
        brand: { name: string; slug: string };
        trims: Array<{
          id: string;
          name: string;
          fuel: string | null;
          gear: string | null;
          engine: string | null;
          powerHp: number | null;
          torqueNm: number | null;
          drivetrain: string | null;
          fuelConsumption: number | null;
          wltpRangeKm: number | null;
          otvExempt: boolean;
          price: number;
          priceChange: number | null;
        }>;
      }
    >();

    for (const t of trims) {
      if (!t.prices[0]) continue;
      const currentPrice = t.prices[0].campaignAmount || t.prices[0].amount;
      if (!currentPrice || currentPrice <= 0) continue;

      const prevPrice = t.prices[1]
        ? t.prices[1].campaignAmount || t.prices[1].amount
        : null;

      let priceChange: number | null = null;
      if (prevPrice && prevPrice > 0 && prevPrice !== currentPrice) {
        priceChange = ((currentPrice - prevPrice) / prevPrice) * 100;
      }

      const mId = t.model.id;
      let modelEntry = modelsMap.get(mId);
      if (!modelEntry) {
        modelEntry = {
          id: mId,
          name: t.model.name,
          slug: t.model.slug,
          imageUrl: t.model.imageUrl,
          vehicleCategory: t.model.vehicleCategory,
          bodyType: t.model.bodyType,
          trunkVolumeL: t.model.trunkVolumeL,
          segment: t.model.segment,
          seats: t.model.seats,
          euroNcapStars: t.model.euroNcapStars,
          warrantyYears: t.model.warrantyYears,
          brand: { name: t.model.brand.name, slug: t.model.brand.slug },
          trims: [],
        };
        modelsMap.set(mId, modelEntry);
      }

      modelEntry.trims.push({
        id: t.id,
        name: t.name,
        fuel: t.fuel,
        gear: t.gear,
        engine: t.engine,
        powerHp: t.powerHp,
        torqueNm: t.torqueNm,
        drivetrain: t.drivetrain,
        fuelConsumption: t.fuelConsumption,
        wltpRangeKm: t.wltpRangeKm,
        otvExempt: isOtvExemptEligible2026(currentPrice, t.model.brand.slug, t.model.slug),
        price: currentPrice,
        priceChange,
      });
    }

    return Array.from(modelsMap.values());
  },
  ['recommend-models-v5'],
  { revalidate: 1800, tags: ['recommend', 'models'] }
);

export default async function RecommendPage() {
  const data = await getRecommendModels();
  return (
    <Suspense fallback={<div style={{ minHeight: '60vh' }} />}>
      <RecommendClient initialData={data} />
    </Suspense>
  );
}

import type { Metadata } from 'next';
import { unstable_cache } from 'next/cache';
import { Suspense } from 'react';
import { prisma } from '@/lib/prisma';
import TcoClient, { type TcoCatalogCar } from './_components/TcoClient';

export const revalidate = 1800;

export const metadata: Metadata = {
  title: '2026 MTV & Toplam Sahip Olma Maliyeti (TCO) Hesaplayıcı - FiyatVer',
  description:
    'Elektrikli vs. Benzinli/Hibrit araç amortisman hesaplayıcı. 2026 MTV (elektriklide %25 avantaj), evde AC ve DC şarj maliyetleri, yakıt ve 5 yıllık toplam sahip olma maliyeti kıyaslaması.',
  alternates: { canonical: '/maliyet' },
  openGraph: {
    url: '/maliyet',
    title: '2026 MTV & Toplam Sahip Olma Maliyeti (TCO) Hesaplayıcı | FiyatVer',
    description:
      'Elektrikli vs. benzinli/hibrit araç amortisman, 2026 MTV, yakıt ve 5 yıllık sahip olma maliyeti kıyaslayıcı.',
  },
};

const getTcoCatalog = unstable_cache(
  async (): Promise<TcoCatalogCar[]> => {
    const models = await prisma.model.findMany({
      where: { isActive: true, vehicleCategory: { not: 'Motosiklet' }, brand: { isActive: true } },
      orderBy: [{ brand: { name: 'asc' } }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        slug: true,
        imageUrl: true,
        warrantyYears: true,
        warrantyKm: true,
        batteryWarrantyYears: true,
        brand: { select: { name: true, slug: true } },
        trims: {
          where: { isActive: true },
          select: {
            id: true,
            name: true,
            engine: true,
            fuel: true,
            gear: true,
            fuelConsumption: true,
            powerHp: true,
            wltpRangeKm: true,
            prices: {
              orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
              take: 1,
              select: { amount: true, campaignAmount: true },
            },
          },
        },
      },
    });

    const catalog: TcoCatalogCar[] = [];
    for (const m of models) {
      let best: TcoCatalogCar | null = null;
      for (const t of m.trims) {
        const p = t.prices[0];
        if (!p || !p.amount || p.amount <= 0) continue;
        const eff = p.campaignAmount && p.campaignAmount < p.amount ? p.campaignAmount : p.amount;
        if (!best || eff < best.price) {
          best = {
            modelId: m.id,
            key: `${m.brand.slug}/${m.slug}`,
            brandName: m.brand.name,
            brandSlug: m.brand.slug,
            modelName: m.name,
            modelSlug: m.slug,
            imageUrl: m.imageUrl,
            warrantyYears: m.warrantyYears,
            warrantyKm: m.warrantyKm,
            batteryWarrantyYears: m.batteryWarrantyYears,
            trimName: t.name,
            engine: t.engine,
            fuel: t.fuel,
            gear: t.gear,
            fuelConsumption: t.fuelConsumption,
            powerHp: t.powerHp,
            wltpRangeKm: t.wltpRangeKm,
            price: eff,
          };
        }
      }
      if (best) catalog.push(best);
    }

    return catalog;
  },
  ['tco-catalog-v4'],
  { revalidate: 1800, tags: ['models', 'brands'] }
);

export default async function MaliyetPage() {
  const catalog = await getTcoCatalog();
  return (
    <Suspense fallback={<div style={{ minHeight: '60vh' }} />}>
      <TcoClient catalog={catalog} />
    </Suspense>
  );
}

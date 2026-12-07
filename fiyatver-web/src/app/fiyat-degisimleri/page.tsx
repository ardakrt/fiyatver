import { Suspense } from 'react';
import type { Metadata } from 'next';
import { unstable_cache } from 'next/cache';
import { prisma } from '@/lib/prisma';
import {
  buildBreadcrumbJsonLd,
  buildItemListJsonLd,
  serializeJsonLd,
} from '@/lib/seo';
import PriceChangesClient, {
  type PriceMovementItem,
} from './_components/PriceChangesClient';

export const revalidate = 900;

export const metadata: Metadata = {
  title: '2026 Sıfır Araç Fiyat Değişimleri: Canlı Zam ve İndirim Bülteni - FiyatVer',
  description:
    'Türkiye sıfır otomobil ve hafif ticari araç piyasasındaki günlük zamlar, liste fiyatı indirimleri ve resmi distribütör kampanyalarının kronolojik canlı akışı.',
  alternates: {
    canonical: '/fiyat-degisimleri',
  },
  openGraph: {
    type: 'website',
    locale: 'tr_TR',
    title: 'Canlı Sıfır Araç Fiyat Değişimleri (Zam & İndirim Takibi) - FiyatVer',
    description:
      'Hangi marka bugün ne kadar zam veya indirim yaptı? 42+ resmi markanın günlük fiyat hareketleri.',
    url: '/fiyat-degisimleri',
  },
};

const getPriceMovements = unstable_cache(
  async (): Promise<PriceMovementItem[]> => {
    const trims = await prisma.trim.findMany({
      where: {
        isActive: true,
        model: { isActive: true, vehicleCategory: { not: 'Motosiklet' }, brand: { isActive: true } },
      },
      select: {
        id: true,
        name: true,
        engine: true,
        fuel: true,
        gear: true,
        powerHp: true,
        model: {
          select: {
            id: true,
            name: true,
            slug: true,
            imageUrl: true,
            vehicleCategory: true,
            bodyType: true,
            brand: {
              select: { name: true, slug: true },
            },
          },
        },
        prices: {
          orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
          take: 2,
          select: {
            amount: true,
            campaignAmount: true,
            date: true,
          },
        },
      },
    });

    const movements: PriceMovementItem[] = [];

    for (const t of trims) {
      const latest = t.prices[0];
      if (!latest || !latest.amount || latest.amount <= 0) continue;

      const latestDateIso = new Date(latest.date).toISOString();
      const latestEffective =
        latest.campaignAmount &&
        latest.campaignAmount > 0 &&
        latest.campaignAmount < latest.amount
          ? latest.campaignAmount
          : latest.amount;

      const prev = t.prices[1];
      let emittedHistorical = false;

      if (prev && prev.amount > 0) {
        const prevEffective =
          prev.campaignAmount &&
          prev.campaignAmount > 0 &&
          prev.campaignAmount < prev.amount
            ? prev.campaignAmount
            : prev.amount;

        const deltaTl = Math.round(latestEffective - prevEffective);
        if (Math.abs(deltaTl) >= 1_000) {
          const deltaPct = (deltaTl / prevEffective) * 100;
          movements.push({
            id: `hist-${t.id}`,
            trimId: t.id,
            trimName: t.name,
            engine: t.engine,
            fuel: t.fuel,
            gear: t.gear,
            powerHp: t.powerHp,
            modelId: t.model.id,
            modelName: t.model.name,
            modelSlug: t.model.slug,
            imageUrl: t.model.imageUrl,
            vehicleCategory: t.model.vehicleCategory,
            bodyType: t.model.bodyType,
            brandName: t.model.brand.name,
            brandSlug: t.model.brand.slug,
            kind: deltaTl < 0 ? 'list_drop' : 'list_hike',
            previousPrice: Math.round(prevEffective),
            currentPrice: Math.round(latestEffective),
            deltaTl,
            deltaPct: Number(deltaPct.toFixed(2)),
            dateIso: latestDateIso,
          });
          emittedHistorical = true;
        }
      }

      if (
        !emittedHistorical &&
        latest.campaignAmount &&
        latest.campaignAmount > 0 &&
        latest.campaignAmount < latest.amount
      ) {
        const deltaTl = Math.round(latest.campaignAmount - latest.amount);
        if (Math.abs(deltaTl) >= 1_000) {
          const deltaPct = (deltaTl / latest.amount) * 100;
          movements.push({
            id: `camp-${t.id}`,
            trimId: t.id,
            trimName: t.name,
            engine: t.engine,
            fuel: t.fuel,
            gear: t.gear,
            powerHp: t.powerHp,
            modelId: t.model.id,
            modelName: t.model.name,
            modelSlug: t.model.slug,
            imageUrl: t.model.imageUrl,
            vehicleCategory: t.model.vehicleCategory,
            bodyType: t.model.bodyType,
            brandName: t.model.brand.name,
            brandSlug: t.model.brand.slug,
            kind: 'campaign',
            previousPrice: Math.round(latest.amount),
            currentPrice: Math.round(latest.campaignAmount),
            deltaTl,
            deltaPct: Number(deltaPct.toFixed(2)),
            dateIso: latestDateIso,
          });
        }
      }
    }

    movements.sort((a, b) => {
      const dayA = a.dateIso.slice(0, 10);
      const dayB = b.dateIso.slice(0, 10);
      if (dayA !== dayB) return dayB.localeCompare(dayA);
      if (a.kind !== 'campaign' && b.kind === 'campaign') return -1;
      if (a.kind === 'campaign' && b.kind !== 'campaign') return 1;
      return Math.abs(b.deltaTl) - Math.abs(a.deltaTl);
    });

    return movements;
  },
  ['price-movements-feed-v1'],
  { revalidate: 900, tags: ['models', 'deals', 'stats', 'price-changes'] }
);

export default async function PriceChangesPage() {
  const movements = await getPriceMovements();

  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Ana Sayfa', path: '/' },
    { name: 'Canlı Fiyat Değişimleri', path: '/fiyat-degisimleri' },
  ]);

  const itemListJsonLd = buildItemListJsonLd({
    name: '2026 Sıfır Araç Fiyat Değişimleri (Zam ve İndirim Listesi)',
    description:
      'Resmi distribütör fiyat listelerindeki son zamlar, liste indirimleri ve kampanyalı fiyat hareketleri.',
    path: '/fiyat-degisimleri',
    items: movements.slice(0, 25).map((m) => ({
      name: `${m.brandName} ${m.modelName} ${m.trimName}`,
      path: `/fiyatlar/${m.brandSlug}/${m.modelSlug}`,
      price: m.currentPrice,
      imageUrl: m.imageUrl,
    })),
  });

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(itemListJsonLd) }}
      />
      <Suspense fallback={<div style={{ minHeight: '60vh' }} />}>
        <PriceChangesClient initialMovements={movements} />
      </Suspense>
    </>
  );
}

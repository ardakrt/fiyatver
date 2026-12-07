import { Suspense } from 'react';
import { prisma } from '@/lib/prisma';
import { requireAdminPage } from '@/lib/admin-guard';
import TrimsClient, { type TrimRowItem } from './TrimsClient';

async function getTrims(): Promise<TrimRowItem[]> {
  const trims = await prisma.trim.findMany({
    where: {
      isActive: true,
      model: {
        isActive: true,
        brand: { isActive: true },
      },
    },
    orderBy: [
      { model: { brand: { name: 'asc' } } },
      { model: { name: 'asc' } },
      { name: 'asc' },
    ],
    select: {
      id: true,
      name: true,
      engine: true,
      gear: true,
      fuel: true,
      powerHp: true,
      wltpRangeKm: true,
      batteryKwh: true,
      fuelConsumption: true,
      acceleration0to100: true,
      model: {
        select: {
          name: true,
          slug: true,
          imageUrl: true,
          bodyType: true,
          vehicleCategory: true,
          brand: {
            select: {
              name: true,
              slug: true,
            },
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
      _count: {
        select: { prices: true },
      },
    },
  });

  return trims.map((trim) => {
    const latest = trim.prices[0];
    const prev = trim.prices[1];

    const latestCampaign =
      latest?.campaignAmount && latest.campaignAmount > 0 && latest.campaignAmount < latest.amount
        ? latest.campaignAmount
        : null;

    const latestEffective = latestCampaign ?? latest?.amount ?? null;

    let prevEffective: number | null = null;
    let deltaTl: number | null = null;
    let deltaPct: number | null = null;

    if (prev && prev.amount > 0 && latestEffective && latestEffective > 0) {
      prevEffective =
        prev.campaignAmount && prev.campaignAmount > 0 && prev.campaignAmount < prev.amount
          ? prev.campaignAmount
          : prev.amount;
      const diff = latestEffective - prevEffective;
      const pct = (diff / prevEffective) * 100;
      if (Math.abs(diff) >= 500 && Math.abs(pct) <= 60) {
        deltaTl = diff;
        deltaPct = Math.round(pct * 10) / 10;
      }
    }

    return {
      id: trim.id,
      name: trim.name,
      engine: trim.engine,
      gear: trim.gear,
      fuel: trim.fuel,
      powerHp: trim.powerHp,
      wltpRangeKm: trim.wltpRangeKm,
      batteryKwh: trim.batteryKwh,
      fuelConsumption: trim.fuelConsumption,
      acceleration0to100: trim.acceleration0to100,
      latestPrice: latest?.amount ?? null,
      campaignPrice: latestCampaign,
      prevPrice: prevEffective,
      deltaTl,
      deltaPct,
      lastPriceDateIso: latest?.date ? latest.date.toISOString() : null,
      priceRecordCount: trim._count.prices,
      model: {
        name: trim.model.name,
        slug: trim.model.slug,
        imageUrl: trim.model.imageUrl,
        bodyType: trim.model.bodyType,
        vehicleCategory: trim.model.vehicleCategory,
        brand: {
          name: trim.model.brand.name,
          slug: trim.model.brand.slug,
        },
      },
    };
  });
}

export default async function AdminTrimsPage() {
  await requireAdminPage();
  const trims = await getTrims();
  return (
    <Suspense fallback={<div style={{ minHeight: '40vh' }} />}>
      <TrimsClient trims={trims} />
    </Suspense>
  );
}

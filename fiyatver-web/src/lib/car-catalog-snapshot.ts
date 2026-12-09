import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import type { BodyType, FuelType, GearType, VehicleCategory } from '@prisma/client';
import { prisma } from '@/lib/prisma';

export interface CarTrimSnapshotRow {
  id: string;
  name: string;
  engine: string | null;
  fuel: FuelType | null;
  gear: GearType | null;
  powerHp: number | null;
  model: {
    id: string;
    name: string;
    slug: string;
    vehicleCategory: VehicleCategory;
    bodyType: BodyType | null;
    imageUrl: string | null;
    brandId: string;
    brand: {
      name: string;
      slug: string;
    };
  };
  prices: Array<{
    amount: number;
    campaignAmount: number | null;
    date: string;
  }>;
}

const getCarTrimSnapshotCached = unstable_cache(
  async (): Promise<CarTrimSnapshotRow[]> => {
    const trims = await prisma.trim.findMany({
      where: {
        isActive: true,
        model: {
          isActive: true,
          vehicleCategory: { not: 'Motosiklet' },
          brand: { isActive: true },
        },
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
            vehicleCategory: true,
            bodyType: true,
            imageUrl: true,
            brandId: true,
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

    return trims.map((t) => ({
      id: t.id,
      name: t.name,
      engine: t.engine,
      fuel: t.fuel,
      gear: t.gear,
      powerHp: t.powerHp,
      model: t.model,
      prices: t.prices.map((p) => ({
        amount: p.amount,
        campaignAmount: p.campaignAmount,
        date: p.date.toISOString(),
      })),
    }));
  },
  ['car-trim-snapshot-v1'],
  { revalidate: 1800, tags: ['models', 'brands', 'deals'] }
);

export const getCarTrimSnapshot = cache(getCarTrimSnapshotCached);

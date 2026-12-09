import { prisma } from '@/lib/prisma';
import { NextRequest, NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { rateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request-ip';

const getCachedModelTrims = unstable_cache(
  async (slug: string, brandSlug: string) => {
    const model = await prisma.model.findFirst({
      where: {
        slug,
        isActive: true,
        brand: brandSlug ? { slug: brandSlug, isActive: true } : { isActive: true },
      },
      select: {
        id: true,
        vehicleCategory: true,
        bodyType: true,
        trunkVolumeL: true,
        segment: true,
        seats: true,
        warrantyYears: true,
        warrantyKm: true,
        batteryWarrantyYears: true,
        batteryWarrantyKm: true,
        euroNcapStars: true,
        lengthMm: true,
        widthMm: true,
        wheelbaseMm: true,
        groundClearanceMm: true,
        trims: {
          where: { isActive: true },
          orderBy: { name: 'asc' },
          select: {
            id: true,
            name: true,
            engine: true,
            fuel: true,
            gear: true,
            powerHp: true,
            torqueNm: true,
            topSpeedKmh: true,
            drivetrain: true,
            gearboxLabel: true,
            wltpRangeKm: true,
            batteryKwh: true,
            dcChargeKw: true,
            dcChargeTimeMin: true,
            acChargeKw: true,
            fuelConsumption: true,
            acceleration0to100: true,
            highlights: true,
            prices: {
              orderBy: { date: 'desc' },
              take: 1,
              select: { amount: true, campaignAmount: true, date: true },
            },
          },
        },
      },
    });

    if (!model) return null;
    return model.trims.map((t) => ({
      ...t,
      vehicleCategory: model.vehicleCategory,
      bodyType: model.bodyType,
      trunkVolumeL: model.trunkVolumeL,
      segment: model.segment,
      seats: model.seats,
      warrantyYears: model.warrantyYears,
      warrantyKm: model.warrantyKm,
      batteryWarrantyYears: model.batteryWarrantyYears,
      batteryWarrantyKm: model.batteryWarrantyKm,
      euroNcapStars: model.euroNcapStars,
      lengthMm: model.lengthMm,
      widthMm: model.widthMm,
      wheelbaseMm: model.wheelbaseMm,
      groundClearanceMm: model.groundClearanceMm,
    }));
  },
  ['model-trims-v3'],
  { revalidate: 1800, tags: ['models'] }
);

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const ip = getClientIp(req);
  if (!rateLimit.check(ip, 60, 'api:trims')) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  try {
    const { slug } = await params;
    const cleanSlug = (slug || '').trim().toLowerCase();
    const brandSlug = req.nextUrl.searchParams.get('brand')?.trim().toLowerCase() || '';
    const slugRe = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
    if (
      !cleanSlug ||
      cleanSlug.length > 80 ||
      !slugRe.test(cleanSlug) ||
      (brandSlug && (brandSlug.length > 80 || !slugRe.test(brandSlug)))
    ) {
      return NextResponse.json({ trims: [] }, { status: 400 });
    }

    const trims = await getCachedModelTrims(cleanSlug, brandSlug);

    if (!trims) {
      return NextResponse.json({ trims: [] }, { status: 404 });
    }

    return NextResponse.json(
      { trims },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=86400',
        },
      }
    );
  } catch (error) {
    console.error('Trims API error:', error);
    return NextResponse.json(
      { error: 'Donanımlar yüklenirken bir hata oluştu.' },
      { status: 500 }
    );
  }
}

import { prisma } from '@/lib/prisma';
import { NextRequest, NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { rateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request-ip';

const getCachedLatestPrices = unstable_cache(
  async () => {
    const prices = await prisma.price.findMany({
      where: {
        trim: {
          isActive: true,
          model: {
            isActive: true,
            vehicleCategory: { not: 'Motosiklet' },
            brand: { isActive: true },
          },
        },
      },
      take: 20,
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      select: {
        amount: true,
        campaignAmount: true,
        createdAt: true,
        date: true,
        trim: {
          select: {
            name: true,
            model: {
              select: {
                name: true,
                slug: true,
                brand: {
                  select: { name: true, slug: true },
                },
              },
            },
          },
        },
      },
    });

    return prices.map((p) => ({
      brand: p.trim.model.brand.name,
      brandSlug: p.trim.model.brand.slug,
      model: p.trim.model.name,
      modelSlug: p.trim.model.slug,
      trim: p.trim.name,
      price: p.amount,
      campaignPrice: p.campaignAmount,
      date: p.createdAt,
    }));
  },
  ['api-latest-prices-v1'],
  { revalidate: 1800, tags: ['models', 'deals'] }
);

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  if (!rateLimit.check(ip, 60, 'api:latest')) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  try {
    const result = await getCachedLatestPrices();
    return NextResponse.json(result, {
      headers: {
        'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=86400',
      },
    });
  } catch (error) {
    console.error('Latest prices API Error:', error);
    return NextResponse.json(
      { error: 'Dataları getirirken bir hata oluştu.' },
      { status: 500 }
    );
  }
}

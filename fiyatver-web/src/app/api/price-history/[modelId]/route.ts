import { prisma } from '@/lib/prisma';
import { NextRequest, NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { rateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request-ip';
import { isUuid } from '@/lib/auth-shared';

const getModelPriceHistory = unstable_cache(
  async (modelId: string) => {
    const since = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000);
    const trims = await prisma.trim.findMany({
      where: { modelId, isActive: true },
      select: {
        prices: {
          where: { date: { gte: since } },
          orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
          take: 180,
          select: {
            amount: true,
            campaignAmount: true,
            date: true,
          },
        },
      },
    });

    if (!trims.length) return [];

    const priceMap = new Map<string, { date: string; amount: number }>();

    for (const trim of trims) {
      for (const price of trim.prices) {
        const effectivePrice = price.campaignAmount ?? price.amount;
        if (!effectivePrice || effectivePrice <= 0) continue;
        const dateKey = new Date(price.date).toISOString().slice(0, 10);

        const existing = priceMap.get(dateKey);
        if (!existing || effectivePrice < existing.amount) {
          priceMap.set(dateKey, { date: dateKey, amount: effectivePrice });
        }
      }
    }

    return Array.from(priceMap.values()).sort((a, b) => a.date.localeCompare(b.date));
  },
  ['model-price-history-v1'],
  { revalidate: 1800, tags: ['models'] }
);

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ modelId: string }> }
) {
  const ip = getClientIp(req);
  if (!rateLimit.check(ip, 60, 'api:price-history')) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const { modelId } = await params;

  if (!isUuid(modelId)) {
    return NextResponse.json({ error: 'Valid Model ID is required' }, { status: 400 });
  }

  try {
    const history = await getModelPriceHistory(modelId);
    return NextResponse.json(
      { history },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=86400',
        },
      }
    );
  } catch (err) {
    console.error('Price history API error:', err);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

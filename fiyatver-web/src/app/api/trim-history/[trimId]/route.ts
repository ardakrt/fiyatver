import { prisma } from '@/lib/prisma';
import { NextRequest, NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { rateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request-ip';
import { isUuid } from '@/lib/auth-shared';

const getTrimPriceHistory = unstable_cache(
  async (trimId: string) => {
    const prices = await prisma.price.findMany({
      where: { trimId },
      orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
      select: {
        amount: true,
        campaignAmount: true,
        date: true,
      },
    });

    if (!prices.length) return [];

    const history: { date: string; amount: number }[] = [];
    let lastAmount: number | null = null;

    for (const price of prices) {
      const effectivePrice = price.campaignAmount ?? price.amount;
      if (!effectivePrice || effectivePrice <= 0) continue;

      if (effectivePrice !== lastAmount) {
        history.push({
          date: new Date(price.date).toISOString(),
          amount: effectivePrice,
        });
        lastAmount = effectivePrice;
      }
    }

    return history;
  },
  ['trim-price-history-v1'],
  { revalidate: 1800, tags: ['models'] }
);

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ trimId: string }> }
) {
  const ip = getClientIp(req);
  if (!rateLimit.check(ip, 60, 'api:trim-history')) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const { trimId } = await params;

  if (!isUuid(trimId)) {
    return NextResponse.json({ error: 'Valid Trim ID is required' }, { status: 400 });
  }

  try {
    const history = await getTrimPriceHistory(trimId);
    return NextResponse.json(
      { history },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=86400',
        },
      }
    );
  } catch (err) {
    console.error('Trim price history API error:', err);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

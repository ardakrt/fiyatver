import { NextRequest, NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { rateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request-ip';

interface FxRatesResponse {
  eurTry: number;
  usdTry: number;
  updatedAt: string;
  source: 'live' | 'reference';
}

function getFallbackFx(): FxRatesResponse {
  return {
    eurTry: 41.5,
    usdTry: 38.8,
    updatedAt: new Date().toISOString().slice(0, 10),
    source: 'reference',
  };
}

const getLiveFxRatesCached = unstable_cache(
  async (): Promise<FxRatesResponse> => {
    const [eurRes, usdRes] = await Promise.all([
      fetch('https://api.frankfurter.dev/v1/latest?base=EUR&symbols=TRY', {
        signal: AbortSignal.timeout(4000),
        next: { revalidate: 21600 },
      }),
      fetch('https://api.frankfurter.dev/v1/latest?base=USD&symbols=TRY', {
        signal: AbortSignal.timeout(4000),
        next: { revalidate: 21600 },
      }),
    ]);

    if (!eurRes.ok || !usdRes.ok) {
      throw new Error(`FX upstream HTTP error (${eurRes.status}/${usdRes.status})`);
    }

    const eurJson = (await eurRes.json()) as { rates?: { TRY?: number }; date?: string };
    const usdJson = (await usdRes.json()) as { rates?: { TRY?: number }; date?: string };
    const eurTry = Number(eurJson?.rates?.TRY);
    const usdTry = Number(usdJson?.rates?.TRY);
    if (!Number.isFinite(eurTry) || eurTry <= 10 || !Number.isFinite(usdTry) || usdTry <= 10) {
      throw new Error('Invalid FX payload');
    }

    return {
      eurTry,
      usdTry,
      updatedAt: eurJson.date || new Date().toISOString().slice(0, 10),
      source: 'live',
    };
  },
  ['fx-rates-try-v2'],
  { revalidate: 21600, tags: ['fx'] }
);

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  if (!rateLimit.check(ip, 90, 'api:fx')) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  try {
    const rates = await getLiveFxRatesCached();
    return NextResponse.json(rates, {
      headers: {
        'Cache-Control': 'public, s-maxage=21600, stale-while-revalidate=86400',
      },
    });
  } catch {
    return NextResponse.json(getFallbackFx(), {
      headers: {
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600',
      },
    });
  }
}

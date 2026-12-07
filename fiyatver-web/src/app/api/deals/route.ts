import { NextRequest, NextResponse } from 'next/server';
import { getDealsOverview } from '@/lib/deals';
import { rateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request-ip';

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  if (!rateLimit.check(ip, 60, 'api:deals')) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  try {
    const overview = await getDealsOverview();
    return NextResponse.json(overview, {
      headers: {
        'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=86400',
      },
    });
  } catch (error) {
    console.error('Deals API error:', error);
    return NextResponse.json(
      { error: 'Fırsatlar yüklenirken bir hata oluştu.' },
      { status: 500 }
    );
  }
}

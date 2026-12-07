import { NextRequest, NextResponse } from 'next/server';
import { getBrands } from '@/lib/brands';
import { rateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request-ip';

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  if (!rateLimit.check(ip, 60, 'api:brands')) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  try {
    const brands = await getBrands();
    return NextResponse.json(brands, {
      headers: {
        'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=86400',
      },
    });
  } catch (error) {
    console.error('Brands API Error:', error);
    return NextResponse.json(
      { error: 'Markaları getirirken bir hata oluştu.' },
      { status: 500 }
    );
  }
}

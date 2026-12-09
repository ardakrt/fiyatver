import { NextRequest, NextResponse } from 'next/server';
import { getModelsForBrand } from '@/lib/models';
import { rateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request-ip';

export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const ip = getClientIp(req);
  if (!rateLimit.check(ip, 60, 'api:models')) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const { slug } = await params;
  const cleanSlug = (slug || '').trim().toLowerCase();
  if (!cleanSlug || cleanSlug.length > 80 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(cleanSlug)) {
    return NextResponse.json([], { status: 400 });
  }

  const models = await getModelsForBrand(cleanSlug);

  if (models.length === 0) {
    return NextResponse.json([], {
      status: 404,
      headers: {
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=3600',
      },
    });
  }

  return NextResponse.json(models, {
    headers: {
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
}

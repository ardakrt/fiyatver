import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { rateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request-ip';
import { isUuid } from '@/lib/auth-shared';

const MAX_IDS = 40;

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  if (!rateLimit.check(ip, 90, 'api:favorites:resolve')) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const rawIds = req.nextUrl.searchParams.get('ids') || '';
  const ids = Array.from(
    new Set(
      rawIds
        .split(',')
        .map((s) => s.trim())
        .filter((s) => isUuid(s))
    )
  ).slice(0, MAX_IDS);

  if (ids.length === 0) {
    return NextResponse.json([], { headers: { 'Cache-Control': 'private, no-store' } });
  }

  try {
    const models = await prisma.model.findMany({
      where: {
        id: { in: ids },
        isActive: true,
        brand: { isActive: true },
      },
      select: {
        id: true,
        name: true,
        slug: true,
        imageUrl: true,
        bodyType: true,
        vehicleCategory: true,
        brand: { select: { name: true, slug: true } },
        _count: { select: { trims: { where: { isActive: true } } } },
        trims: {
          where: { isActive: true },
          orderBy: { name: 'asc' },
          select: {
            id: true,
            name: true,
            fuel: true,
            gear: true,
            engine: true,
            powerHp: true,
            wltpRangeKm: true,
            prices: {
              orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
              take: 1,
              select: { amount: true, campaignAmount: true, date: true },
            },
          },
        },
      },
    });

    const byId = new Map(models.map((m) => [m.id, m]));
    const ordered = ids
      .map((id) => byId.get(id))
      .filter((m): m is NonNullable<typeof m> => Boolean(m))
      .map((model) => ({
        id: `guest-${model.id}`,
        modelId: model.id,
        createdAt: new Date().toISOString(),
        model,
      }));

    return NextResponse.json(ordered, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (err) {
    console.error('[api/favorites/resolve] error:', err);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

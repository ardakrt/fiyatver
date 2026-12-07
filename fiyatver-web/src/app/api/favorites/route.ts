import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request-ip';

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  if (!rateLimit.check(ip, 60, 'api:favorites')) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const lite = req.nextUrl.searchParams.get('lite') === '1';

    if (lite) {
      const favorites = await prisma.favorite.findMany({
        where: {
          userId: user.id,
          model: { isActive: true, brand: { isActive: true } },
        },
        select: {
          id: true,
          modelId: true,
          model: {
            select: {
              id: true,
              name: true,
              slug: true,
              brand: { select: { name: true, slug: true } },
              _count: { select: { trims: { where: { isActive: true } } } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      return NextResponse.json(favorites, {
        headers: { 'Cache-Control': 'private, no-store' },
      });
    }

    const favorites = await prisma.favorite.findMany({
      where: {
        userId: user.id,
        model: { isActive: true, brand: { isActive: true } },
      },
      select: {
        id: true,
        modelId: true,
        createdAt: true,
        model: {
          select: {
            id: true,
            name: true,
            slug: true,
            imageUrl: true,
            brand: { select: { name: true, slug: true } },
            _count: { select: { trims: { where: { isActive: true } } } },
            trims: {
              where: { isActive: true },
              orderBy: { name: 'asc' },
              select: {
                id: true,
                name: true,
                prices: {
                  orderBy: { date: 'desc' },
                  take: 1,
                  select: { amount: true, campaignAmount: true, date: true },
                },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json(favorites, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (err) {
    console.error('API Favorites error:', err);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

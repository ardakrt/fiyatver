import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request-ip';
import { ensureSameOrigin } from '@/lib/request-origin';
import { isUuid } from '@/lib/auth-shared';

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  if (!rateLimit.check(ip, 90, 'api:alerts')) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { authenticated: false, alerts: [], notifications: [], unreadCount: 0 },
        { headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const [alerts, notifications] = await Promise.all([
      prisma.priceAlert.findMany({
        where: { userId: user.id, isActive: true, model: { isActive: true } },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          modelId: true,
          targetPrice: true,
          baselinePrice: true,
          triggeredAt: true,
          createdAt: true,
          model: {
            select: {
              name: true,
              slug: true,
              imageUrl: true,
              brand: { select: { name: true, slug: true } },
            },
          },
        },
      }),
      prisma.notification.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: {
          id: true,
          type: true,
          title: true,
          message: true,
          href: true,
          isRead: true,
          createdAt: true,
        },
      }),
    ]);

    const unreadCount = notifications.filter((n) => !n.isRead).length;

    return NextResponse.json(
      {
        authenticated: true,
        alerts,
        notifications,
        unreadCount,
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (err) {
    console.error('[api/alerts] GET error:', err);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const csrf = ensureSameOrigin(req);
  if (csrf) return csrf;

  const ip = getClientIp(req);
  if (!rateLimit.check(ip, 60, 'api:alerts:patch')) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await req.json().catch(() => ({}))) as { id?: string };

    if (body.id && isUuid(body.id)) {
      await prisma.notification.updateMany({
        where: { id: body.id, userId: user.id },
        data: { isRead: true },
      });
    } else {
      await prisma.notification.updateMany({
        where: { userId: user.id, isRead: false },
        data: { isRead: true },
      });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[api/alerts] PATCH error:', err);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

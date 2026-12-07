import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request-ip';
import { isUuid } from '@/lib/auth-shared';

const MAX_MODEL_IDS = 100;

export async function GET(request: NextRequest) {
  const ip = getClientIp(request);
  if (!rateLimit.check(ip, 120, 'api:favorites:check')) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const all = searchParams.get('all') === '1' || searchParams.get('all') === 'true';
    const modelId = searchParams.get('modelId');
    const modelIdsParam = searchParams.get('modelIds');

    if (!all && !modelId && !modelIdsParam) {
      return NextResponse.json({ error: 'Model ID required' }, { status: 400 });
    }

    const user = await getCurrentUser();

    if (!user) {
      if (all || modelIdsParam) {
        return NextResponse.json({ favorites: {} });
      }
      return NextResponse.json({ isFavorite: false });
    }

    if (all) {
      const favorites = await prisma.favorite.findMany({
        where: { userId: user.id },
        select: { modelId: true },
      });
      const favoriteMap = Object.fromEntries(
        favorites.map((favorite) => [favorite.modelId, true])
      );
      return NextResponse.json({ favorites: favoriteMap });
    }

    if (modelIdsParam) {
      const modelIds = Array.from(
        new Set(
          modelIdsParam
            .split(',')
            .map((id) => id.trim())
            .filter((id) => isUuid(id))
        )
      ).slice(0, MAX_MODEL_IDS);

      if (modelIds.length === 0) {
        return NextResponse.json({ favorites: {} });
      }

      const favorites = await prisma.favorite.findMany({
        where: {
          userId: user.id,
          modelId: { in: modelIds },
        },
        select: { modelId: true },
      });

      const favoriteMap = Object.fromEntries(
        favorites.map((favorite) => [favorite.modelId, true])
      );

      return NextResponse.json({ favorites: favoriteMap });
    }

    if (!modelId || !isUuid(modelId)) {
      return NextResponse.json({ error: 'Invalid Model ID' }, { status: 400 });
    }

    const favorite = await prisma.favorite.findUnique({
      where: {
        userId_modelId: {
          userId: user.id,
          modelId,
        },
      },
      select: { id: true },
    });

    return NextResponse.json({ isFavorite: !!favorite });
  } catch {
    return NextResponse.json({ isFavorite: false, favorites: {} });
  }
}

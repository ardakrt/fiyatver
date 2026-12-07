import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { ensureSameOrigin } from '@/lib/request-origin';
import { rateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request-ip';
import { isUuid } from '@/lib/auth-shared';

const MAX_SYNC_IDS = 40;

export async function POST(req: NextRequest) {
  const csrf = ensureSameOrigin(req);
  if (csrf) return csrf;

  const ip = getClientIp(req);
  if (!rateLimit.check(ip, 20, 'api:favorites:sync')) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: { modelIds?: unknown };
  try {
    body = (await req.json()) as { modelIds?: unknown };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const rawList = Array.isArray(body.modelIds) ? body.modelIds : [];
  const validIds = Array.from(
    new Set(
      rawList
        .filter((x): x is string => typeof x === 'string' && isUuid(x))
    )
  ).slice(0, MAX_SYNC_IDS);

  if (validIds.length === 0) {
    return NextResponse.json({ ok: true, mergedCount: 0 });
  }

  try {
    const activeModels = await prisma.model.findMany({
      where: {
        id: { in: validIds },
        isActive: true,
        brand: { isActive: true },
      },
      select: { id: true },
    });

    if (activeModels.length === 0) {
      return NextResponse.json({ ok: true, mergedCount: 0 });
    }

    const res = await prisma.favorite.createMany({
      data: activeModels.map((m) => ({ userId: user.id, modelId: m.id })),
      skipDuplicates: true,
    });

    revalidatePath('/favorilerim');
    return NextResponse.json({ ok: true, mergedCount: res.count });
  } catch (err) {
    console.error('[api/favorites/sync] error:', err);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

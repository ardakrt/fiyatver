import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdminUser } from '@/lib/admin-guard';

export async function GET(req: NextRequest) {
  const check = await requireAdminUser();
  if (!check.ok) return check.response;

  const q = (req.nextUrl.searchParams.get('q') ?? '').trim().slice(0, 80);
  if (q.length < 2) return NextResponse.json({ models: [] });

  const terms = q.split(/\s+/).filter(Boolean).slice(0, 4);
  const models = await prisma.model.findMany({
    where: {
      AND: terms.map((t) => ({
        OR: [
          { name: { contains: t, mode: 'insensitive' as const } },
          { brand: { name: { contains: t, mode: 'insensitive' as const } } },
        ],
      })),
    },
    select: { id: true, name: true, brand: { select: { name: true } } },
    orderBy: [{ isActive: 'desc' }, { brand: { name: 'asc' } }, { name: 'asc' }],
    take: 10,
  });

  return NextResponse.json(
    { models: models.map((m) => ({ id: m.id, name: m.name, brand: m.brand.name })) },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}

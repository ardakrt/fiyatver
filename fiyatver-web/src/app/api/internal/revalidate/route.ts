import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { rateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request-ip';

function verifyCronSecret(request: NextRequest): { ok: boolean; status: number; error?: string } {
  const configured = process.env.CRON_SECRET?.trim();
  if (!configured || configured.length < 16) {
    return { ok: false, status: 503, error: 'CRON_SECRET is not configured' };
  }

  const authHeader = request.headers.get('authorization') || '';
  const bearer = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const candidate = bearer || request.headers.get('x-cron-secret')?.trim() || '';

  if (!candidate) {
    return { ok: false, status: 401, error: 'Missing authorization token' };
  }

  const a = Buffer.from(configured, 'utf-8');
  const b = Buffer.from(candidate, 'utf-8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, status: 401, error: 'Invalid authorization token' };
  }

  return { ok: true, status: 200 };
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  if (!rateLimit.check(ip, 30, 'api:internal:revalidate')) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const check = verifyCronSecret(request);
  if (!check.ok) {
    return NextResponse.json({ error: check.error }, { status: check.status });
  }

  const immediate = { expire: 0 } as const;
  revalidateTag('search', immediate);
  revalidateTag('models', immediate);
  revalidateTag('brands', immediate);
  revalidateTag('motos', immediate);
  revalidateTag('stats', immediate);
  revalidateTag('deals', immediate);
  revalidateTag('recommend', immediate);
  revalidateTag('seo-categories', immediate);
  revalidateTag('price-changes', immediate);
  revalidateTag('fx', immediate);

  revalidatePath('/');
  revalidatePath('/markalar');
  revalidatePath('/fiyat-degisimleri');
  revalidatePath('/firsatlar');
  revalidatePath('/piyasa');
  revalidatePath('/arac-oner');
  revalidatePath('/maliyet');
  revalidatePath('/karsilastir');
  revalidatePath('/fiyatlar', 'layout');
  revalidatePath('/motosiklet', 'layout');
  revalidatePath('/kategori', 'layout');
  revalidatePath('/sitemap.xml');

  return NextResponse.json({
    revalidated: true,
    timestamp: new Date().toISOString(),
  });
}

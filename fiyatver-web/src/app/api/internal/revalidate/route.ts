import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';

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
  const check = verifyCronSecret(request);
  if (!check.ok) {
    return NextResponse.json({ error: check.error }, { status: check.status });
  }

  revalidateTag('search', 'max');
  revalidateTag('models', 'max');
  revalidateTag('brands', 'max');
  revalidateTag('stats', 'max');
  revalidateTag('deals', 'max');
  revalidateTag('recommend', 'max');
  revalidateTag('seo-categories', 'max');
  revalidateTag('price-changes', 'max');

  revalidatePath('/');
  revalidatePath('/markalar');
  revalidatePath('/fiyat-degisimleri');
  revalidatePath('/firsatlar');
  revalidatePath('/piyasa');
  revalidatePath('/arac-oner');
  revalidatePath('/maliyet');
  revalidatePath('/karsilastir');
  revalidatePath('/fiyatlar', 'layout');
  revalidatePath('/kategori', 'layout');
  revalidatePath('/sitemap.xml');

  return NextResponse.json({
    revalidated: true,
    timestamp: new Date().toISOString(),
  });
}

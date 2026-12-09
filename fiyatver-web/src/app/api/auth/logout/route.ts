import { NextRequest, NextResponse } from 'next/server';
import { revokeCurrentSession } from '@/lib/auth';
import { ensureSameOrigin } from '@/lib/request-origin';
import { rateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request-ip';

export async function POST(req: NextRequest) {
  const csrf = ensureSameOrigin(req);
  if (csrf) return csrf;

  const ip = getClientIp(req);
  if (!rateLimit.check(ip, 30, 'api:auth:logout')) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  await revokeCurrentSession();
  return NextResponse.json(
    { ok: true },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}

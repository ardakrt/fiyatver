import { NextRequest, NextResponse } from 'next/server';
import { revokeCurrentSession } from '@/lib/auth';
import { ensureSameOrigin } from '@/lib/request-origin';

export async function POST(req: NextRequest) {
  const csrf = ensureSameOrigin(req);
  if (csrf) return csrf;

  await revokeCurrentSession();
  return NextResponse.json(
    { ok: true },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}

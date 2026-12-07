import { NextRequest, NextResponse } from 'next/server';
import { resolveTrustedOriginFromHeaders } from '@/lib/server-origin';

function parseOrigin(value: string | null): string | null {
  if (!value) {
    return null;
  }

  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

export function ensureSameOrigin(request: NextRequest): NextResponse | null {
  const expectedOrigin = resolveTrustedOriginFromHeaders(request.headers, request.url);
  const origin = parseOrigin(request.headers.get('origin'));

  if (origin === expectedOrigin) {
    return null;
  }

  const referer = parseOrigin(request.headers.get('referer'));
  if (!origin && referer === expectedOrigin) {
    return null;
  }

  return NextResponse.json({ error: 'Invalid origin' }, { status: 403 });
}

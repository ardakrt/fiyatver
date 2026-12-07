import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { hasAdminRole } from '@/lib/authz';
import { rateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request-ip';

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  if (!rateLimit.check(ip, 90, 'api:auth:me')) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { authenticated: false, isAdmin: false, user: null },
        { headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const isAdmin = hasAdminRole(user);

    return NextResponse.json(
      { authenticated: true, isAdmin, user },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch {
    return NextResponse.json(
      { authenticated: false, isAdmin: false, user: null },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  }
}

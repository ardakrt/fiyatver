import { NextResponse, type NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
  hashSessionToken,
  SESSION_COOKIE_NAME,
  SESSION_HINT_COOKIE_NAME,
} from '@/lib/auth';
import { hasAdminRole } from '@/lib/authz';
import { resolveTrustedOriginFromHeaders } from '@/lib/server-origin';

const PUBLIC_READONLY_API_PREFIXES = [
  '/api/brands',
  '/api/models',
  '/api/trims',
  '/api/search',
  '/api/price-history',
  '/api/trim-history',
  '/api/latest',
  '/api/deals',
  '/api/fx',
  '/api/internal/revalidate',
];

function isProtectedApiPath(pathname: string): boolean {
  return (
    pathname.startsWith('/api/admin') ||
    pathname === '/api/health' ||
    pathname === '/api/server-metrics'
  );
}

function isAdminOnlyPath(pathname: string): boolean {
  return isProtectedApiPath(pathname) || pathname.startsWith('/admin');
}

function isProtectedPath(pathname: string): boolean {
  return isAdminOnlyPath(pathname) || pathname.startsWith('/profil');
}

function isPublicReadonlyApi(pathname: string): boolean {
  return PUBLIC_READONLY_API_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function isSecureRequest(request: NextRequest): boolean {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_INSECURE_COOKIES !== 'true') {
    return true;
  }
  const trustProxy =
    process.env.TRUST_PROXY_IP_HEADERS === 'true' ||
    process.env.TRUST_PROXY_IP_HEADERS === '1';
  if (trustProxy) {
    const parts = (request.headers.get('x-forwarded-proto') || '')
      .split(',')
      .map((p) => p.trim().toLowerCase())
      .filter(Boolean);
    const last = parts[parts.length - 1];
    if (last === 'https') return true;
    if (last === 'http') return false;
  }
  return request.nextUrl.protocol === 'https:';
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isPublicReadonlyApi(pathname)) {
    return NextResponse.next();
  }

  const rawToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const hasSessionCookie = Boolean(rawToken && rawToken.length >= 16 && rawToken.length <= 256);
  const hasHintCookie = request.cookies.get(SESSION_HINT_COOKIE_NAME)?.value === '1';

  const protectedRoute = isProtectedPath(pathname);
  if (!protectedRoute) {
    // Sync client-readable session presence hint for already logged-in users without touching anonymous traffic
    if (hasSessionCookie && !hasHintCookie) {
      const res = NextResponse.next();
      res.cookies.set(SESSION_HINT_COOKIE_NAME, '1', {
        httpOnly: false,
        sameSite: 'lax',
        secure: isSecureRequest(request),
        path: '/',
      });
      return res;
    }
    if (!hasSessionCookie && hasHintCookie) {
      const res = NextResponse.next();
      res.cookies.set(SESSION_HINT_COOKIE_NAME, '', {
        httpOnly: false,
        sameSite: 'lax',
        secure: isSecureRequest(request),
        path: '/',
        maxAge: 0,
      });
      return res;
    }
    return NextResponse.next();
  }

  if (!hasSessionCookie || !rawToken) {
    if (isProtectedApiPath(pathname)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const origin = resolveTrustedOriginFromHeaders(request.headers, request.url);
    const loginUrl = new URL('/login', origin);
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  let validUser = false;
  let isAdmin = false;
  try {
    const tokenHash = hashSessionToken(rawToken);
    const session = await prisma.session.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        expiresAt: true,
        profile: { select: { role: true } },
      },
    });
    if (session && session.expiresAt.getTime() > Date.now()) {
      validUser = true;
      isAdmin = hasAdminRole(session.profile);
    }
  } catch (err) {
    console.error('[proxy] session lookup failed:', err);
  }

  if (!validUser) {
    if (isProtectedApiPath(pathname)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const origin = resolveTrustedOriginFromHeaders(request.headers, request.url);
    const loginUrl = new URL('/login', origin);
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (isAdminOnlyPath(pathname) && !isAdmin) {
    if (isProtectedApiPath(pathname)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    const origin = resolveTrustedOriginFromHeaders(request.headers, request.url);
    return NextResponse.redirect(new URL('/', origin));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|media|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)',
  ],
};

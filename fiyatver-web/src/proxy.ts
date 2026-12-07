import { NextResponse, type NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { hashSessionToken, SESSION_COOKIE_NAME } from '@/lib/auth';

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

function isProtectedPath(pathname: string): boolean {
  return (
    isProtectedApiPath(pathname) ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/profil')
  );
}

function isPublicReadonlyApi(pathname: string): boolean {
  return PUBLIC_READONLY_API_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isPublicReadonlyApi(pathname)) {
    return NextResponse.next();
  }

  const protectedRoute = isProtectedPath(pathname);
  if (!protectedRoute) {
    return NextResponse.next();
  }

  const rawToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken || rawToken.length < 16 || rawToken.length > 256) {
    if (isProtectedApiPath(pathname)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  let validUser = false;
  try {
    const tokenHash = hashSessionToken(rawToken);
    const session = await prisma.session.findUnique({
      where: { tokenHash },
      select: { id: true, expiresAt: true },
    });
    validUser = Boolean(session && session.expiresAt.getTime() > Date.now());
  } catch (err) {
    console.error('[proxy] session lookup failed:', err);
  }

  if (!validUser) {
    if (isProtectedApiPath(pathname)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|media|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)',
  ],
};

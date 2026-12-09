import { NextRequest, NextResponse } from 'next/server';
import { sanitizeNextPath } from '@/lib/auth-shared';
import {
  GOOGLE_CALLBACK_PATH,
  GOOGLE_OAUTH_COOKIE,
  GOOGLE_OAUTH_COOKIE_MAX_AGE,
  buildGoogleAuthUrl,
  createOAuthState,
  encodeOAuthState,
  getGoogleOAuthConfig,
} from '@/lib/google-oauth';
import { rateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request-ip';
import { resolveTrustedOriginFromHeaders } from '@/lib/server-origin';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const origin = resolveTrustedOriginFromHeaders(req.headers, req.url);

  const config = getGoogleOAuthConfig();
  if (!config) {
    return NextResponse.redirect(new URL('/login?error=google_auth_disabled', origin));
  }

  const ip = getClientIp(req);
  if (!rateLimit.check(ip, 20, 'auth:google:start', 10 * 60 * 1000)) {
    return NextResponse.redirect(new URL('/login?error=too_many_attempts', origin));
  }

  const next = sanitizeNextPath(req.nextUrl.searchParams.get('next'));
  const oauth = createOAuthState(next);
  const redirectUri = `${origin}${GOOGLE_CALLBACK_PATH}`;

  const res = NextResponse.redirect(buildGoogleAuthUrl(config, redirectUri, oauth));
  res.cookies.set(GOOGLE_OAUTH_COOKIE, encodeOAuthState(oauth, config.clientSecret), {
    httpOnly: true,
    sameSite: 'lax',
    secure: origin.startsWith('https://') || process.env.NODE_ENV === 'production',
    path: '/api/auth/google',
    maxAge: GOOGLE_OAUTH_COOKIE_MAX_AGE,
  });
  res.headers.set('Cache-Control', 'no-store');
  return res;
}

import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { createSessionForUser } from '@/lib/auth';
import { sanitizeNextPath } from '@/lib/auth-shared';
import {
  EmailNotVerifiedError,
  GOOGLE_CALLBACK_PATH,
  GOOGLE_OAUTH_COOKIE,
  type GoogleIdentity,
  decodeOAuthState,
  exchangeCodeForIdentity,
  getGoogleOAuthConfig,
  safeEqual,
} from '@/lib/google-oauth';
import { rateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request-ip';
import { resolveTrustedOriginFromHeaders } from '@/lib/server-origin';

export const dynamic = 'force-dynamic';

function defaultAvatar(label: string): string {
  return `https://ui-avatars.com/api/?name=${encodeURIComponent(label)}&background=random`;
}

/** Find the profile for a Google identity, linking by verified e-mail or creating it. */
async function upsertGoogleProfile(identity: GoogleIdentity): Promise<string> {
  const byGoogle = await prisma.profile.findUnique({
    where: { googleId: identity.sub },
    select: { id: true },
  });
  if (byGoogle) return byGoogle.id;

  const byEmail = await prisma.profile.findUnique({
    where: { email: identity.email },
    select: { id: true, googleId: true, fullName: true },
  });
  if (byEmail) {
    if (byEmail.googleId && byEmail.googleId !== identity.sub) {
      // E-mail already bound to a different Google account – refuse silent re-linking.
      throw new Error('email linked to another google account');
    }
    await prisma.profile.update({
      where: { id: byEmail.id },
      data: {
        googleId: identity.sub,
        ...(byEmail.fullName ? {} : identity.name ? { fullName: identity.name } : {}),
      },
    });
    return byEmail.id;
  }

  try {
    const created = await prisma.profile.create({
      data: {
        email: identity.email,
        googleId: identity.sub,
        passwordHash: null,
        fullName: identity.name,
        avatarUrl: defaultAvatar(identity.name || identity.email.split('@')[0] || 'U'),
        role: 'user',
      },
      select: { id: true },
    });
    return created.id;
  } catch (err) {
    // Concurrent first login for the same account – re-read the winner.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      const existing = await prisma.profile.findFirst({
        where: { OR: [{ googleId: identity.sub }, { email: identity.email }] },
        select: { id: true },
      });
      if (existing) return existing.id;
    }
    throw err;
  }
}

export async function GET(req: NextRequest) {
  const origin = resolveTrustedOriginFromHeaders(req.headers, req.url);
  const fail = (code: string) => {
    const res = NextResponse.redirect(new URL(`/login?error=${code}`, origin));
    res.cookies.set(GOOGLE_OAUTH_COOKIE, '', { path: '/api/auth/google', maxAge: 0 });
    res.headers.set('Cache-Control', 'no-store');
    return res;
  };

  const config = getGoogleOAuthConfig();
  if (!config) return fail('google_auth_disabled');

  const ip = getClientIp(req);
  if (!rateLimit.check(ip, 20, 'auth:google:callback', 10 * 60 * 1000)) {
    return fail('too_many_attempts');
  }

  const params = req.nextUrl.searchParams;
  if (params.get('error')) {
    // User closed the consent screen or denied access
    return fail(params.get('error') === 'access_denied' ? 'google_auth_cancelled' : 'google_auth_failed');
  }

  const oauth = decodeOAuthState(req.cookies.get(GOOGLE_OAUTH_COOKIE)?.value);
  const code = params.get('code');
  const state = params.get('state');
  if (!oauth || !code || !state || code.length > 2048 || !safeEqual(state, oauth.state)) {
    return fail('auth_callback_failed');
  }

  let identity: GoogleIdentity;
  try {
    identity = await exchangeCodeForIdentity(config, `${origin}${GOOGLE_CALLBACK_PATH}`, code, oauth);
  } catch (err) {
    if (err instanceof EmailNotVerifiedError) return fail('google_email_unverified');
    console.error('[auth/google] token exchange failed:', err instanceof Error ? err.message : err);
    return fail('google_auth_failed');
  }

  try {
    const userId = await upsertGoogleProfile(identity);
    await createSessionForUser(userId, { remember: true });
  } catch (err) {
    console.error('[auth/google] profile/session error:', err instanceof Error ? err.message : err);
    return fail('google_auth_failed');
  }

  let nextPath = sanitizeNextPath(oauth.next);
  if (/^\/(login|register|forgot-password|reset-password)(\/|\?|$)/.test(nextPath)) nextPath = '/';
  const target = new URL(nextPath, origin);
  target.searchParams.set('logged_in', '1');
  const res = NextResponse.redirect(target);
  res.cookies.set(GOOGLE_OAUTH_COOKIE, '', { path: '/api/auth/google', maxAge: 0 });
  res.headers.set('Cache-Control', 'no-store');
  return res;
}

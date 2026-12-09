import crypto from 'node:crypto';

/**
 * Minimal Google OpenID Connect (Authorization Code + PKCE) helper.
 *
 * The ID token is obtained directly from Google's token endpoint over TLS using our
 * client secret, so per OIDC Core §3.1.3.7 the TLS channel authenticates the issuer;
 * we still validate iss / aud / exp / nonce / email_verified claims.
 */

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);

export const GOOGLE_OAUTH_COOKIE = 'fv_google_oauth';
export const GOOGLE_OAUTH_COOKIE_MAX_AGE = 10 * 60; // 10 minutes
export const GOOGLE_CALLBACK_PATH = '/api/auth/google/callback';

export interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
}

export interface GoogleOAuthState {
  state: string;
  verifier: string;
  nonce: string;
  next: string;
}

export interface GoogleIdentity {
  sub: string;
  email: string;
  name: string | null;
}

export function getGoogleOAuthConfig(): GoogleOAuthConfig | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function createOAuthState(next: string): GoogleOAuthState {
  return { state: randomToken(), verifier: randomToken(48), nonce: randomToken(), next };
}

function deriveOAuthStateKey(secret: string): Buffer {
  return Buffer.from(
    crypto.hkdfSync(
      'sha256',
      Buffer.from(secret, 'utf-8'),
      Buffer.from('fiyatver-google-oauth-state-salt-v1', 'utf-8'),
      Buffer.from('fv_google_oauth_cookie_mac', 'utf-8'),
      32
    )
  );
}

export function encodeOAuthState(value: GoogleOAuthState, signingSecret: string): string {
  const payload = Buffer.from(JSON.stringify(value), 'utf-8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', deriveOAuthStateKey(signingSecret))
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function decodeOAuthState(
  raw: string | undefined,
  signingSecret: string
): GoogleOAuthState | null {
  if (!raw || raw.length > 2048) return null;
  const dotIdx = raw.lastIndexOf('.');
  if (dotIdx <= 0) return null;
  const payload = raw.slice(0, dotIdx);
  const providedSig = raw.slice(dotIdx + 1);
  if (!payload || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', deriveOAuthStateKey(signingSecret))
    .update(payload)
    .digest('base64url');
  if (!safeEqual(providedSig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8'));
    if (
      parsed &&
      typeof parsed.state === 'string' &&
      typeof parsed.verifier === 'string' &&
      typeof parsed.nonce === 'string' &&
      typeof parsed.next === 'string'
    ) {
      return parsed as GoogleOAuthState;
    }
  } catch {
    // fall through
  }
  return null;
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a, 'utf-8');
  const bb = Buffer.from(b, 'utf-8');
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

export function buildGoogleAuthUrl(
  config: GoogleOAuthConfig,
  redirectUri: string,
  oauth: GoogleOAuthState
): string {
  const challenge = crypto.createHash('sha256').update(oauth.verifier).digest('base64url');
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state: oauth.state,
    nonce: oauth.nonce,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
    include_granted_scopes: 'true',
  });
  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf-8'));
  } catch {
    return null;
  }
}

export async function exchangeCodeForIdentity(
  config: GoogleOAuthConfig,
  redirectUri: string,
  code: string,
  oauth: GoogleOAuthState
): Promise<GoogleIdentity> {
  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
      code_verifier: oauth.verifier,
    }),
    signal: AbortSignal.timeout(10_000),
    cache: 'no-store',
  });

  const body = (await res.json().catch(() => null)) as { id_token?: string; error?: string } | null;
  if (!res.ok || !body?.id_token) {
    throw new Error(`token exchange failed: HTTP ${res.status} ${body?.error ?? ''}`.trim());
  }

  const claims = decodeJwtPayload(body.id_token);
  if (!claims) throw new Error('id_token could not be decoded');

  const nowSec = Math.floor(Date.now() / 1000);
  if (!GOOGLE_ISSUERS.has(String(claims.iss))) throw new Error('invalid issuer');
  const aud = claims.aud;
  const audOk = Array.isArray(aud)
    ? aud.includes(config.clientId) && claims.azp === config.clientId
    : aud === config.clientId;
  if (!audOk) throw new Error('invalid audience');
  if (typeof claims.exp !== 'number' || claims.exp < nowSec - 60) throw new Error('id_token expired');
  if (typeof claims.nonce !== 'string' || !safeEqual(claims.nonce, oauth.nonce)) {
    throw new Error('nonce mismatch');
  }
  if (claims.email_verified !== true && claims.email_verified !== 'true') {
    throw new EmailNotVerifiedError();
  }

  const sub = typeof claims.sub === 'string' ? claims.sub : '';
  const email = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : '';
  if (!sub || !email) throw new Error('id_token missing sub/email');

  const name = typeof claims.name === 'string' ? claims.name.trim().slice(0, 100) || null : null;
  return { sub, email, name };
}

export class EmailNotVerifiedError extends Error {
  constructor() {
    super('google email not verified');
    this.name = 'EmailNotVerifiedError';
  }
}

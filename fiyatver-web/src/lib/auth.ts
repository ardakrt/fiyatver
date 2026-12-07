import { cache } from 'react';
import crypto from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { prisma } from '@/lib/prisma';

export const SESSION_COOKIE_NAME = 'fv_session';
const SESSION_TTL_REMEMBER_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const SESSION_TTL_DEFAULT_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;

export interface AuthUser {
  id: string;
  email: string;
  fullName: string | null;
  role: 'admin' | 'user';
  avatarUrl: string | null;
  createdAt: string;
}

export interface SessionDeviceInfo {
  id: string;
  deviceLabel: string;
  userAgent: string | null;
  createdAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export function parseUserAgentLabel(ua: string | null | undefined): string {
  if (!ua) return 'Bilinmeyen Tarayıcı';
  const low = ua.toLowerCase();

  let browser = 'Tarayıcı';
  if (low.includes('edg/')) browser = 'Edge';
  else if (low.includes('opr/') || low.includes('opera')) browser = 'Opera';
  else if (low.includes('firefox/')) browser = 'Firefox';
  else if (low.includes('chrome/') || low.includes('crios/')) browser = 'Chrome';
  else if (low.includes('safari/')) browser = 'Safari';

  let os = '';
  if (low.includes('iphone')) os = 'iPhone';
  else if (low.includes('ipad')) os = 'iPad';
  else if (low.includes('android')) os = 'Android';
  else if (low.includes('windows')) os = 'Windows';
  else if (low.includes('mac os x') || low.includes('macintosh')) os = 'macOS';
  else if (low.includes('linux')) os = 'Linux';

  return os ? `${browser} · ${os}` : browser;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('hex')}$${derived.toString('hex')}`;
}

export function verifyPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;

  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  if (!Number.isFinite(N) || !Number.isFinite(r) || !Number.isFinite(p)) return false;

  try {
    const salt = Buffer.from(parts[4], 'hex');
    const expected = Buffer.from(parts[5], 'hex');
    if (salt.length < 8 || expected.length !== SCRYPT_KEYLEN) return false;
    const derived = crypto.scryptSync(password, salt, expected.length, { N, r, p });
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

async function isSecureCookieContext(): Promise<boolean> {
  try {
    const hdrs = await headers();
    const forwardedProto = hdrs.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
    if (forwardedProto === 'https') return true;
    if (forwardedProto === 'http') return false;
    const host = (hdrs.get('host') || '').toLowerCase();
    if (host.startsWith('localhost') || host.startsWith('127.0.0.1')) return false;
    return process.env.NODE_ENV === 'production';
  } catch {
    return process.env.NODE_ENV === 'production';
  }
}

export async function createSessionForUser(
  userId: string,
  opts?: { remember?: boolean; userAgent?: string | null }
): Promise<string> {
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(token);
  const remember = Boolean(opts?.remember);
  const ttlMs = remember ? SESSION_TTL_REMEMBER_MS : SESSION_TTL_DEFAULT_MS;
  const expiresAt = new Date(Date.now() + ttlMs);

  let ua = opts?.userAgent ?? null;
  if (ua === null) {
    try {
      const hdrs = await headers();
      ua = hdrs.get('user-agent')?.slice(0, 255) ?? null;
    } catch {
      ua = null;
    }
  }

  // Lazily prune expired sessions for this user to keep the Session table clean
  await prisma.session
    .deleteMany({
      where: { userId, expiresAt: { lte: new Date() } },
    })
    .catch(() => {});

  await prisma.session.create({
    data: {
      tokenHash,
      userId,
      expiresAt,
      userAgent: ua,
    },
  });

  const cookieStore = await cookies();
  const secure = await isSecureCookieContext();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    ...(remember ? { maxAge: Math.floor(ttlMs / 1000) } : {}),
  });

  return tokenHash;
}

export async function getCurrentSessionTokenHash(): Promise<string | null> {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!raw || raw.length < 16 || raw.length > 256) return null;
    return hashSessionToken(raw);
  } catch {
    return null;
  }
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  const secure = await isSecureCookieContext();
  cookieStore.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: 0,
  });
}

export async function revokeCurrentSession(): Promise<void> {
  const tokenHash = await getCurrentSessionTokenHash();
  if (tokenHash) {
    await prisma.session.deleteMany({ where: { tokenHash } }).catch(() => {});
  }
  await clearSessionCookie();
}

export async function revokeOtherSessions(userId: string): Promise<number> {
  const currentHash = await getCurrentSessionTokenHash();
  const res = await prisma.session.deleteMany({
    where: {
      userId,
      ...(currentHash ? { NOT: { tokenHash: currentHash } } : {}),
    },
  });
  return res.count;
}

export async function revokeSessionById(userId: string, sessionId: string): Promise<boolean> {
  const res = await prisma.session.deleteMany({
    where: { id: sessionId, userId },
  });
  return res.count > 0;
}

export async function getUserSessions(userId: string): Promise<SessionDeviceInfo[]> {
  const currentHash = await getCurrentSessionTokenHash();
  const now = new Date();
  const rows = await prisma.session.findMany({
    where: {
      userId,
      expiresAt: { gt: now },
    },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      tokenHash: true,
      userAgent: true,
      createdAt: true,
      expiresAt: true,
    },
  });

  return rows.map((row) => ({
    id: row.id,
    deviceLabel: parseUserAgentLabel(row.userAgent),
    userAgent: row.userAgent,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    isCurrent: Boolean(currentHash && row.tokenHash === currentHash),
  }));
}

export async function revokeAllUserSessions(userId: string): Promise<void> {
  await prisma.session.deleteMany({ where: { userId } });
}

export const getCurrentUser = cache(async (): Promise<AuthUser | null> => {
  const tokenHash = await getCurrentSessionTokenHash();
  if (!tokenHash) return null;

  try {
    const session = await prisma.session.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        expiresAt: true,
        profile: {
          select: {
            id: true,
            email: true,
            fullName: true,
            role: true,
            avatarUrl: true,
            createdAt: true,
          },
        },
      },
    });

    if (!session || !session.profile) return null;

    if (session.expiresAt.getTime() <= Date.now()) {
      await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
      return null;
    }

    const role = session.profile.role?.trim().toLowerCase() === 'admin' ? 'admin' : 'user';
    return {
      id: session.profile.id,
      email: session.profile.email,
      fullName: session.profile.fullName,
      role,
      avatarUrl: session.profile.avatarUrl,
      createdAt: session.profile.createdAt.toISOString(),
    };
  } catch (err) {
    console.error('[auth] getCurrentUser failed:', err);
    return null;
  }
});

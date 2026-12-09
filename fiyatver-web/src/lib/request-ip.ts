import type { NextRequest } from 'next/server';
import { headers } from 'next/headers';

const TRUST_PROXY_IP_HEADERS =
  process.env.TRUST_PROXY_IP_HEADERS === 'true' ||
  process.env.TRUST_PROXY_IP_HEADERS === '1';

function isLikelyIp(value: string): boolean {
  return value.length <= 64 && /^[a-fA-F0-9:.]+$/.test(value);
}

function parseSingleIp(value: string | null, pickRightmost = false): string | null {
  if (!value) {
    return null;
  }

  const parts = value
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length === 0) {
    return null;
  }

  const candidate = pickRightmost ? parts[parts.length - 1] : parts[0];
  if (!candidate || !isLikelyIp(candidate)) {
    return null;
  }

  return candidate;
}

export function getClientIpFromHeaders(headerGetter: { get(name: string): string | null }): string {
  if (process.env.VERCEL) {
    const vercelIp =
      parseSingleIp(headerGetter.get('x-vercel-forwarded-for')) ??
      parseSingleIp(headerGetter.get('x-real-ip')) ??
      parseSingleIp(headerGetter.get('x-forwarded-for'), true);

    if (vercelIp) return vercelIp;
  }

  if (process.env.CF_PAGES || process.env.CLOUDFLARE_ENV) {
    const cloudflareIp = parseSingleIp(headerGetter.get('cf-connecting-ip'));
    if (cloudflareIp) return cloudflareIp;
  }

  if (process.env.FLY_APP_NAME) {
    const flyIp = parseSingleIp(headerGetter.get('fly-client-ip'));
    if (flyIp) return flyIp;
  }

  if (TRUST_PROXY_IP_HEADERS) {
    // Prefer X-Real-IP set by trusted reverse proxy (e.g., Nginx/Caddy);
    // otherwise take the rightmost X-Forwarded-For hop added by our proxy (cannot be spoofed by client prefix).
    const realIp = parseSingleIp(headerGetter.get('x-real-ip'));
    if (realIp) return realIp;

    const forwardedIp = parseSingleIp(headerGetter.get('x-forwarded-for'), true);
    if (forwardedIp) return forwardedIp;
  }

  return '127.0.0.1';
}

export function getClientIp(req: NextRequest): string {
  return getClientIpFromHeaders(req.headers);
}

export async function getServerActionClientIp(): Promise<string> {
  try {
    const h = await headers();
    return getClientIpFromHeaders(h);
  } catch {
    return '127.0.0.1';
  }
}

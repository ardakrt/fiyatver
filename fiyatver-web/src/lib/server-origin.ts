import { headers } from 'next/headers';

const HOST_HEADER_PATTERN = /^[a-z0-9.-]+(?::\d{1,5})?$/i;
const TRUST_PROXY_HEADERS =
  process.env.TRUST_PROXY_IP_HEADERS === 'true' ||
  process.env.TRUST_PROXY_IP_HEADERS === '1';

function parseConfiguredSiteOrigin(): string | null {
  const candidate = (process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || '').trim();
  if (!candidate) return null;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.origin;
    }
  } catch {
    // ignore invalid URL
  }
  return null;
}

function normalizeHost(rawHost: string | null): string | null {
  if (!rawHost) return null;
  const parts = rawHost
    .split(',')
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);
  const candidate = parts[parts.length - 1];
  if (!candidate || candidate.length > 255 || !HOST_HEADER_PATTERN.test(candidate)) {
    return null;
  }
  return candidate;
}

function normalizeProto(rawProto: string | null, host: string): 'http' | 'https' {
  const parts = (rawProto || '')
    .split(',')
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);
  const candidate = parts[parts.length - 1];
  if (candidate === 'http' || candidate === 'https') {
    return candidate;
  }
  if (host.startsWith('localhost') || host.startsWith('127.0.0.1')) {
    return 'http';
  }
  return 'https';
}

export function resolveTrustedOriginFromHeaders(
  headerGetter: { get(name: string): string | null },
  fallbackRequestUrl?: string
): string {
  const configuredOrigin = parseConfiguredSiteOrigin();

  const forwardedHost = TRUST_PROXY_HEADERS
    ? normalizeHost(headerGetter.get('x-forwarded-host'))
    : null;
  const directHost = normalizeHost(headerGetter.get('host'));
  const candidateHost = forwardedHost || directHost;

  if (configuredOrigin) {
    // Allow localhost/loopback during local development even if SITE_URL is set,
    // otherwise strictly prefer canonical configured origin to prevent Host injection.
    if (
      process.env.NODE_ENV !== 'production' &&
      candidateHost &&
      (candidateHost.startsWith('localhost') || candidateHost.startsWith('127.0.0.1'))
    ) {
      return `http://${candidateHost}`;
    }
    return configuredOrigin;
  }

  if (candidateHost) {
    const proto = normalizeProto(
      TRUST_PROXY_HEADERS ? headerGetter.get('x-forwarded-proto') : null,
      candidateHost
    );
    return `${proto}://${candidateHost}`;
  }

  if (fallbackRequestUrl) {
    try {
      const parsed = new URL(fallbackRequestUrl);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin;
      }
    } catch {
      // ignore
    }
  }

  return 'http://localhost:3001';
}

export async function getTrustedServerOrigin(): Promise<string> {
  try {
    const h = await headers();
    return resolveTrustedOriginFromHeaders(h);
  } catch {
    return parseConfiguredSiteOrigin() || 'http://localhost:3001';
  }
}

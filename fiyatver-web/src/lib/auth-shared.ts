const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CONTROL_CHAR_PATTERN = /[\u0000-\u001f\u007f]/;
const NATIVE_AVATAR_PATTERN =
  /^\/media\/avatars\/([0-9a-f-]{36})\/avatar\.webp(?:\?t=\d{1,16})?$/i;

export const AUTH_ERROR_MESSAGES: Record<string, string> = {
  auth_callback_failed: 'Kimlik doğrulama tamamlanamadı. Lütfen tekrar deneyin.',
  google_auth_disabled: 'Google ile giriş bu sunucuda aktif değil. Lütfen e-posta ve şifre ile devam edin.',
  google_auth_failed: 'Google ile giriş başlatılamadı.',
  google_auth_cancelled: 'Google ile giriş iptal edildi.',
  google_email_unverified: 'Google hesabınızın e-posta adresi doğrulanmamış. Lütfen doğrulanmış bir hesapla deneyin.',
  too_many_attempts: 'Çok fazla deneme yapıldı. Lütfen birkaç dakika bekleyip tekrar deneyin.',
  session_expired: 'Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.',
  unauthorized: 'Bu sayfaya erişmek için giriş yapmalısınız.',
};

export const AUTH_INFO_MESSAGES: Record<string, string> = {
  password_updated: 'Şifreniz başarıyla güncellendi. Yeni şifrenizle giriş yapabilirsiniz.',
  logged_out: 'Oturumunuz başarıyla kapatıldı.',
};

export function resolveAuthErrorMessage(code: string | null | undefined): string | null {
  if (!code) return null;
  return AUTH_ERROR_MESSAGES[code] ?? null;
}

export function resolveAuthInfoMessage(code: string | null | undefined): string | null {
  if (!code) return null;
  return AUTH_INFO_MESSAGES[code] ?? null;
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value.trim());
}

/**
 * Strictly validates an internal post-login redirect target.
 * Rejects protocol-relative URLs, dot-segment normalization tricks like `/.//evil.com`,
 * backslashes, and ASCII control characters.
 */
export function sanitizeNextPath(rawNext: unknown): string {
  if (typeof rawNext !== 'string') return '/';
  const trimmed = rawNext.trim();
  if (
    !trimmed ||
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    CONTROL_CHAR_PATTERN.test(trimmed)
  ) {
    return '/';
  }

  try {
    const parsed = new URL(trimmed, 'http://localhost');
    if (parsed.origin !== 'http://localhost') return '/';
    if (!parsed.pathname.startsWith('/') || parsed.pathname.startsWith('//')) {
      return '/';
    }
    const normalized = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    if (!/^\/(?!\/)/.test(normalized)) {
      return '/';
    }
    return normalized;
  } catch {
    return '/';
  }
}

export function isAllowedAvatarUrl(rawUrl: string, expectedUserId?: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 512 || CONTROL_CHAR_PATTERN.test(trimmed) || trimmed.includes('..')) {
    return false;
  }

  const nativeMatch = NATIVE_AVATAR_PATTERN.exec(trimmed);
  if (nativeMatch) {
    return !expectedUserId || nativeMatch[1].toLowerCase() === expectedUserId.toLowerCase();
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol === 'https:' && parsed.hostname === 'ui-avatars.com' && parsed.pathname === '/api/') {
    return true;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }

  const allowedHosts = new Set<string>(['localhost', '127.0.0.1']);
  for (const envUrl of [
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.ORACLE_MEDIA_INTERNAL_URL,
  ]) {
    if (!envUrl || !/^https?:\/\//i.test(envUrl)) continue;
    try {
      allowedHosts.add(new URL(envUrl).hostname.toLowerCase());
    } catch {
      // ignore invalid env URL
    }
  }

  if (!allowedHosts.has(parsed.hostname.toLowerCase())) {
    return false;
  }

  const pathAndQuery = `${parsed.pathname}${parsed.search}`;
  const matched = NATIVE_AVATAR_PATTERN.exec(pathAndQuery);
  if (!matched) {
    return false;
  }

  return !expectedUserId || matched[1].toLowerCase() === expectedUserId.toLowerCase();
}

export function sanitizeAvatarUrl(rawUrl: unknown, expectedUserId?: string): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!isAllowedAvatarUrl(trimmed, expectedUserId)) {
    return null;
  }

  if (trimmed.startsWith('/media/avatars/')) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.pathname.startsWith('/media/avatars/')) {
      return `${parsed.pathname}${parsed.search}`;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

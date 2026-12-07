import { cache } from 'react';
import { NextResponse } from 'next/server';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { hasAdminRole } from '@/lib/authz';

export interface VerifiedAdmin {
  id: string;
  email: string | null;
  name: string;
}

/**
 * Single authoritative admin verification helper cached per-request.
 * Admin privilege is verified strictly against the Oracle PostgreSQL Profile row
 * via the active HttpOnly session cookie.
 */
export const getVerifiedAdmin = cache(async (): Promise<{
  authenticated: boolean;
  admin: VerifiedAdmin | null;
}> => {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return { authenticated: false, admin: null };
    }

    if (!hasAdminRole(user)) {
      return { authenticated: true, admin: null };
    }

    return {
      authenticated: true,
      admin: {
        id: user.id,
        email: user.email || null,
        name: user.fullName || user.email || 'Admin',
      },
    };
  } catch (err) {
    console.error('[admin-guard] verification error:', err);
    return { authenticated: false, admin: null };
  }
});

/** For Route Handlers (`/api/admin/*`). */
export async function requireAdminUser() {
  const { authenticated, admin } = await getVerifiedAdmin();
  if (!authenticated) {
    return {
      ok: false as const,
      response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    };
  }
  if (!admin) {
    return {
      ok: false as const,
      response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }),
    };
  }
  return { ok: true as const, userId: admin.id, admin };
}

/** For Server Actions under `/admin`. */
export async function verifyAdminAction(): Promise<VerifiedAdmin | null> {
  const { admin } = await getVerifiedAdmin();
  return admin;
}

/** For Admin Server Component pages & layouts (defense-in-depth alongside layout guard). */
export async function requireAdminPage(): Promise<VerifiedAdmin> {
  const { authenticated, admin } = await getVerifiedAdmin();
  if (!authenticated) {
    redirect('/login');
  }
  if (!admin) {
    redirect('/');
  }
  return admin;
}

import { prisma } from '@/lib/prisma';
import UsersClient, { type AdminUserRow } from './UsersClient';
import { requireAdminPage } from '@/lib/admin-guard';
import { sanitizeAvatarUrl } from '@/lib/auth-shared';

export const metadata = {
  title: 'Üyeler & Yetkiler — FiyatVer Yönetim',
};

async function getUsers(): Promise<AdminUserRow[]> {
  const users = await prisma.profile.findMany({
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      googleId: true,
      createdAt: true,
      avatarUrl: true,
      _count: {
        select: {
          favorites: true,
          priceAlerts: { where: { isActive: true } },
        },
      },
      sessions: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: { createdAt: true },
      },
    },
  });

  return users.map((u) => ({
    id: u.id,
    email: u.email,
    fullName: u.fullName,
    role: u.role,
    hasGoogle: Boolean(u.googleId),
    createdAtIso: u.createdAt.toISOString(),
    lastSessionIso: u.sessions[0]?.createdAt ? u.sessions[0].createdAt.toISOString() : null,
    avatarUrl: sanitizeAvatarUrl(u.avatarUrl, u.id) || null,
    favoriteCount: u._count.favorites,
    alertCount: u._count.priceAlerts,
  }));
}

export default async function UsersPage() {
  const admin = await requireAdminPage();
  const users = await getUsers();

  return <UsersClient users={users} currentUserId={admin.id} />;
}

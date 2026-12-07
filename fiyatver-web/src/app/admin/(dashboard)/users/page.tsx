import { prisma } from '@/lib/prisma';
import UsersClient from './UsersClient';
import { requireAdminPage } from '@/lib/admin-guard';
import { sanitizeAvatarUrl } from '@/lib/auth-shared';

export const metadata = {
  title: 'Kullanıcı Yönetimi - FiyatVer Admin',
};

function defaultAvatarUrl(label: string) {
  return `https://ui-avatars.com/api/?name=${encodeURIComponent(label)}&background=random`;
}

async function getUsers() {
  const users = await prisma.profile.findMany({
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      createdAt: true,
      avatarUrl: true,
    },
  });
  return users.map((u) => ({
    ...u,
    avatarUrl:
      sanitizeAvatarUrl(u.avatarUrl, u.id) ||
      defaultAvatarUrl(u.fullName || u.email.split('@')[0] || 'U'),
  }));
}

export default async function UsersPage() {
  const admin = await requireAdminPage();
  const users = await getUsers();

  return <UsersClient users={users} currentUserId={admin.id} />;
}

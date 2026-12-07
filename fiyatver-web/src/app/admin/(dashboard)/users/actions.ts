'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { verifyAdminAction } from '@/lib/admin-guard';
import { revokeAllUserSessions } from '@/lib/auth';
import { isUuid } from '@/lib/auth-shared';

export async function toggleAdminStatus(userId: string, newRole: 'admin' | 'user') {
  const admin = await verifyAdminAction();
  if (!admin) {
    return { error: 'Bu işlem için admin yetkisi gerekiyor.' };
  }

  if (!isUuid(userId)) {
    return { error: 'Geçersiz kullanıcı kimliği.' };
  }

  if (userId === admin.id) {
    return { error: 'Kendi yetkinizi değiştiremezsiniz.' };
  }

  if (newRole !== 'admin' && newRole !== 'user') {
    return { error: 'Geçersiz rol seçimi.' };
  }

  try {
    if (newRole === 'user') {
      const adminCount = await prisma.profile.count({ where: { role: 'admin' } });
      if (adminCount <= 1) {
        return { error: 'Sistemde en az bir admin bulunmalıdır.' };
      }
    }

    await prisma.profile.update({
      where: { id: userId },
      data: { role: newRole },
    });

    if (newRole === 'user') {
      await revokeAllUserSessions(userId);
    }

    revalidatePath('/admin/users');
    return { success: true };
  } catch {
    return { error: 'Kullanıcı yetkisi güncellenemedi.' };
  }
}

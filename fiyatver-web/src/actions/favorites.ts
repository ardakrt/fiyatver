'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { logger } from '@/lib/logger';
import { rateLimit } from '@/lib/rate-limit';
import { getServerActionClientIp } from '@/lib/request-ip';
import { isUuid } from '@/lib/auth-shared';

export async function toggleFavorite(modelId: string) {
  try {
    if (!isUuid(modelId)) {
      return { error: 'Geçersiz araç seçimi.' };
    }

    const ip = await getServerActionClientIp();
    if (!rateLimit.check(ip, 60, 'action:favorite')) {
      return { error: 'Çok fazla istek yapıldı. Lütfen biraz bekleyin.' };
    }

    const user = await getCurrentUser();
    if (!user) {
      return { error: 'Favoriye eklemek için giriş yapmalısınız.', requiresAuth: true as const };
    }

    const vehicle = await prisma.model.findUnique({
      where: { id: modelId, isActive: true },
      select: {
        id: true,
        name: true,
        brand: { select: { name: true, isActive: true } },
      },
    });

    const existing = await prisma.favorite.findFirst({
      where: {
        userId: user.id,
        modelId,
      },
      select: { id: true },
    });

    if (existing) {
      await prisma.favorite.deleteMany({
        where: {
          userId: user.id,
          modelId,
        },
      });

      const vehicleName = vehicle ? `${vehicle.brand.name} ${vehicle.name}` : modelId;
      logger.info(`[USER-ACTION] ${user.email} removed ${vehicleName} from favorites`);

      revalidatePath('/favorilerim');
      return { success: true, action: 'removed' as const };
    }

    if (!vehicle || !vehicle.brand.isActive) {
      return { error: 'Seçilen araç bulunamadı.' };
    }

    await prisma.favorite.create({
      data: {
        userId: user.id,
        modelId,
      },
    });

    logger.info(`[USER-ACTION] ${user.email} added ${vehicle.brand.name} ${vehicle.name} to favorites`);

    revalidatePath('/favorilerim');
    return { success: true, action: 'added' as const };
  } catch (err: unknown) {
    logger.error(`[CRITICAL] Favorite toggle error: ${err instanceof Error ? err.message : String(err)}`);
    return { error: 'Favori işlemi sırasında bir hata oluştu. Lütfen tekrar deneyin.' };
  }
}

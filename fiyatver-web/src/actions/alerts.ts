'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { isUuid } from '@/lib/auth-shared';
import { rateLimit } from '@/lib/rate-limit';
import { getServerActionClientIp } from '@/lib/request-ip';

export async function upsertPriceAlert(modelId: string, targetPrice: number | null) {
  if (!isUuid(modelId)) {
    return { error: 'Geçersiz araç seçimi.' };
  }

  const ip = await getServerActionClientIp();
  if (!rateLimit.check(ip, 30, 'action:alert')) {
    return { error: 'Çok fazla istek yapıldı. Lütfen biraz bekleyin.' };
  }

  if (
    targetPrice !== null &&
    (!Number.isFinite(targetPrice) || targetPrice <= 0 || targetPrice > 500_000_000)
  ) {
    return { error: 'Lütfen geçerli bir hedef fiyat girin.' };
  }

  const user = await getCurrentUser();
  if (!user) {
    return { error: 'Fiyat alarmı kurmak için giriş yapmalısınız.', requiresAuth: true };
  }

  const model = await prisma.model.findUnique({
    where: { id: modelId, isActive: true },
    select: {
      id: true,
      name: true,
      brand: { select: { name: true, isActive: true } },
      trims: {
        where: { isActive: true },
        select: {
          prices: {
            orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
            take: 1,
            select: { amount: true, campaignAmount: true },
          },
        },
      },
    },
  });

  if (!model || !model.brand.isActive) {
    return { error: 'Seçilen araç bulunamadı.' };
  }

  const currentPrices = model.trims
    .map((t) => {
      const p = t.prices[0];
      if (!p) return 0;
      return p.campaignAmount && p.campaignAmount < p.amount ? p.campaignAmount : p.amount;
    })
    .filter((v) => v > 0);

  const baselinePrice = currentPrices.length > 0 ? Math.min(...currentPrices) : 0;

  const alert = await prisma.priceAlert.upsert({
    where: { userId_modelId: { userId: user.id, modelId } },
    create: {
      userId: user.id,
      modelId,
      targetPrice: targetPrice ? Math.round(targetPrice) : null,
      baselinePrice,
      isActive: true,
    },
    update: {
      targetPrice: targetPrice ? Math.round(targetPrice) : null,
      baselinePrice,
      isActive: true,
      triggeredAt: null,
    },
    select: {
      id: true,
      modelId: true,
      targetPrice: true,
      baselinePrice: true,
      isActive: true,
    },
  });

  revalidatePath('/favorilerim');
  return {
    success: true,
    alert,
    message: targetPrice
      ? `${model.brand.name} ${model.name} için hedef fiyat alarmı kuruldu.`
      : `${model.brand.name} ${model.name} için fiyat düşüş alarmı kuruldu.`,
  };
}

export async function deletePriceAlert(modelId: string) {
  if (!isUuid(modelId)) {
    return { error: 'Geçersiz araç seçimi.' };
  }

  const ip = await getServerActionClientIp();
  if (!rateLimit.check(ip, 30, 'action:alert')) {
    return { error: 'Çok fazla istek yapıldı. Lütfen biraz bekleyin.' };
  }

  const user = await getCurrentUser();
  if (!user) {
    return { error: 'Oturum açmanız gerekiyor.' };
  }

  await prisma.priceAlert.deleteMany({
    where: { userId: user.id, modelId },
  });

  revalidatePath('/favorilerim');
  return { success: true, message: 'Fiyat alarmı kaldırıldı.' };
}

export async function markNotificationsRead(notificationId?: string) {
  const ip = await getServerActionClientIp();
  if (!rateLimit.check(ip, 40, 'alerts:mark-read')) {
    return { error: 'Çok fazla istek yapıldı. Lütfen biraz bekleyin.' };
  }

  const user = await getCurrentUser();
  if (!user) {
    return { error: 'Oturum açmanız gerekiyor.' };
  }

  if (notificationId && isUuid(notificationId)) {
    await prisma.notification.updateMany({
      where: { id: notificationId, userId: user.id },
      data: { isRead: true },
    });
  } else {
    await prisma.notification.updateMany({
      where: { userId: user.id, isRead: false },
      data: { isRead: true },
    });
  }

  return { success: true };
}

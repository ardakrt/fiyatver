'use server';

import { getCurrentUser } from '@/lib/auth';
import { logger } from '@/lib/logger';
import { prisma } from '@/lib/prisma';
import { rateLimit } from '@/lib/rate-limit';
import { getServerActionClientIp } from '@/lib/request-ip';
import { isUuid } from '@/lib/auth-shared';

export async function logUserComparison(modelId1: string, modelId2: string) {
  try {
    if (!isUuid(modelId1) || !isUuid(modelId2) || modelId1 === modelId2) {
      return { success: false };
    }

    const ip = await getServerActionClientIp();
    if (!rateLimit.check(ip, 30, 'action:log-comparison')) {
      return { success: false };
    }

    const user = await getCurrentUser();
    if (!user || !user.email) return { success: false };

    const models = await prisma.model.findMany({
      where: {
        id: { in: [modelId1, modelId2] },
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        brand: { select: { name: true } },
      },
    });

    if (models.length !== 2) return { success: false };

    const m1 = models.find((m) => m.id === modelId1);
    const m2 = models.find((m) => m.id === modelId2);

    if (m1 && m2) {
      logger.info(
        `[USER-ACTION] ${user.email} compared: ${m1.brand.name} ${m1.name} VS ${m2.brand.name} ${m2.name}`
      );
    }

    return { success: true };
  } catch {
    return { success: false };
  }
}

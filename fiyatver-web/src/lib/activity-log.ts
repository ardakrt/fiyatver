import { prisma } from '@/lib/prisma';

interface LogActivityParams {
  action: 'create' | 'update' | 'delete';
  entity: 'brand' | 'model' | 'trim' | 'price' | 'user' | 'cache' | 'scraper';
  entityId?: string;
  entityName: string;
  details?: string;
  userId?: string;
  userName?: string;
}

export async function logActivity(params: LogActivityParams) {
  try {
    await prisma.activityLog.create({
      data: {
        action: params.action,
        entity: params.entity,
        entityId: params.entityId,
        entityName: params.entityName,
        details: params.details,
        userId: params.userId,
        userName: params.userName,
      },
    });
  } catch (e) {
    // Log hatası ana işlemi engellememeli
    console.error('[ActivityLog] Kayıt hatası:', e);
  }
}

export async function getRecentActivities(limit = 10) {
  return prisma.activityLog.findMany({
    orderBy: { createdAt: 'desc' },
    take: limit,
  });
}

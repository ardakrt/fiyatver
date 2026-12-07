'use server';

import { prisma } from '@/lib/prisma';
import { verifyAdminAction } from '@/lib/admin-guard';

export interface PriceHistoryRow {
  id: string;
  date: string;
  amount: number;
  campaignAmount: number | null;
}

export interface PriceHistoryResult {
  rows?: PriceHistoryRow[];
  error?: string;
}

/** All price rows of a trim, newest first (for the history drawer). */
export async function getTrimPriceHistory(trimId: string): Promise<PriceHistoryResult> {
  const admin = await verifyAdminAction();
  if (!admin) return { error: 'Bu işlem için yönetici oturumu gerekiyor.' };
  if (!trimId) return { error: 'Paket bulunamadı.' };
  try {
    const rows = await prisma.price.findMany({
      where: { trimId },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      select: { id: true, date: true, amount: true, campaignAmount: true },
      take: 500,
    });
    return {
      rows: rows.map((r) => ({ id: r.id, date: r.date.toISOString(), amount: r.amount, campaignAmount: r.campaignAmount })),
    };
  } catch {
    return { error: 'Fiyat geçmişi yüklenemedi. Lütfen tekrar deneyin.' };
  }
}

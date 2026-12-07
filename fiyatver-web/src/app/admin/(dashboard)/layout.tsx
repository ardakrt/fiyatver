import { prisma } from '@/lib/prisma';
import { requireAdminPage } from '@/lib/admin-guard';
import './admin.css';
import AdminSidebar, { type AdminShellSummary } from './AdminSidebar';

export const dynamic = 'force-dynamic';

async function getShellSummary(): Promise<AdminShellSummary> {
  const [brandCount, modelCount, trimCount, missingImageCount, latestPrice] = await Promise.all([
    prisma.brand.count({ where: { isActive: true } }),
    prisma.model.count({ where: { isActive: true, brand: { isActive: true } } }),
    prisma.trim.count({
      where: { isActive: true, model: { isActive: true, brand: { isActive: true } } },
    }),
    prisma.model.count({
      where: {
        isActive: true,
        brand: { isActive: true },
        OR: [{ imageUrl: null }, { imageUrl: '' }],
      },
    }),
    prisma.price.findFirst({
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      select: { date: true },
    }),
  ]);

  return {
    brandCount,
    modelCount,
    trimCount,
    missingImageCount,
    lastSyncIso: latestPrice?.date ? latestPrice.date.toISOString() : null,
  };
}

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [admin, summary] = await Promise.all([requireAdminPage(), getShellSummary()]);

  return (
    <div className="adm">
      <AdminSidebar admin={admin} summary={summary}>
        {children}
      </AdminSidebar>
    </div>
  );
}

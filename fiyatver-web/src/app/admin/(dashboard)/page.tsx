import { prisma } from '@/lib/prisma';
import { getRecentActivities } from '@/lib/activity-log';
import { requireAdminPage } from '@/lib/admin-guard';
import DashboardClient from './DashboardClient';

async function getStats() {
    const [brandCount, modelCount, trimCount, priceCount] = await Promise.all([
        prisma.brand.count({ where: { isActive: true } }),
        prisma.model.count({ where: { isActive: true, brand: { isActive: true } } }),
        prisma.trim.count({ where: { isActive: true, model: { isActive: true } } }),
        prisma.price.count({ where: { trim: { isActive: true } } }),
    ]);

    return {
        brandCount,
        modelCount,
        trimCount,
        priceCount,
    };
}

export default async function AdminDashboard() {
    await requireAdminPage();
    const [stats, activities] = await Promise.all([
        getStats(),
        getRecentActivities(10),
    ]);
    const serialized = activities.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() }));
    return <DashboardClient stats={stats} activities={serialized} />;
}

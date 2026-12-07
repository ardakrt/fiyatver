import { getRecentActivities } from '@/lib/activity-log';
import { requireAdminPage } from '@/lib/admin-guard';
import LogsClient from './LogsClient';

export const metadata = {
  title: 'İşlem Geçmişi — FiyatVer Yönetim',
};

export default async function LogsPage() {
  await requireAdminPage();
  const activities = await getRecentActivities(150);
  const serialized = activities.map((a) => ({
    id: a.id,
    action: a.action,
    entity: a.entity,
    entityId: a.entityId,
    entityName: a.entityName,
    details: a.details,
    userName: a.userName,
    createdAtIso: a.createdAt.toISOString(),
  }));

  return <LogsClient activities={serialized} />;
}

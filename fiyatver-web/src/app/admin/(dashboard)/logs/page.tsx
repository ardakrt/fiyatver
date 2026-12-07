import { requireAdminPage } from '@/lib/admin-guard';
import LogsClient from './LogsClient';

export const metadata = {
  title: 'Sistem Logları - FiyatVer Admin',
};

export default async function LogsPage() {
  await requireAdminPage();
  return <LogsClient />;
}

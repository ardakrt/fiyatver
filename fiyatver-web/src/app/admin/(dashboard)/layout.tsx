import { requireAdminPage } from '@/lib/admin-guard';
import './admin.css';
import AdminSidebar from './AdminSidebar';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireAdminPage();

  return (
    <div className="adm">
      <AdminSidebar>{children}</AdminSidebar>
    </div>
  );
}

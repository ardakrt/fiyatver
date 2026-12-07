import { requireAdminPage } from '@/lib/admin-guard';
import { prisma } from '@/lib/prisma';
import './admin.css';
import { AdminShell } from './_components/AdminShell';
import { getQualityCounts, highSeverityTotal } from './_lib/queries';
import { STALE_HOURS, getSyncOverview } from './_lib/sync';
import { ageHours, fmtAgo } from './_lib/format';
import type { Tone } from './_components/ui';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Yönetim · FiyatVer',
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdminPage();

  const activeModel = { isActive: true, brand: { isActive: true } } as const;
  const [brands, models, trims, users, brandList, quality, sync] = await Promise.all([
    prisma.brand.count({ where: { isActive: true } }),
    prisma.model.count({ where: activeModel }),
    prisma.trim.count({ where: { isActive: true, model: activeModel } }),
    prisma.profile.count(),
    prisma.brand.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true } }),
    getQualityCounts(),
    getSyncOverview(),
  ]);

  let pulse: { tone: Tone; text: string };
  const age = ageHours(sync.lastDataAt);
  if (sync.counts.err > 0) {
    pulse = { tone: 'err', text: `${sync.counts.err} tarayıcı son çalışmada hata verdi` };
  } else if (age === null) {
    pulse = { tone: 'muted', text: 'Henüz tarama kaydı yok' };
  } else if (age > STALE_HOURS) {
    pulse = { tone: 'warn', text: `Fiyatlar ${fmtAgo(sync.lastDataAt)} güncellendi` };
  } else {
    pulse = { tone: 'ok', text: `Son tarama ${fmtAgo(sync.lastDataAt)}` };
  }

  return (
    <div className="fa">
      <AdminShell
        user={{ name: admin.name, email: admin.email }}
        counts={{
          brands,
          models,
          trims,
          users,
          qualityIssues: highSeverityTotal(quality),
          syncFailures: sync.counts.err,
        }}
        pulse={pulse}
        brands={brandList}
      >
        {children}
      </AdminShell>
    </div>
  );
}

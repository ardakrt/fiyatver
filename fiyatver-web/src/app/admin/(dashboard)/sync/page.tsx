import { prisma } from '@/lib/prisma';
import { SyncWorkspace, type SyncBrandRow } from './SyncWorkspace';
import { SCHEDULE_LABEL, brandKey, getSyncOverview } from '../_lib/sync';

export const dynamic = 'force-dynamic';

export default async function SyncPage() {
  const [sync, brands] = await Promise.all([
    getSyncOverview(),
    prisma.brand.findMany({
      select: {
        id: true,
        name: true,
        slug: true,
        isActive: true,
        models: { where: { isActive: true }, select: { _count: { select: { trims: { where: { isActive: true } } } } } },
      },
    }),
  ]);

  const byKey = new Map<string, (typeof brands)[number]>();
  for (const b of brands) {
    byKey.set(brandKey(b.slug), b);
    byKey.set(brandKey(b.name), b);
  }

  const rows: SyncBrandRow[] = sync.scrapers.map((s) => {
    const b = byKey.get(s.key);
    return {
      ...s,
      brandId: b?.id ?? null,
      brandName: b?.name ?? s.label,
      brandSlug: b?.slug ?? s.key,
      activeTrims: b ? b.models.reduce((n, m) => n + m._count.trims, 0) : null,
    };
  });

  return (
    <SyncWorkspace
      rows={rows}
      history={sync.history}
      counts={sync.counts}
      lastDataAt={sync.lastDataAt}
      nextRunAt={sync.nextRunAt}
      scheduleLabel={SCHEDULE_LABEL}
    />
  );
}

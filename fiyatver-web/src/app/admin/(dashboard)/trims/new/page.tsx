import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { Topbar } from '../../_components/AdminShell';
import { NewTrimForm, type BrandGroup } from './NewTrimForm';

export const dynamic = 'force-dynamic';

export default async function NewTrimPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const rawModel = Array.isArray(sp.model) ? sp.model[0] : sp.model;

  const brands = await prisma.brand.findMany({
    orderBy: { name: 'asc' },
    select: {
      id: true,
      name: true,
      slug: true,
      isActive: true,
      models: {
        orderBy: { name: 'asc' },
        select: {
          id: true,
          name: true,
          isActive: true,
          vehicleCategory: true,
          _count: { select: { trims: { where: { isActive: true } } } },
        },
      },
    },
  });

  const groups: BrandGroup[] = brands
    .filter((b) => b.models.length > 0)
    .map((b) => ({
      id: b.id,
      name: b.name,
      slug: b.slug,
      isActive: b.isActive,
      models: b.models.map((m) => ({
        id: m.id,
        name: m.name,
        isActive: m.isActive,
        category: m.vehicleCategory,
        activeTrims: m._count.trims,
      })),
    }));

  const preselect = rawModel && groups.some((g) => g.models.some((m) => m.id === rawModel)) ? rawModel : '';
  const backHref = preselect ? `/admin/trims?model=${encodeURIComponent(preselect)}` : '/admin/trims';

  return (
    <>
      <Topbar title="Yeni paket" meta="Paketi ve ilk fiyatını ekleyin" />
      <div className="fa-canvas">
        <Link href={backHref} className="fa-backlink">
          <ChevronLeft aria-hidden="true" />
          Paketler ve fiyatlar
        </Link>
        <NewTrimForm groups={groups} preselect={preselect} />
      </div>
    </>
  );
}

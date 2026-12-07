import Link from 'next/link';
import { ChevronLeft, Info } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { Topbar } from '../../_components/AdminShell';
import { ModelForm } from '../ModelParts';

export const dynamic = 'force-dynamic';

export default async function NewModelPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const requested = Array.isArray(sp.brand) ? sp.brand[0] : sp.brand;
  const brands = await prisma.brand.findMany({
    orderBy: { name: 'asc' },
    select: { id: true, name: true, slug: true, models: { select: { vehicleCategory: true } } },
  });
  const preselected = brands.find((b) => b.id === requested);
  // Default the category to the brand's dominant one (e.g. motorcycle brands).
  const cats = preselected?.models.map((m) => m.vehicleCategory) ?? [];
  const category = cats.length && cats.every((c) => c === 'Motosiklet') ? 'Motosiklet' : 'Binek';

  return (
    <>
      <Topbar title="Yeni model" meta={preselected ? `${preselected.name} markasına model ekle` : 'Kataloğa model ekle'} />
      <div className="fa-canvas">
        <Link href={preselected ? `/admin/brands/${preselected.id}` : '/admin/models'} className="fa-backlink">
          <ChevronLeft aria-hidden="true" />
          {preselected ? preselected.name : 'Modeller'}
        </Link>
        <div className="fa-grid-form">
          <ModelForm
            brands={brands.map((b) => ({ id: b.id, name: b.name, slug: b.slug }))}
            initial={{
              brandId: preselected?.id ?? '',
              vehicleCategory: category,
              name: '',
              slug: '',
              bodyType: '',
              trunkVolumeL: '',
              imageUrl: '',
              isActive: true,
            }}
          />
          <div className="fa-notice">
            <Info aria-hidden="true" />
            <span>Model yayında olarak eklenir. Kaydettikten sonra paketlerini ve fiyatlarını ekleyebilirsiniz.</span>
          </div>
        </div>
      </div>
    </>
  );
}

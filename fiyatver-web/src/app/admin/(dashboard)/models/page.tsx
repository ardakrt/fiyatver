import Link from 'next/link';
import { Car, Layers, Plus } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { Topbar } from '../_components/AdminShell';
import { ChipFilter, ClearFilters, SearchBox, SegFilter, SelectFilter } from '../_components/QueryControls';
import { Badge, Empty, Pager, Section, Thumb, makeHrefBuilder } from '../_components/ui';
import { BODY_LABEL, CATEGORY_LABEL, fmtNum, fmtTRY } from '../_lib/format';
import { getLatestPrices } from '../_lib/queries';
import { CATEGORY_ORDER, fmtRange } from '../brands/_lib';
import { trimPriceStats } from '../brands/_data';
import { ModelActiveSwitch } from './ModelParts';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 50;

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

export default async function ModelsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const params = {
    q: one(sp.q).trim(),
    brand: one(sp.brand),
    category: (CATEGORY_ORDER as readonly string[]).includes(one(sp.category)) ? one(sp.category) : '',
    image: one(sp.image) === 'missing' ? 'missing' : '',
    status: one(sp.status) === 'active' || one(sp.status) === 'inactive' ? one(sp.status) : '',
    sort: ['trims', 'price', 'new'].includes(one(sp.sort)) ? one(sp.sort) : '',
  };
  const q = params.q.toLocaleLowerCase('tr-TR');

  const [models, latest] = await Promise.all([
    prisma.model.findMany({
      select: {
        id: true,
        name: true,
        slug: true,
        imageUrl: true,
        isActive: true,
        vehicleCategory: true,
        bodyType: true,
        createdAt: true,
        brand: { select: { id: true, name: true, slug: true } },
        trims: { select: { id: true, isActive: true } },
      },
    }),
    getLatestPrices(),
  ]);

  const rows = models.map((m) => ({ ...m, stats: trimPriceStats(m.trims, latest), hasImage: Boolean(m.imageUrl?.trim()) }));
  type Row = (typeof rows)[number];

  const matchQ = (r: Row) => {
    if (!q) return true;
    const name = r.name.toLocaleLowerCase('tr-TR');
    const brand = r.brand.name.toLocaleLowerCase('tr-TR');
    return name.includes(q) || brand.includes(q) || `${brand} ${name}`.includes(q);
  };
  const matchBrand = (r: Row) => !params.brand || r.brand.id === params.brand;
  const matchCat = (r: Row) => !params.category || r.vehicleCategory === params.category;
  const matchImage = (r: Row) => !params.image || !r.hasImage;
  const matchStatus = (r: Row) => !params.status || (params.status === 'active' ? r.isActive : !r.isActive);
  const filters = { q: matchQ, brand: matchBrand, cat: matchCat, image: matchImage, status: matchStatus };
  /** Rows matching every filter except `skip` (for facet counts). */
  const without = (skip: keyof typeof filters) =>
    rows.filter((r) => (Object.keys(filters) as Array<keyof typeof filters>).every((k) => k === skip || filters[k](r)));

  const filtered = without('q').filter(matchQ);
  const collator = new Intl.Collator('tr-TR');
  const byName = (a: Row, b: Row) => collator.compare(a.brand.name, b.brand.name) || collator.compare(a.name, b.name);
  filtered.sort((a, b) => {
    if (params.sort === 'trims') return b.stats.activeTrims - a.stats.activeTrims || byName(a, b);
    if (params.sort === 'price') return (a.stats.min ?? Number.POSITIVE_INFINITY) - (b.stats.min ?? Number.POSITIVE_INFINITY) || byName(a, b);
    if (params.sort === 'new') return b.createdAt.getTime() - a.createdAt.getTime() || byName(a, b);
    return byName(a, b);
  });

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Number.parseInt(one(sp.page), 10) || 1));
  const pageRows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const href = makeHrefBuilder('/admin/models', params);

  // Facet counts
  const brandPool = without('brand');
  const brandCounts = new Map<string, { name: string; count: number }>();
  for (const m of rows) if (!brandCounts.has(m.brand.id)) brandCounts.set(m.brand.id, { name: m.brand.name, count: 0 });
  for (const m of brandPool) brandCounts.get(m.brand.id)!.count += 1;
  const brandOptions = [...brandCounts.entries()]
    .sort((a, b) => collator.compare(a[1].name, b[1].name))
    .map(([value, b]) => ({ value, label: b.name, count: b.count }));

  const catPool = without('cat');
  const catOptions = [
    { value: '', label: 'Tümü', count: catPool.length },
    ...CATEGORY_ORDER.map((c) => ({ value: c, label: CATEGORY_LABEL[c], count: catPool.filter((r) => r.vehicleCategory === c).length })),
  ];
  const imagePool = without('image');
  const imageOptions = [
    { value: '', label: 'Tümü' },
    { value: 'missing', label: 'Görseli eksik', count: imagePool.filter((r) => !r.hasImage).length },
  ];
  const statusPool = without('status');
  const statusOptions = [
    { value: '', label: 'Tümü', count: statusPool.length },
    { value: 'active', label: 'Yayında', count: statusPool.filter((r) => r.isActive).length },
    { value: 'inactive', label: 'Yayında değil', count: statusPool.filter((r) => !r.isActive).length },
  ];

  const filterKeys = ['q', 'brand', 'category', 'image', 'status', 'sort'];
  const selectedBrand = params.brand ? brandCounts.get(params.brand)?.name : undefined;

  return (
    <>
      <Topbar
        title="Modeller"
        meta={`${fmtNum(rows.length)} model`}
        actions={
          <Link href={params.brand ? `/admin/models/new?brand=${params.brand}` : '/admin/models/new'} className="fa-btn fa-btn--primary">
            <Plus aria-hidden="true" />
            <span className="fa-btn__label">Yeni model</span>
          </Link>
        }
      />
      <div className="fa-canvas">
        <Section
          title={selectedBrand ? `${selectedBrand} modelleri` : 'Model listesi'}
          meta={filtered.length === rows.length ? `${fmtNum(rows.length)} model` : `${fmtNum(filtered.length)} / ${fmtNum(rows.length)} model`}
        >
          <div className="fa-toolbar">
            <SearchBox placeholder="Model veya marka ara…" />
            <SelectFilter param="brand" label="Marka" allLabel="Tüm markalar" options={brandOptions} />
            <SegFilter param="category" label="Araç sınıfı" options={catOptions} />
            <SegFilter param="status" label="Yayın durumu" options={statusOptions} />
            <ChipFilter param="image" label="Görsel durumu" options={imageOptions} />
            <span className="fa-toolbar__spacer" />
            <SelectFilter
              param="sort"
              label="Sıralama"
              allLabel="Marka ve model"
              options={[
                { value: 'trims', label: 'Paket sayısı' },
                { value: 'price', label: 'En düşük fiyat' },
                { value: 'new', label: 'Son eklenen' },
              ]}
            />
            <ClearFilters params={filterKeys} />
          </div>

          {pageRows.length === 0 ? (
            rows.length === 0 ? (
              <Empty
                icon={<Car aria-hidden="true" />}
                title="Henüz model yok"
                text="Bir markaya ilk modeli ekleyin; ardından paketlerini ve fiyatlarını tanımlayabilirsiniz."
                action={
                  <Link href="/admin/models/new" className="fa-btn fa-btn--primary fa-btn--sm">
                    <Plus aria-hidden="true" />
                    Yeni model ekle
                  </Link>
                }
              />
            ) : (
              <Empty title="Eşleşen model yok" text="Aramayı veya filtreleri değiştirip tekrar deneyin." />
            )
          ) : (
            <>
              <div className="fa-table-wrap">
                <table className="fa-table">
                  <thead>
                    <tr>
                      <th>Model</th>
                      <th>Sınıf</th>
                      <th>Gövde</th>
                      <th className="num">Paket</th>
                      <th className="num">Fiyat aralığı</th>
                      <th>Görsel</th>
                      <th>Yayında</th>
                      <th className="actions">
                        <span className="fa-sr">İşlemler</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageRows.map((m) => {
                      const fullName = `${m.brand.name} ${m.name}`;
                      return (
                        <tr key={m.id} data-inactive={m.isActive ? undefined : 'true'}>
                          <td>
                            <Link href={`/admin/models/${m.id}`} className="fa-cell-main">
                              <Thumb src={m.imageUrl} alt="" />
                              <span className="fa-cell-copy">
                                <span className="fa-cell-title">{m.name}</span>
                                <span className="fa-cell-sub">{m.brand.name}</span>
                              </span>
                            </Link>
                          </td>
                          <td className="nowrap">{CATEGORY_LABEL[m.vehicleCategory] ?? m.vehicleCategory}</td>
                          <td className="nowrap">{m.bodyType ? BODY_LABEL[m.bodyType] ?? m.bodyType : <span className="muted">—</span>}</td>
                          <td className="num">
                            {fmtNum(m.stats.activeTrims)}
                            {m.trims.length > m.stats.activeTrims ? (
                              <span className="muted" title="Satışta olmayan paketler dahil">
                                {' '}
                                / {fmtNum(m.trims.length)}
                              </span>
                            ) : null}
                          </td>
                          <td className="num">{fmtRange(m.stats.min, m.stats.max, fmtTRY)}</td>
                          <td>{m.hasImage ? <Badge tone="ok">Var</Badge> : <Badge tone="warn">Eksik</Badge>}</td>
                          <td>
                            <ModelActiveSwitch id={m.id} name={fullName} checked={m.isActive} />
                          </td>
                          <td className="actions">
                            <Link href={`/admin/models/${m.id}`} className="fa-btn fa-btn--sm">
                              Düzenle
                            </Link>
                            <Link
                              href={`/admin/trims?model=${m.id}`}
                              className="fa-btn fa-btn--sm fa-btn--icon fa-btn--ghost"
                              aria-label={`${fullName} paketleri`}
                              title="Paketler"
                            >
                              <Layers aria-hidden="true" />
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <Pager page={page} pageSize={PAGE_SIZE} total={filtered.length} buildHref={(p) => href({ page: p })} noun="model" />
            </>
          )}
        </Section>
      </div>
    </>
  );
}

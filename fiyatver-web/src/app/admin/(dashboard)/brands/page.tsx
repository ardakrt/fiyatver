import Link from 'next/link';
import { ExternalLink, Plus, Tags } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { Topbar } from '../_components/AdminShell';
import { BrandMark } from '../_components/BrandMark';
import { ClearFilters, SearchBox, SegFilter, SelectFilter } from '../_components/QueryControls';
import { Badge, Empty, Section } from '../_components/ui';
import { fmtAgo, fmtDate, fmtNum, fmtTRY } from '../_lib/format';
import { getLatestPrices } from '../_lib/queries';
import { BrandActiveSwitch } from './BrandParts';
import { CATEGORY_ORDER, CATEGORY_SHORT, brandPublicPath, fmtRange, type Category } from './_lib';
import { brandStats } from './_data';

export const dynamic = 'force-dynamic';

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

export default async function BrandsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const q = one(sp.q).trim().toLocaleLowerCase('tr-TR');
  const category = (CATEGORY_ORDER as readonly string[]).includes(one(sp.category)) ? (one(sp.category) as Category) : '';
  const status = one(sp.status) === 'active' || one(sp.status) === 'inactive' ? one(sp.status) : '';
  const sort = one(sp.sort);

  const [brands, latest] = await Promise.all([
    prisma.brand.findMany({
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        slug: true,
        isActive: true,
        models: { select: { isActive: true, vehicleCategory: true, trims: { select: { id: true, isActive: true } } } },
      },
    }),
    getLatestPrices(),
  ]);

  const rows = brands.map((b) => ({ ...b, stats: brandStats(b.models, latest) }));
  const totalModels = rows.reduce((s, r) => s + r.stats.totalModels, 0);

  const matchQ = (r: (typeof rows)[number]) =>
    !q || r.name.toLocaleLowerCase('tr-TR').includes(q) || r.slug.includes(q);
  const matchCat = (r: (typeof rows)[number]) => !category || r.stats.byCat[category] > 0;
  const matchStatus = (r: (typeof rows)[number]) => !status || (status === 'active' ? r.isActive : !r.isActive);

  const forCat = rows.filter((r) => matchQ(r) && matchStatus(r));
  const forStatus = rows.filter((r) => matchQ(r) && matchCat(r));
  const filtered = forCat.filter(matchCat);

  const collator = new Intl.Collator('tr-TR');
  filtered.sort((a, b) => {
    if (sort === 'models') return b.stats.activeModels - a.stats.activeModels || collator.compare(a.name, b.name);
    if (sort === 'trims') return b.stats.activeTrims - a.stats.activeTrims || collator.compare(a.name, b.name);
    if (sort === 'price') {
      const pa = a.stats.min ?? Number.POSITIVE_INFINITY;
      const pb = b.stats.min ?? Number.POSITIVE_INFINITY;
      return pa - pb || collator.compare(a.name, b.name);
    }
    return collator.compare(a.name, b.name);
  });

  const catOptions = [
    { value: '', label: 'Tümü', count: forCat.length },
    { value: 'Binek', label: 'Binek', count: forCat.filter((r) => r.stats.byCat.Binek > 0).length },
    { value: 'Ticari', label: 'Hafif ticari', count: forCat.filter((r) => r.stats.byCat.Ticari > 0).length },
    { value: 'Motosiklet', label: 'Motosiklet', count: forCat.filter((r) => r.stats.byCat.Motosiklet > 0).length },
  ];
  const statusOptions = [
    { value: '', label: 'Tümü', count: forStatus.length },
    { value: 'active', label: 'Yayında', count: forStatus.filter((r) => r.isActive).length },
    { value: 'inactive', label: 'Yayında değil', count: forStatus.filter((r) => !r.isActive).length },
  ];

  return (
    <>
      <Topbar
        title="Markalar"
        meta={`${fmtNum(rows.length)} marka · ${fmtNum(totalModels)} model`}
        actions={
          <Link href="/admin/brands/new" className="fa-btn fa-btn--primary">
            <Plus aria-hidden="true" />
            <span className="fa-btn__label">Yeni marka</span>
          </Link>
        }
      />
      <div className="fa-canvas">
        <Section title="Marka listesi" meta={filtered.length === rows.length ? `${fmtNum(rows.length)} marka` : `${fmtNum(filtered.length)} / ${fmtNum(rows.length)} marka`}>
          <div className="fa-toolbar">
            <SearchBox placeholder="Marka ara…" />
            <SegFilter param="category" label="Araç sınıfı" options={catOptions} />
            <SegFilter param="status" label="Yayın durumu" options={statusOptions} />
            <span className="fa-toolbar__spacer" />
            <SelectFilter
              param="sort"
              label="Sıralama"
              allLabel="Ada göre"
              options={[
                { value: 'models', label: 'Model sayısı' },
                { value: 'trims', label: 'Paket sayısı' },
                { value: 'price', label: 'En düşük fiyat' },
              ]}
            />
            <ClearFilters params={['q', 'category', 'status', 'sort']} />
          </div>

          {filtered.length === 0 ? (
            rows.length === 0 ? (
              <Empty
                icon={<Tags aria-hidden="true" />}
                title="Henüz marka yok"
                text="İlk markayı ekleyin; ardından modellerini ve paketlerini tanımlayabilirsiniz."
                action={
                  <Link href="/admin/brands/new" className="fa-btn fa-btn--primary fa-btn--sm">
                    <Plus aria-hidden="true" />
                    Yeni marka ekle
                  </Link>
                }
              />
            ) : (
              <Empty title="Eşleşen marka yok" text="Aramayı veya filtreleri değiştirip tekrar deneyin." />
            )
          ) : (
            <div className="fa-table-wrap">
              <table className="fa-table">
                <thead>
                  <tr>
                    <th>Marka</th>
                    <th>Sınıf</th>
                    <th className="num">Model</th>
                    <th className="num">Paket</th>
                    <th className="num">Fiyat aralığı</th>
                    <th className="num">Kampanya</th>
                    <th className="num">Son fiyat değişimi</th>
                    <th>Yayında</th>
                    <th className="actions">
                      <span className="fa-sr">İşlemler</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((b) => {
                    const s = b.stats;
                    const publicPath = brandPublicPath(b.slug, s.motorcycleOnly);
                    return (
                      <tr key={b.id} data-inactive={b.isActive ? undefined : 'true'}>
                        <td>
                          <Link href={`/admin/brands/${b.id}`} className="fa-cell-main">
                            <BrandMark name={b.name} slug={b.slug} />
                            <span className="fa-cell-copy">
                              <span className="fa-cell-title">{b.name}</span>
                              <span className="fa-cell-sub">{publicPath}</span>
                            </span>
                          </Link>
                        </td>
                        <td>
                          <span style={{ display: 'inline-flex', gap: 4, flexWrap: 'wrap' }}>
                            {CATEGORY_ORDER.filter((c) => s.byCat[c] > 0).map((c) => (
                              <Badge key={c} tone="outline">
                                {fmtNum(s.byCat[c])} {CATEGORY_SHORT[c]}
                              </Badge>
                            ))}
                            {s.activeModels === 0 ? <span className="muted">—</span> : null}
                          </span>
                        </td>
                        <td className="num">
                          {fmtNum(s.activeModels)}
                          {s.totalModels > s.activeModels ? (
                            <span className="muted" title="Yayında olmayan modeller"> / {fmtNum(s.totalModels)}</span>
                          ) : null}
                        </td>
                        <td className="num">{fmtNum(s.activeTrims)}</td>
                        <td className="num">{fmtRange(s.min, s.max, fmtTRY)}</td>
                        <td className="num">
                          {s.campaigns > 0 ? <Badge tone="ok">{fmtNum(s.campaigns)}</Badge> : <span className="muted">—</span>}
                        </td>
                        <td className="num muted">
                          {s.lastPriceAt ? (
                            <time dateTime={new Date(s.lastPriceAt).toISOString()} title={fmtDate(s.lastPriceAt)}>
                              {fmtAgo(s.lastPriceAt)}
                            </time>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td>
                          <BrandActiveSwitch id={b.id} name={b.name} checked={b.isActive} />
                        </td>
                        <td className="actions">
                          <Link href={`/admin/brands/${b.id}`} className="fa-btn fa-btn--sm">
                            Düzenle
                          </Link>
                          <a
                            href={publicPath}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="fa-btn fa-btn--sm fa-btn--icon fa-btn--ghost"
                            aria-label={`${b.name} sayfasını sitede aç`}
                            title="Sitede aç"
                          >
                            <ExternalLink aria-hidden="true" />
                          </a>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      </div>
    </>
  );
}

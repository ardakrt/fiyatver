import Link from 'next/link';
import { ArrowRight, CheckCircle2, ImagePlus, Pencil, Plus, Search, Tag } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { Topbar } from '../_components/AdminShell';
import { BrandMark } from '../_components/BrandMark';
import { Badge, Delta, Empty, Pager, Thumb, Verdict, makeHrefBuilder } from '../_components/ui';
import { ISSUE_META, getPriceChanges, getQualityCounts, highSeverityTotal, type IssueKind } from '../_lib/queries';
import { brandKey, getSyncOverview, STALE_HOURS, type ScraperRow } from '../_lib/sync';
import { CATEGORY_LABEL, fmtAgo, fmtDate, fmtDateShort, fmtDateTime, fmtNum, fmtTRY } from '../_lib/format';
import { specLine, trimSearchHref } from '../trims/spec';
import { UnpublishModelButton } from './QualityActions';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 50;
type TabKey = IssueKind | 'scrapers';
const KINDS = Object.keys(ISSUE_META) as IssueKind[];
const activeModel = { isActive: true, brand: { isActive: true } } as const;

const EMPTY_TEXT: Record<TabKey, { title: string; text: string }> = {
  no_price: { title: 'Fiyatsız paket yok', text: 'Satıştaki tüm paketlerin en az bir fiyat kaydı var.' },
  no_trims: { title: 'Paketsiz model yok', text: 'Yayındaki her modelin satışta en az bir paketi var.' },
  suspicious_change: { title: 'Şüpheli fiyat değişimi yok', text: 'Son 30 günde tek seferde %20 veya üzeri değişen fiyat görülmedi.' },
  missing_image: { title: 'Eksik görsel yok', text: 'Tüm modellerin stüdyo fotoğrafı tanımlı.' },
  missing_specs: { title: 'Eksik teknik bilgi yok', text: 'Otomobil paketlerinin yakıt, vites ve motor gücü bilgileri tam.' },
  scrapers: { title: 'Tüm tarayıcılar güncel', text: 'Son taramada hata veren veya 30 saattir veri gelmeyen marka yok.' },
};

const SCRAPER_STATE: Record<string, { label: string; tone: 'err' | 'warn' }> = {
  err: { label: 'Hata', tone: 'err' },
  stale: { label: 'Güncel değil', tone: 'warn' },
};

function ModelTitle({ brand, slug, model, sub }: { brand: string; slug: string; model: string; sub?: string }) {
  return (
    <span className="fa-cell-main">
      <BrandMark name={brand} slug={slug} size={26} />
      <span className="fa-cell-copy">
        <span className="fa-cell-title">
          {brand} {model}
        </span>
        {sub ? (
          <span className="fa-cell-sub" title={sub}>
            {sub}
          </span>
        ) : null}
      </span>
    </span>
  );
}

export default async function QualityPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const one = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
  };

  const [counts, sync] = await Promise.all([getQualityCounts(), getSyncOverview()]);
  const scraperIssues = sync.scrapers.filter((s) => s.state === 'err' || s.state === 'stale');
  const tabCount = (k: TabKey) => (k === 'scrapers' ? scraperIssues.length : counts[k]);

  const rawType = one('type');
  const type: TabKey =
    rawType === 'scrapers' || KINDS.includes(rawType as IssueKind) ? (rawType as TabKey) : (KINDS.find((k) => counts[k] > 0) ?? 'no_price');

  const total = tabCount(type);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Number.parseInt(one('page') ?? '1', 10) || 1));
  const skip = (page - 1) * PAGE_SIZE;
  const href = makeHrefBuilder('/admin/quality', { type: rawType ? type : undefined });

  const high = highSeverityTotal(counts);
  const allIssues = KINDS.reduce((s, k) => s + counts[k], 0);
  const highParts = KINDS.filter((k) => ISSUE_META[k].severity === 'high' && counts[k] > 0).map((k) => `${fmtNum(counts[k])} ${ISSUE_META[k].label.toLocaleLowerCase('tr-TR')}`);

  let table: React.ReactNode = null;

  if (total === 0) {
    table = <Empty icon={<CheckCircle2 aria-hidden="true" />} title={EMPTY_TEXT[type].title} text={EMPTY_TEXT[type].text} />;
  } else if (type === 'missing_image') {
    const models = await prisma.model.findMany({
      where: { ...activeModel, OR: [{ imageUrl: null }, { imageUrl: '' }] },
      orderBy: [{ brand: { name: 'asc' } }, { name: 'asc' }],
      skip,
      take: PAGE_SIZE,
      select: {
        id: true,
        name: true,
        vehicleCategory: true,
        brand: { select: { name: true, slug: true } },
        _count: { select: { trims: { where: { isActive: true } } } },
      },
    });
    table = (
      <table className="fa-table">
        <thead>
          <tr>
            <th>Model</th>
            <th>Sınıf</th>
            <th className="num">Satıştaki paket</th>
            <th className="actions">
              <span className="fa-sr">İşlem</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {models.map((m) => (
            <tr key={m.id}>
              <td>
                <span className="fa-cell-main">
                  <Thumb src={null} alt="" />
                  <span className="fa-cell-copy">
                    <span className="fa-cell-title">
                      {m.brand.name} {m.name}
                    </span>
                    <span className="fa-cell-sub">Stüdyo fotoğrafı yok</span>
                  </span>
                </span>
              </td>
              <td className="muted">{CATEGORY_LABEL[m.vehicleCategory] ?? m.vehicleCategory}</td>
              <td className="num">{fmtNum(m._count.trims)}</td>
              <td className="actions">
                <Link href={`/admin/models/${m.id}`} className="fa-btn fa-btn--sm">
                  <ImagePlus aria-hidden="true" />
                  Görsel ekle
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  } else if (type === 'no_price') {
    const trims = await prisma.trim.findMany({
      where: { isActive: true, model: activeModel, prices: { none: {} } },
      orderBy: [{ model: { brand: { name: 'asc' } } }, { model: { name: 'asc' } }, { name: 'asc' }],
      skip,
      take: PAGE_SIZE,
      select: {
        id: true,
        name: true,
        engine: true,
        fuel: true,
        gear: true,
        powerHp: true,
        wltpRangeKm: true,
        createdAt: true,
        model: { select: { name: true, brand: { select: { name: true, slug: true } } } },
      },
    });
    table = (
      <table className="fa-table">
        <thead>
          <tr>
            <th>Model ve paket</th>
            <th>Teknik</th>
            <th className="num">Eklenme</th>
            <th className="actions">
              <span className="fa-sr">İşlem</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {trims.map((t) => (
            <tr key={t.id}>
              <td>
                <ModelTitle brand={t.model.brand.name} slug={t.model.brand.slug} model={t.model.name} sub={t.name} />
              </td>
              <td>
                <span className="fa-cell-sub" style={{ display: 'block', maxWidth: 300 }}>
                  {specLine(t)}
                </span>
              </td>
              <td className="num muted" title={fmtDate(t.createdAt)}>
                {fmtDateShort(t.createdAt)}
              </td>
              <td className="actions">
                <Link href={trimSearchHref(t.model.name, t.name)} className="fa-btn fa-btn--sm">
                  <Tag aria-hidden="true" />
                  Fiyat gir
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  } else if (type === 'no_trims') {
    const models = await prisma.model.findMany({
      where: { ...activeModel, trims: { none: { isActive: true } } },
      orderBy: [{ brand: { name: 'asc' } }, { name: 'asc' }],
      skip,
      take: PAGE_SIZE,
      select: {
        id: true,
        name: true,
        vehicleCategory: true,
        imageUrl: true,
        createdAt: true,
        brand: { select: { name: true, slug: true } },
        _count: { select: { trims: true } },
      },
    });
    table = (
      <table className="fa-table">
        <thead>
          <tr>
            <th>Model</th>
            <th>Sınıf</th>
            <th className="num">Eklenme tarihi</th>
            <th className="actions">
              <span className="fa-sr">İşlemler</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {models.map((m) => (
            <tr key={m.id}>
              <td>
                <span className="fa-cell-main">
                  <Thumb src={m.imageUrl} alt="" />
                  <span className="fa-cell-copy">
                    <Link href={`/admin/models/${m.id}`} className="fa-cell-title">
                      {m.brand.name} {m.name}
                    </Link>
                    <span className="fa-cell-sub">{m._count.trims > 0 ? `${fmtNum(m._count.trims)} paket satış dışı` : 'Hiç paket eklenmemiş'}</span>
                  </span>
                </span>
              </td>
              <td className="muted">{CATEGORY_LABEL[m.vehicleCategory] ?? m.vehicleCategory}</td>
              <td className="num muted">{fmtDate(m.createdAt)}</td>
              <td className="actions">
                <Link href={`/admin/trims/new?model=${encodeURIComponent(m.id)}`} className="fa-btn fa-btn--sm">
                  <Plus aria-hidden="true" />
                  Paket ekle
                </Link>
                <UnpublishModelButton id={m.id} name={`${m.brand.name} ${m.name}`} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  } else if (type === 'suspicious_change') {
    const changes = (await getPriceChanges({ sinceDays: 30, minAbsPct: 20, limit: 500 })).slice(skip, skip + PAGE_SIZE);
    table = (
      <table className="fa-table">
        <thead>
          <tr>
            <th>Model ve paket</th>
            <th className="num">Eski</th>
            <th className="num">Yeni</th>
            <th className="num">Değişim</th>
            <th className="num">Tarih</th>
            <th className="actions">
              <span className="fa-sr">İşlem</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {changes.map((c) => (
            <tr key={c.priceId}>
              <td>
                <ModelTitle brand={c.brandName} slug={c.brandSlug} model={c.modelName} sub={c.trimName} />
              </td>
              <td className="num muted">{fmtTRY(c.prev)}</td>
              <td className="num">
                <span className="fa-price">{fmtTRY(c.next)}</span>
              </td>
              <td className="num">
                <Delta pct={c.pct} />
              </td>
              <td className="num muted" title={fmtDateTime(c.date)}>
                {fmtDateShort(c.date)}
              </td>
              <td className="actions">
                <Link href={trimSearchHref(c.modelName, c.trimName)} className="fa-btn fa-btn--sm">
                  <Search aria-hidden="true" />
                  İncele
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  } else if (type === 'missing_specs') {
    const trims = await prisma.trim.findMany({
      where: {
        isActive: true,
        model: { ...activeModel, vehicleCategory: { not: 'Motosiklet' } },
        OR: [{ fuel: null }, { gear: null }, { powerHp: null }],
      },
      orderBy: [{ model: { brand: { name: 'asc' } } }, { model: { name: 'asc' } }, { name: 'asc' }],
      skip,
      take: PAGE_SIZE,
      select: {
        id: true,
        name: true,
        fuel: true,
        gear: true,
        powerHp: true,
        model: { select: { name: true, brand: { select: { name: true, slug: true } } } },
      },
    });
    table = (
      <table className="fa-table">
        <thead>
          <tr>
            <th>Model ve paket</th>
            <th>Eksik alanlar</th>
            <th className="actions">
              <span className="fa-sr">İşlem</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {trims.map((t) => (
            <tr key={t.id}>
              <td>
                <ModelTitle brand={t.model.brand.name} slug={t.model.brand.slug} model={t.model.name} sub={t.name} />
              </td>
              <td>
                <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
                  {!t.fuel ? <Badge tone="outline">Yakıt</Badge> : null}
                  {!t.gear ? <Badge tone="outline">Vites</Badge> : null}
                  {t.powerHp === null ? <Badge tone="outline">Motor gücü</Badge> : null}
                </span>
              </td>
              <td className="actions">
                <Link href={trimSearchHref(t.model.name, t.name)} className="fa-btn fa-btn--sm">
                  <Pencil aria-hidden="true" />
                  Düzenle
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  } else if (type === 'scrapers') {
    const brands = await prisma.brand.findMany({ select: { id: true, name: true, slug: true } });
    const byKey = new Map<string, (typeof brands)[number]>();
    for (const b of brands) {
      byKey.set(brandKey(b.slug), b);
      byKey.set(brandKey(b.name), b);
    }
    const rows = scraperIssues
      .slice()
      .sort((a, b) => (a.state === b.state ? a.label.localeCompare(b.label, 'tr') : a.state === 'err' ? -1 : 1))
      .slice(skip, skip + PAGE_SIZE)
      .map((s: ScraperRow) => ({ ...s, brand: byKey.get(s.key) ?? null }));
    table = (
      <table className="fa-table">
        <thead>
          <tr>
            <th>Marka</th>
            <th>Durum</th>
            <th>Son başarılı veri</th>
            <th>Son hata</th>
            <th className="actions">
              <span className="fa-sr">İşlem</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const meta = SCRAPER_STATE[r.state];
            const freshest = r.lastSuccessAt ?? r.dataUpdatedAt;
            const name = r.brand?.name ?? r.label;
            return (
              <tr key={r.file}>
                <td>
                  <span className="fa-cell-main">
                    <BrandMark name={name} slug={r.brand?.slug ?? r.key} />
                    <span className="fa-cell-copy">
                      {r.brand ? (
                        <Link href={`/admin/brands/${r.brand.id}`} className="fa-cell-title">
                          {name}
                        </Link>
                      ) : (
                        <span className="fa-cell-title">{name}</span>
                      )}
                    </span>
                  </span>
                </td>
                <td>{meta ? <Badge tone={meta.tone}>{meta.label}</Badge> : null}</td>
                <td className="nowrap" title={freshest ? fmtDateTime(freshest) : undefined}>
                  {freshest ? fmtAgo(freshest) : <span className="muted">Hiç veri yok</span>}
                </td>
                <td style={{ maxWidth: 360 }}>
                  {r.error ? (
                    <span className="fa-cell-sub" style={{ color: 'var(--fa-up)', whiteSpace: 'normal' }} title={r.error}>
                      {r.error.length > 120 ? `${r.error.slice(0, 120)}…` : r.error}
                    </span>
                  ) : (
                    <span className="muted">{`${STALE_HOURS} saattir yeni veri gelmedi`}</span>
                  )}
                </td>
                <td className="actions">
                  <Link href="/admin/sync" className="fa-link">
                    Senkronizasyon <ArrowRight aria-hidden="true" />
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    );
  }

  const tabs: Array<{ key: TabKey; label: string; count: number; high: boolean }> = [
    ...KINDS.map((k) => ({ key: k as TabKey, label: ISSUE_META[k].label, count: counts[k], high: ISSUE_META[k].severity === 'high' })),
    { key: 'scrapers' as TabKey, label: 'Tarayıcılar', count: scraperIssues.length, high: true },
  ];
  const help =
    type === 'scrapers' ? `Son taramada hata veren veya ${STALE_HOURS} saattir veri gelmeyen marka tarayıcıları.` : ISSUE_META[type].help;

  return (
    <>
      <Topbar title="Veri kalitesi" meta={allIssues > 0 ? `${fmtNum(allIssues)} kayıt incelenmeli` : 'İncelenecek kayıt yok'} />
      <div className="fa-canvas">
        {high > 0 ? (
          <Verdict tone="warn" title={`${fmtNum(high)} yüksek öncelikli sorun`} summary={highParts.join(' · ')} />
        ) : (
          <Verdict
            tone="ok"
            title="Katalog temiz"
            summary={
              counts.missing_specs > 0
                ? `Yüksek öncelikli sorun yok · ${fmtNum(counts.missing_specs)} pakette teknik bilgi eksik`
                : 'Yüksek öncelikli veri sorunu yok.'
            }
          />
        )}

        <section className="fa-section" aria-label="Sorun türleri">
          <nav className="fa-tabs" role="tablist" aria-label="Sorun türü">
            {tabs.map((t) => (
              <Link
                key={t.key}
                href={`/admin/quality?type=${t.key}`}
                className="fa-tab"
                role="tab"
                aria-selected={type === t.key}
                scroll={false}
              >
                {t.label}
                <Badge tone={t.count > 0 ? (t.high ? 'warn' : 'outline') : undefined}>{fmtNum(t.count)}</Badge>
              </Link>
            ))}
          </nav>
          <p className="fa-help">{help}</p>
          <div role="tabpanel">
            {total === 0 ? table : <div className="fa-table-wrap">{table}</div>}
            {total > 0 ? <Pager page={page} pageSize={PAGE_SIZE} total={total} buildHref={(p) => href({ type, page: p })} /> : null}
          </div>
        </section>
      </div>
    </>
  );
}

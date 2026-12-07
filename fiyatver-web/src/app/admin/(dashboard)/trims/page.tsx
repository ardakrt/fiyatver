import Link from 'next/link';
import type { Prisma } from '@prisma/client';
import { Filter, Plus, RefreshCw, X } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { Topbar } from '../_components/AdminShell';
import { ClearFilters, SearchBox, SegFilter, SelectFilter } from '../_components/QueryControls';
import { Empty, Pager, Section, makeHrefBuilder } from '../_components/ui';
import { effectivePrice, getLatestPrices } from '../_lib/queries';
import { fmtNum, pctChange } from '../_lib/format';
import { FUEL_OPTIONS } from './spec';
import { TrimQuickFilters, TrimsTable, type TrimRow } from './TrimsTable';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 50;
const PARAMS = ['q', 'brand', 'model', 'category', 'fuel', 'status', 'campaign', 'changed', 'noprice', 'sort', 'page'] as const;
const FILTER_PARAMS = ['q', 'brand', 'model', 'category', 'fuel', 'status', 'campaign', 'changed', 'noprice', 'sort'];
const CATEGORIES = ['Binek', 'Ticari', 'Motosiklet'] as const;
const FUELS = ['Benzin', 'Dizel', 'Hybrid', 'Elektrik'] as const;

const SORT_OPTIONS = [
  { value: 'price_asc', label: 'Fiyat: düşükten yükseğe' },
  { value: 'price_desc', label: 'Fiyat: yüksekten düşüğe' },
  { value: 'change', label: 'En büyük fiyat değişimi' },
  { value: 'saving', label: 'En yüksek kampanya indirimi' },
  { value: 'date', label: 'En yeni fiyat' },
];

type SP = Promise<Record<string, string | string[] | undefined>>;

/** Server-side cutoff timestamp (kept out of the component body for the purity lint). */
function daysAgoMs(days: number): number {
  return Date.now() - days * 86_400_000;
}

const collator = new Intl.Collator('tr-TR', { sensitivity: 'base', numeric: true });

export default async function TrimsPage({ searchParams }: { searchParams: SP }) {
  const raw = await searchParams;
  const sp: Record<string, string | undefined> = {};
  for (const k of PARAMS) {
    const v = raw[k];
    const s = (Array.isArray(v) ? v[0] : v)?.trim();
    if (s) sp[k] = s;
  }

  const words = (sp.q ?? '').split(/\s+/).filter(Boolean).slice(0, 8);
  const category = CATEGORIES.find((c) => c === sp.category);
  const fuel = FUELS.find((f) => f === sp.fuel);
  const status = sp.status === 'inactive' || sp.status === 'all' ? sp.status : 'active';
  const changedDays = sp.changed ? Math.min(365, Math.max(1, Number.parseInt(sp.changed, 10) || 7)) : null;
  const sort = SORT_OPTIONS.some((o) => o.value === sp.sort) ? (sp.sort as string) : 'brand';

  const where: Prisma.TrimWhereInput = {
    ...(status === 'active' ? { isActive: true } : status === 'inactive' ? { isActive: false } : {}),
    ...(sp.model ? { modelId: sp.model } : {}),
    ...(fuel ? { fuel } : {}),
    model: {
      ...(sp.brand ? { brandId: sp.brand } : {}),
      ...(category ? { vehicleCategory: category } : {}),
    },
    ...(words.length
      ? {
          AND: words.map((w) => ({
            OR: [
              { name: { contains: w, mode: 'insensitive' as const } },
              { engine: { contains: w, mode: 'insensitive' as const } },
              { model: { name: { contains: w, mode: 'insensitive' as const } } },
              { model: { brand: { name: { contains: w, mode: 'insensitive' as const } } } },
            ],
          })),
        }
      : {}),
  };

  const [trims, brands, activeTotal, modelCtx] = await Promise.all([
    prisma.trim.findMany({
      where,
      select: {
        id: true,
        name: true,
        engine: true,
        fuel: true,
        gear: true,
        powerHp: true,
        engineCc: true,
        wltpRangeKm: true,
        batteryKwh: true,
        dcChargeKw: true,
        fuelConsumption: true,
        acceleration0to100: true,
        isActive: true,
        model: { select: { id: true, name: true, isActive: true, brand: { select: { name: true, slug: true } } } },
      },
    }),
    prisma.brand.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    prisma.trim.count({ where: { isActive: true, model: { isActive: true, brand: { isActive: true } } } }),
    sp.model
      ? prisma.model.findUnique({ where: { id: sp.model }, select: { id: true, name: true, brand: { select: { name: true } } } })
      : Promise.resolve(null),
  ]);

  const latest = await getLatestPrices(trims.map((t) => t.id));

  let rows: TrimRow[] = trims.map((t) => {
    const p = latest.get(t.id);
    const amount = p ? Number(p.amount) : null;
    const campaign = p?.campaignAmount !== null && p?.campaignAmount !== undefined ? Number(p.campaignAmount) : null;
    const hasPrev = Boolean(p && p.prevAmount !== null && p.prevAmount !== undefined);
    const eff = effectivePrice(amount, campaign);
    const prevEff = hasPrev ? effectivePrice(Number(p!.prevAmount), p!.prevCampaignAmount !== null ? Number(p!.prevCampaignAmount) : null) : null;
    return {
      id: t.id,
      name: t.name,
      engine: t.engine,
      fuel: t.fuel,
      gear: t.gear,
      powerHp: t.powerHp,
      engineCc: t.engineCc,
      wltpRangeKm: t.wltpRangeKm,
      batteryKwh: t.batteryKwh,
      dcChargeKw: t.dcChargeKw,
      fuelConsumption: t.fuelConsumption,
      acceleration0to100: t.acceleration0to100,
      isActive: t.isActive,
      modelId: t.model.id,
      modelName: t.model.name,
      modelActive: t.model.isActive,
      brandName: t.model.brand.name,
      brandSlug: t.model.brand.slug,
      amount,
      campaign,
      date: p ? new Date(p.date).toISOString() : null,
      hasPrev,
      pct: hasPrev ? pctChange(prevEff, eff) : null,
    };
  });

  const eff = (r: TrimRow) => effectivePrice(r.amount, r.campaign);
  const saving = (r: TrimRow) => {
    const e = eff(r);
    return r.amount !== null && e !== null && e < r.amount ? r.amount - e : 0;
  };

  if (sp.campaign === '1') rows = rows.filter((r) => saving(r) > 0);
  if (sp.noprice === '1') rows = rows.filter((r) => r.amount === null);
  if (changedDays) {
    const since = daysAgoMs(changedDays);
    rows = rows.filter((r) => r.date && new Date(r.date).getTime() >= since && r.hasPrev && r.pct !== null && Math.abs(r.pct) >= 0.0001);
  }

  const byName = (a: TrimRow, b: TrimRow) =>
    collator.compare(a.brandName, b.brandName) || collator.compare(a.modelName, b.modelName) || collator.compare(a.name, b.name);
  const nullsLast = (a: number | null, b: number | null, dir: 1 | -1) => {
    if (a === null && b === null) return 0;
    if (a === null) return 1;
    if (b === null) return -1;
    return (a - b) * dir;
  };
  rows.sort((a, b) => {
    switch (sort) {
      case 'price_asc':
        return nullsLast(eff(a), eff(b), 1) || byName(a, b);
      case 'price_desc':
        return nullsLast(eff(a), eff(b), -1) || byName(a, b);
      case 'change':
        return nullsLast(a.pct === null ? null : Math.abs(a.pct), b.pct === null ? null : Math.abs(b.pct), -1) || byName(a, b);
      case 'saving':
        return saving(b) - saving(a) || byName(a, b);
      case 'date':
        return nullsLast(a.date ? Date.parse(a.date) : null, b.date ? Date.parse(b.date) : null, -1) || byName(a, b);
      default:
        return byName(a, b);
    }
  });

  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Number.parseInt(sp.page ?? '1', 10) || 1));
  const pageRows = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const href = makeHrefBuilder('/admin/trims', sp);
  const hasFilters = FILTER_PARAMS.some((k) => sp[k]);
  const newHref = sp.model ? `/admin/trims/new?model=${encodeURIComponent(sp.model)}` : '/admin/trims/new';

  return (
    <>
      <Topbar
        title="Paketler ve fiyatlar"
        meta={`${fmtNum(activeTotal)} satıştaki paket`}
        actions={
          <>
            <Link href="/admin/sync" className="fa-btn">
              <RefreshCw aria-hidden="true" />
              <span className="fa-btn__label">Fiyatları güncelle</span>
            </Link>
            <Link href={newHref} className="fa-btn fa-btn--primary">
              <Plus aria-hidden="true" />
              <span className="fa-btn__label">Yeni paket</span>
            </Link>
          </>
        }
      />
      <div className="fa-canvas">
        <Section
          title="Paket listesi"
          meta={`${fmtNum(total)} paket`}
          tools={<SelectFilter param="sort" label="Sıralama" allLabel="Marka ve model (A–Z)" options={SORT_OPTIONS} />}
        >
          {sp.model ? (
            <div className="fa-notice fa-context-line">
              <Filter aria-hidden="true" />
              <span style={{ flex: 1 }}>
                Model:{' '}
                {modelCtx ? (
                  <Link href={`/admin/models/${modelCtx.id}`} className="fa-link" style={{ display: 'inline' }}>
                    {modelCtx.brand.name} {modelCtx.name}
                  </Link>
                ) : (
                  'bulunamadı'
                )}
              </span>
              <Link href={href({ model: undefined, page: undefined })} className="fa-btn fa-btn--ghost fa-btn--sm" scroll={false}>
                <X aria-hidden="true" />
                Model filtresini kaldır
              </Link>
            </div>
          ) : null}

          <div className="fa-toolbar">
            <SearchBox placeholder="Marka, model, paket veya motor ara…" />
            <SelectFilter param="brand" label="Marka" allLabel="Tüm markalar" options={brands.map((b) => ({ value: b.id, label: b.name }))} />
            <SelectFilter param="fuel" label="Yakıt" allLabel="Tüm yakıtlar" options={FUEL_OPTIONS} />
            <SegFilter
              param="category"
              label="Sınıf"
              options={[
                { value: '', label: 'Tümü' },
                { value: 'Binek', label: 'Binek' },
                { value: 'Ticari', label: 'Ticari' },
                { value: 'Motosiklet', label: 'Motosiklet' },
              ]}
            />
          </div>
          <div className="fa-toolbar">
            <TrimQuickFilters />
            <SegFilter
              param="status"
              label="Satış durumu"
              options={[
                { value: '', label: 'Satışta' },
                { value: 'inactive', label: 'Satış dışı' },
                { value: 'all', label: 'Tümü' },
              ]}
            />
            <span className="fa-toolbar__spacer" />
            <ClearFilters params={FILTER_PARAMS} />
            <span className="fa-toolbar__count">{fmtNum(total)} sonuç</span>
          </div>

          {pageRows.length === 0 ? (
            hasFilters ? (
              <Empty
                icon={<Filter aria-hidden="true" />}
                title="Bu filtrelere uyan paket yok"
                text="Aramayı kısaltın veya filtreleri temizleyip tekrar deneyin."
                action={<ClearFilters params={FILTER_PARAMS} />}
              />
            ) : (
              <Empty
                title="Henüz satışta paket yok"
                text="Bir modele paket ekleyip ilk fiyatını girdiğinizde burada listelenir."
                action={
                  <Link href={newHref} className="fa-btn fa-btn--sm fa-btn--primary">
                    <Plus aria-hidden="true" />
                    Yeni paket
                  </Link>
                }
              />
            )
          ) : (
            <>
              <TrimsTable rows={pageRows} />
              <Pager page={page} pageSize={PAGE_SIZE} total={total} buildHref={(p) => href({ page: p })} noun="paket" />
            </>
          )}
        </Section>
      </div>
    </>
  );
}

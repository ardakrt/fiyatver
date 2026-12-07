import Link from 'next/link';
import { ArrowRight, Boxes, ImageOff, ListChecks, Plus, RefreshCw, Sparkles, TrendingDown } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { Topbar } from './_components/AdminShell';
import { BrandMark } from './_components/BrandMark';
import { Badge, Delta, Empty, Kpi, KpiStrip, Section, Thumb, Verdict, type Tone } from './_components/ui';
import {
  ISSUE_META,
  effectivePrice,
  getChangeActivity,
  getLatestPrices,
  getPriceChanges,
  getQualityCounts,
  highSeverityTotal,
  type IssueKind,
} from './_lib/queries';
import { STALE_HOURS, getSyncOverview } from './_lib/sync';
import { ageHours, fmtAgo, fmtDateShort, fmtDateTime, fmtNum, fmtTRY, fmtTime } from './_lib/format';

export const dynamic = 'force-dynamic';

const ACTION_LABEL: Record<string, string> = { create: 'ekledi', update: 'güncelledi', delete: 'sildi' };
const ENTITY_LABEL: Record<string, string> = {
  brand: 'Marka',
  model: 'Model',
  trim: 'Paket',
  price: 'Fiyat',
  user: 'Üye',
  cache: 'Önbellek',
  scraper: 'Tarama',
};

const ISSUE_HREF: Record<IssueKind, string> = {
  no_price: '/admin/quality?type=no_price',
  no_trims: '/admin/quality?type=no_trims',
  suspicious_change: '/admin/quality?type=suspicious_change',
  missing_image: '/admin/quality?type=missing_image',
  missing_specs: '/admin/quality?type=missing_specs',
};

export default async function OverviewPage() {
  const activeModel = { isActive: true, brand: { isActive: true } } as const;
  const [sync, quality, activity, changes7, recentChanges, brands, models, trimsActive, users, favorites, alerts, logs] =
    await Promise.all([
      getSyncOverview(),
      getQualityCounts(),
      getChangeActivity(14),
      getPriceChanges({ sinceDays: 7, limit: 1000 }),
      getPriceChanges({ limit: 8 }),
      prisma.brand.count({ where: { isActive: true } }),
      prisma.model.groupBy({ by: ['vehicleCategory'], where: activeModel, _count: { _all: true } }),
      prisma.trim.findMany({
        where: { isActive: true, model: activeModel },
        select: {
          id: true,
          name: true,
          model: { select: { id: true, name: true, imageUrl: true, brand: { select: { name: true, slug: true } } } },
        },
      }),
      prisma.profile.count(),
      prisma.favorite.count(),
      prisma.priceAlert.count({ where: { isActive: true } }),
      prisma.activityLog.findMany({ orderBy: { createdAt: 'desc' }, take: 6 }),
    ]);

  const latest = await getLatestPrices();
  const campaigns = trimsActive
    .flatMap((t) => {
      const p = latest.get(t.id);
      if (!p || !p.campaignAmount || p.campaignAmount <= 0 || p.campaignAmount >= p.amount) return [];
      return [{ trim: t, amount: p.amount, campaign: p.campaignAmount, saving: p.amount - p.campaignAmount }];
    })
    .sort((a, b) => b.saving - a.saving);
  const avgSaving = campaigns.length ? campaigns.reduce((s, c) => s + c.saving, 0) / campaigns.length : 0;

  const modelTotal = models.reduce((s, m) => s + m._count._all, 0);
  const byCat = Object.fromEntries(models.map((m) => [m.vehicleCategory, m._count._all])) as Record<string, number>;
  const up7 = changes7.filter((c) => c.pct > 0).length;
  const down7 = changes7.length - up7;
  const issues = highSeverityTotal(quality);

  // Sync verdict
  const age = ageHours(sync.lastDataAt);
  let tone: Tone = 'ok';
  let title = 'Fiyat senkronizasyonu sağlıklı';
  if (sync.counts.err > 0) {
    tone = 'err';
    title = `${sync.counts.err} marka son taramada güncellenemedi`;
  } else if (age === null) {
    tone = 'muted';
    title = 'Henüz otomatik tarama kaydı yok';
  } else if (age > STALE_HOURS) {
    tone = 'warn';
    title = 'Fiyatlar bir süredir güncellenmedi';
  }
  const lastRun = sync.lastRun;
  const summaryParts = [
    sync.lastDataAt ? `Son veri ${fmtAgo(sync.lastDataAt)}` : null,
    lastRun ? `${lastRun.succeeded}/${lastRun.total} marka başarılı` : null,
    `Sonraki otomatik tarama ${fmtDateShort(sync.nextRunAt)} ${fmtTime(sync.nextRunAt)}`,
  ].filter(Boolean);

  const maxDay = Math.max(1, ...activity.map((d) => d.up + d.down));

  return (
    <>
      <Topbar
        title="Genel bakış"
        meta={sync.lastDataAt ? `Son fiyat verisi ${fmtAgo(sync.lastDataAt)}` : undefined}
        actions={
          <>
            <Link href="/admin/trims/new" className="fa-btn">
              <Plus aria-hidden="true" />
              <span className="fa-btn__label">Paket ekle</span>
            </Link>
            <Link href="/admin/sync" className="fa-btn fa-btn--primary">
              <RefreshCw aria-hidden="true" />
              <span className="fa-btn__label">Fiyatları güncelle</span>
            </Link>
          </>
        }
      />
      <div className="fa-canvas">
        <Verdict tone={tone} title={title} summary={summaryParts.join(' · ')} href="/admin/sync" actionLabel="Senkronizasyona git" />

        <KpiStrip>
          <Kpi
            label="Yayındaki modeller"
            value={fmtNum(modelTotal)}
            sub={`${fmtNum(byCat.Binek ?? 0)} binek · ${fmtNum(byCat.Ticari ?? 0)} ticari · ${fmtNum(byCat.Motosiklet ?? 0)} motosiklet`}
            href="/admin/models"
          />
          <Kpi label="Satıştaki paketler" value={fmtNum(trimsActive.length)} sub={`${fmtNum(brands)} marka`} href="/admin/trims" />
          <Kpi
            label="Son 7 gün fiyat değişimi"
            value={fmtNum(changes7.length)}
            sub={`${fmtNum(up7)} zam · ${fmtNum(down7)} indirim`}
            href="/admin/trims?changed=7"
          />
          <Kpi
            label="Kampanyalı paket"
            value={fmtNum(campaigns.length)}
            tone={campaigns.length ? 'down' : undefined}
            sub={campaigns.length ? `Ortalama ${fmtTRY(avgSaving)} indirim` : 'Aktif kampanya yok'}
            href="/admin/trims?campaign=1"
          />
          <Kpi label="Üyeler" value={fmtNum(users)} sub={`${fmtNum(favorites)} favori · ${fmtNum(alerts)} aktif alarm`} href="/admin/users" />
          <Kpi
            label="Veri sorunları"
            value={fmtNum(issues)}
            tone={issues ? 'warn' : undefined}
            sub={issues ? 'İncelenmesi gereken kayıt' : 'Her şey yolunda'}
            href="/admin/quality"
          />
        </KpiStrip>

        <div className="fa-grid-2">
          <Section title="Fiyat hareketleri" meta="Son 14 gün">
            <div className="fa-chart">
              <div className="fa-chart__plot" role="img" aria-label="Son 14 günün günlük zam ve indirim sayıları">
                {activity.map((d) => (
                  <div className="fa-chart__col" key={d.day} tabIndex={0}>
                    <span className="fa-chart__tip">
                      {fmtDateShort(d.day + 'T12:00:00')}: {d.up} zam, {d.down} indirim
                    </span>
                    {d.up > 0 ? <span className="fa-chart__bar" data-k="up" style={{ height: `${(d.up / maxDay) * 100}%` }} /> : null}
                    {d.down > 0 ? <span className="fa-chart__bar" data-k="down" style={{ height: `${(d.down / maxDay) * 100}%` }} /> : null}
                  </div>
                ))}
              </div>
              <div className="fa-chart__axis" aria-hidden="true">
                {activity.map((d, i) => (
                  <span key={d.day}>{i % 2 === activity.length % 2 ? fmtDateShort(d.day + 'T12:00:00').replace(/\s\w+$/, '') : ''}</span>
                ))}
              </div>
              <div className="fa-chart__legend">
                <span>
                  <i style={{ background: 'var(--fa-up)' }} />
                  Zam
                </span>
                <span>
                  <i style={{ background: 'var(--fa-down)' }} />
                  İndirim
                </span>
              </div>
            </div>
          </Section>

          <Section title="Dikkat gerektirenler" tools={<Link className="fa-link" href="/admin/quality">Veri kalitesi <ArrowRight aria-hidden="true" /></Link>}>
            <div className="fa-list">
              {(Object.keys(ISSUE_META) as IssueKind[]).map((k) => (
                <Link key={k} href={ISSUE_HREF[k]} className="fa-list__row">
                  <span className="fa-empty__icon" style={{ width: 30, height: 30, borderRadius: 8 }}>
                    {k === 'missing_image' ? <ImageOff aria-hidden="true" /> : k === 'suspicious_change' ? <TrendingDown aria-hidden="true" /> : k === 'missing_specs' ? <ListChecks aria-hidden="true" /> : <Boxes aria-hidden="true" />}
                  </span>
                  <span className="fa-cell-copy">
                    <span className="fa-cell-title">{ISSUE_META[k].label}</span>
                    <span className="fa-cell-sub">{ISSUE_META[k].help}</span>
                  </span>
                  <span className="fa-list__end">
                    {quality[k] > 0 ? (
                      <Badge tone={ISSUE_META[k].severity === 'high' ? 'warn' : 'outline'}>{fmtNum(quality[k])}</Badge>
                    ) : (
                      <Badge tone="ok">Temiz</Badge>
                    )}
                  </span>
                </Link>
              ))}
            </div>
          </Section>
        </div>

        <div className="fa-grid-2">
          <Section
            title="Son fiyat değişimleri"
            tools={<Link className="fa-link" href="/admin/trims?changed=30">Tümü <ArrowRight aria-hidden="true" /></Link>}
          >
            {recentChanges.length === 0 ? (
              <Empty title="Henüz fiyat değişimi yok" text="Bir paketin fiyatı değiştiğinde burada eski ve yeni tutarıyla görünür." />
            ) : (
              <div className="fa-table-wrap">
                <table className="fa-table">
                  <thead>
                    <tr>
                      <th>Model ve paket</th>
                      <th className="num">Eski</th>
                      <th className="num">Yeni</th>
                      <th className="num">Değişim</th>
                      <th className="num">Tarih</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentChanges.map((c) => (
                      <tr key={c.priceId}>
                        <td>
                          <Link href={`/admin/trims?q=${encodeURIComponent(`${c.modelName} ${c.trimName}`)}`} className="fa-cell-main">
                            <BrandMark name={c.brandName} slug={c.brandSlug} size={26} />
                            <span className="fa-cell-copy">
                              <span className="fa-cell-title">
                                {c.brandName} {c.modelName}
                              </span>
                              <span className="fa-cell-sub">{c.trimName}</span>
                            </span>
                          </Link>
                        </td>
                        <td className="num muted">{fmtTRY(c.prev)}</td>
                        <td className="num">
                          <span className="fa-price">{fmtTRY(c.next)}</span>
                        </td>
                        <td className="num">
                          <Delta pct={c.pct} />
                        </td>
                        <td className="num muted">{fmtDateShort(c.date)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>

          <Section
            title="En yüksek kampanyalar"
            meta={campaigns.length ? `${fmtNum(campaigns.length)} paket` : undefined}
            tools={<Link className="fa-link" href="/admin/trims?campaign=1&sort=saving">Tümü <ArrowRight aria-hidden="true" /></Link>}
          >
            {campaigns.length === 0 ? (
              <Empty icon={<Sparkles aria-hidden="true" />} title="Aktif kampanya yok" text="Distribütör listesinde kampanyalı fiyat görüldüğünde burada sıralanır." />
            ) : (
              <div className="fa-list">
                {campaigns.slice(0, 6).map((c) => (
                  <Link key={c.trim.id} href={`/admin/models/${c.trim.model.id}`} className="fa-list__row">
                    <Thumb src={c.trim.model.imageUrl} alt="" />
                    <span className="fa-cell-copy">
                      <span className="fa-cell-title">
                        {c.trim.model.brand.name} {c.trim.model.name}
                      </span>
                      <span className="fa-cell-sub">{c.trim.name}</span>
                    </span>
                    <span className="fa-list__end">
                      <span className="fa-price">{fmtTRY(effectivePrice(c.amount, c.campaign))}</span>
                      <span className="fa-delta" data-dir="down">
                        −{fmtTRY(c.saving)}
                      </span>
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </Section>
        </div>

        <Section title="Son yönetim işlemleri" tools={<Link className="fa-link" href="/admin/logs">İşlem geçmişi <ArrowRight aria-hidden="true" /></Link>}>
          {logs.length === 0 ? (
            <Empty title="Henüz işlem yok" text="Panelden yapılan ekleme, düzenleme ve silme işlemleri burada listelenir." />
          ) : (
            <div className="fa-list">
              {logs.map((l) => (
                <div key={l.id} className="fa-list__row">
                  <Badge tone={l.action === 'delete' ? 'err' : l.action === 'create' ? 'ok' : 'outline'}>{ENTITY_LABEL[l.entity] ?? l.entity}</Badge>
                  <span className="fa-cell-copy">
                    <span className="fa-cell-title" style={{ maxWidth: 'none' }}>
                      {l.userName ?? 'Sistem'} {l.entityName ? `“${l.entityName}”` : ''} {ACTION_LABEL[l.action] ?? l.action}
                    </span>
                    {l.details ? <span className="fa-cell-sub" style={{ maxWidth: 'none' }}>{l.details}</span> : null}
                  </span>
                  <span className="fa-list__end muted" style={{ fontSize: 12.5, color: 'var(--fa-ink-3)' }}>
                    {fmtDateTime(l.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Section>
      </div>
    </>
  );
}

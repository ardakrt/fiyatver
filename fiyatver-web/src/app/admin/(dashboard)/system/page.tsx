import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { Topbar } from '../_components/AdminShell';
import { Badge, Section } from '../_components/ui';
import { SCHEDULE_LABEL, getSyncOverview } from '../_lib/sync';
import { fmtAgo, fmtDate, fmtDateShort, fmtDateTime, fmtNum, fmtTime } from '../_lib/format';
import { ImageOptimizer, ServerMonitor, StorefrontRefresh, ThemeChoice } from './SystemClient';

export const dynamic = 'force-dynamic';

const SOURCE_LABEL: Record<string, string> = { timer: 'Otomatik', panel: 'Panelden', manual: 'Elle' };

function fmtBytes(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes)) return '—';
  const mb = bytes / 1024 / 1024;
  if (mb >= 1024) return `${(mb / 1024).toLocaleString('tr-TR', { maximumFractionDigits: 2 })} GB`;
  return `${mb.toLocaleString('tr-TR', { maximumFractionDigits: mb < 10 ? 1 : 0 })} MB`;
}

async function databaseSize(): Promise<number | null> {
  try {
    const rows = await prisma.$queryRaw<Array<{ size: bigint }>>`SELECT pg_database_size(current_database())::bigint AS size`;
    return rows[0] ? Number(rows[0].size) : null;
  } catch {
    return null;
  }
}

const copyStyle = { margin: 0, color: 'var(--fa-ink-2)', fontSize: 13 } as const;

export default async function SystemPage() {
  const [counts, size, oldestPrice, sync, imagesWaiting] = await Promise.all([
    Promise.all([
      prisma.brand.count(),
      prisma.model.count(),
      prisma.trim.count(),
      prisma.price.count(),
      prisma.option.count(),
      prisma.optionPrice.count(),
      prisma.profile.count(),
      prisma.session.count(),
      prisma.favorite.count(),
      prisma.priceAlert.count(),
      prisma.notification.count(),
      prisma.activityLog.count(),
    ]),
    databaseSize(),
    prisma.price.aggregate({ _min: { date: true } }),
    getSyncOverview(),
    prisma.model.count({
      where: {
        isActive: true,
        imageUrl: { not: null },
        AND: [{ NOT: { imageUrl: { contains: '.webp' } } }, { NOT: { imageUrl: { startsWith: '/media/' } } }],
      },
    }),
  ]);

  const tableRows: Array<[string, number]> = [
    'Marka',
    'Model',
    'Paket',
    'Fiyat kaydı',
    'Opsiyon',
    'Opsiyon fiyatı',
    'Üye',
    'Oturum',
    'Favori',
    'Fiyat alarmı',
    'Bildirim',
    'İşlem kaydı',
  ].map((label, i) => [label, counts[i]]);

  const last = sync.lastRun;
  const lastOk = last ? last.failed.length === 0 : false;

  return (
    <>
      <Topbar title="Sistem ve ayarlar" meta={size !== null ? `Veritabanı ${fmtBytes(size)}` : undefined} />
      <div className="fa-canvas">
        <ServerMonitor />

        <div className="fa-grid-2">
          <Section title="Veritabanı" meta={size !== null ? fmtBytes(size) : undefined}>
            <div className="fa-panel">
              <div className="fa-panel__body">
                <dl className="fa-dl">
                  <dt>Veritabanı boyutu</dt>
                  <dd>{fmtBytes(size)}</dd>
                  <dt>Fiyat geçmişi başlangıcı</dt>
                  <dd>{fmtDate(oldestPrice._min.date)}</dd>
                </dl>
              </div>
              <div className="fa-table-wrap">
                <table className="fa-table">
                  <thead>
                    <tr>
                      <th style={{ paddingLeft: 18 }}>Tablo</th>
                      <th className="num" style={{ paddingRight: 18 }}>
                        Kayıt sayısı
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {tableRows.map(([label, n]) => (
                      <tr key={label}>
                        <td style={{ paddingLeft: 18, height: 38 }}>{label}</td>
                        <td className="num" style={{ paddingRight: 18, height: 38 }}>
                          {fmtNum(n)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </Section>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 28, minWidth: 0 }}>
            <Section title="Otomatik fiyat senkronizasyonu">
              <div className="fa-panel">
                <div className="fa-panel__body">
                  <dl className="fa-dl">
                    <dt>Zamanlama</dt>
                    <dd>{SCHEDULE_LABEL}</dd>
                    <dt>Sonraki çalışma</dt>
                    <dd title={fmtAgo(sync.nextRunAt)}>
                      {fmtDateShort(sync.nextRunAt)} {fmtTime(sync.nextRunAt)}
                    </dd>
                    <dt>Son çalışma</dt>
                    <dd>{last ? fmtDateTime(last.startedAt) : <span className="muted">Henüz yok</span>}</dd>
                    {last ? (
                      <>
                        <dt>Sonuç</dt>
                        <dd>
                          <Badge tone={lastOk ? 'ok' : last.succeeded === 0 ? 'err' : 'warn'}>
                            {last.succeeded}/{last.total} marka başarılı
                          </Badge>
                        </dd>
                        <dt>Başlatan</dt>
                        <dd>{SOURCE_LABEL[last.source] ?? last.source}</dd>
                      </>
                    ) : null}
                    <dt>Son fiyat verisi</dt>
                    <dd>{sync.lastDataAt ? fmtAgo(sync.lastDataAt) : '—'}</dd>
                  </dl>
                </div>
                <div className="fa-panel__foot">
                  <Link href="/admin/sync" className="fa-btn">
                    Senkronizasyona git
                    <ArrowRight aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </Section>

            <Section title="Vitrin">
              <div className="fa-panel">
                <div className="fa-panel__body">
                  <p style={copyStyle}>
                    Site, sayfaları hızlı açılsın diye bir süre önbellekte tutar. Bir değişiklik sitede hemen görünmüyorsa vitrini yenileyin; tüm sayfalar bir
                    sonraki ziyarette güncel verilerle yeniden oluşturulur.
                  </p>
                </div>
                <div className="fa-panel__foot">
                  <StorefrontRefresh />
                </div>
              </div>
            </Section>
          </div>
        </div>

        <div className="fa-grid-2 fa-grid-2--even">
          <Section title="Görseller" meta={imagesWaiting > 0 ? `${fmtNum(imagesWaiting)} görsel bekliyor` : 'Tümü optimize'}>
            <div className="fa-panel">
              <div className="fa-panel__body">
                <p style={copyStyle}>
                  Başka sitelerden bağlanan model görselleri her seferinde 5 adet olmak üzere indirilir, küçültülür ve hızlı açılan WebP biçiminde kendi
                  sunucumuza kaydedilir.
                </p>
                <dl className="fa-dl">
                  <dt>Dönüştürülmeyi bekleyen</dt>
                  <dd>{fmtNum(imagesWaiting)} model</dd>
                </dl>
                <ImageOptimizer pending={imagesWaiting} />
              </div>
            </div>
          </Section>

          <Section title="Görünüm">
            <div className="fa-panel">
              <div className="fa-panel__body">
                <p style={copyStyle}>
                  Panelin ve sitenin bu tarayıcıdaki renk teması. “Sistem” seçildiğinde cihazınızın koyu/açık ayarı izlenir.
                </p>
                <div>
                  <ThemeChoice />
                </div>
              </div>
            </div>
          </Section>
        </div>
      </div>
    </>
  );
}

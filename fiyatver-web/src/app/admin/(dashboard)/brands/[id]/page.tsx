import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, Car, ChevronLeft, ExternalLink, List, Plus } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { Topbar } from '../../_components/AdminShell';
import { Badge, Empty, Thumb } from '../../_components/ui';
import { fmtAgo, fmtDate, fmtNum, fmtTRY } from '../../_lib/format';
import { getLatestPrices } from '../../_lib/queries';
import { BrandDangerZone, BrandForm } from '../BrandParts';
import { brandPublicPath, fmtRange } from '../_lib';
import { brandStats } from '../_data';

export const dynamic = 'force-dynamic';

const MODEL_LIMIT = 12;

export default async function BrandEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const brand = await prisma.brand.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      slug: true,
      isActive: true,
      createdAt: true,
      models: {
        orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
        select: {
          id: true,
          name: true,
          imageUrl: true,
          isActive: true,
          vehicleCategory: true,
          trims: { select: { id: true, isActive: true } },
        },
      },
    },
  });
  if (!brand) notFound();

  const latest = await getLatestPrices(brand.models.flatMap((m) => m.trims.map((t) => t.id)));
  const s = brandStats(brand.models, latest);
  const publicPath = brandPublicPath(brand.slug, s.motorcycleOnly);

  return (
    <>
      <Topbar
        title={brand.name}
        meta="Marka ayarları"
        actions={
          <>
            <a href={publicPath} target="_blank" rel="noopener noreferrer" className="fa-btn">
              <ExternalLink aria-hidden="true" />
              <span className="fa-btn__label">Sitede aç</span>
            </a>
            <Link href={`/admin/models?brand=${brand.id}`} className="fa-btn">
              <List aria-hidden="true" />
              <span className="fa-btn__label">Modellerini gör</span>
            </Link>
          </>
        }
      />
      <div className="fa-canvas">
        <Link href="/admin/brands" className="fa-backlink">
          <ChevronLeft aria-hidden="true" />
          Markalar
        </Link>

        <div className="fa-grid-form">
          <BrandForm
            id={brand.id}
            initial={{ name: brand.name, slug: brand.slug, isActive: brand.isActive }}
            section={s.motorcycleOnly ? 'motosiklet' : 'fiyatlar'}
          />

          <div className="fa-bm-aside">
            <section className="fa-panel" aria-labelledby="brand-summary">
              <div className="fa-panel__head">
                <h2 className="fa-panel__title" id="brand-summary">
                  Özet
                </h2>
                {brand.isActive ? <Badge tone="ok">Yayında</Badge> : <Badge tone="outline">Yayında değil</Badge>}
              </div>
              <div className="fa-panel__body">
                <dl className="fa-dl">
                  <dt>Model</dt>
                  <dd>
                    {fmtNum(s.activeModels)}
                    {s.totalModels > s.activeModels ? <span style={{ color: 'var(--fa-ink-3)', fontWeight: 500 }}> / {fmtNum(s.totalModels)}</span> : null}
                  </dd>
                  <dt>Paket</dt>
                  <dd>{fmtNum(s.activeTrims)}</dd>
                  <dt>Kampanyalı paket</dt>
                  <dd style={s.campaigns ? { color: 'var(--fa-down)' } : undefined}>{fmtNum(s.campaigns)}</dd>
                  <dt>Fiyat aralığı</dt>
                  <dd>{fmtRange(s.min, s.max, fmtTRY)}</dd>
                  <dt>Son fiyat değişimi</dt>
                  <dd title={s.lastPriceAt ? fmtDate(s.lastPriceAt) : undefined}>{s.lastPriceAt ? fmtAgo(s.lastPriceAt) : '—'}</dd>
                  <dt>Oluşturulma</dt>
                  <dd>{fmtDate(brand.createdAt)}</dd>
                </dl>
              </div>
            </section>

            <section className="fa-panel" aria-labelledby="brand-models">
              <div className="fa-panel__head">
                <h2 className="fa-panel__title" id="brand-models">
                  Modeller
                </h2>
                <Link href={`/admin/models/new?brand=${brand.id}`} className="fa-btn fa-btn--sm">
                  <Plus aria-hidden="true" />
                  Model ekle
                </Link>
              </div>
              {brand.models.length === 0 ? (
                <Empty icon={<Car aria-hidden="true" />} title="Bu markada model yok" text="Model ekleyerek markayı sitede listelemeye başlayın." />
              ) : (
                <div className="fa-bm-list">
                  {brand.models.slice(0, MODEL_LIMIT).map((m) => {
                    const trims = m.trims.filter((t) => t.isActive).length;
                    return (
                      <Link key={m.id} href={`/admin/models/${m.id}`} className="fa-list__row">
                        <Thumb src={m.imageUrl} alt="" />
                        <span className="fa-cell-copy">
                          <span className="fa-cell-title" style={{ maxWidth: 150 }}>
                            {m.name}
                          </span>
                          <span className="fa-cell-sub">{fmtNum(trims)} paket</span>
                        </span>
                        <span className="fa-list__end">
                          {m.isActive ? <Badge tone="ok">Yayında</Badge> : <Badge tone="outline">Gizli</Badge>}
                        </span>
                      </Link>
                    );
                  })}
                  {brand.models.length > MODEL_LIMIT ? (
                    <div className="fa-list__row">
                      <Link href={`/admin/models?brand=${brand.id}`} className="fa-link">
                        Tümünü gör ({fmtNum(brand.models.length)}) <ArrowRight aria-hidden="true" />
                      </Link>
                    </div>
                  ) : null}
                </div>
              )}
            </section>

            <BrandDangerZone id={brand.id} name={brand.name} />
          </div>
        </div>
      </div>
    </>
  );
}

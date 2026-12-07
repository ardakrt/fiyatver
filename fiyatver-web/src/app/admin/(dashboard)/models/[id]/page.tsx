import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChevronLeft, ExternalLink, Layers, Plus } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { Topbar } from '../../_components/AdminShell';
import { Badge, Empty } from '../../_components/ui';
import { CATEGORY_LABEL, fmtAgo, fmtDate, fmtNum, fmtTRY } from '../../_lib/format';
import { effectivePrice, getLatestPrices } from '../../_lib/queries';
import { fmtRange, isValidCampaign, modelPublicPath } from '../../brands/_lib';
import { trimPriceStats } from '../../brands/_data';
import { ModelDangerZone, ModelForm } from '../ModelParts';

export const dynamic = 'force-dynamic';

export default async function ModelEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const model = await prisma.model.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      slug: true,
      imageUrl: true,
      isActive: true,
      vehicleCategory: true,
      bodyType: true,
      trunkVolumeL: true,
      brand: { select: { id: true, name: true, slug: true } },
      trims: { select: { id: true, name: true, isActive: true } },
      _count: { select: { favorites: true, priceAlerts: { where: { isActive: true } } } },
    },
  });
  if (!model) notFound();

  const latest = await getLatestPrices(model.trims.map((t) => t.id));
  const s = trimPriceStats(model.trims, latest);
  const fullName = `${model.brand.name} ${model.name}`;
  const publicPath = modelPublicPath(model.brand.slug, model.slug, model.vehicleCategory);

  const collator = new Intl.Collator('tr-TR');
  const trims = model.trims
    .map((t) => {
      const p = latest.get(t.id);
      return {
        ...t,
        amount: p?.amount ?? null,
        price: p ? effectivePrice(p.amount, p.campaignAmount) : null,
        campaign: p ? isValidCampaign(p.amount, p.campaignAmount) : false,
      };
    })
    .sort(
      (a, b) =>
        Number(b.isActive) - Number(a.isActive) ||
        (a.price ?? Number.POSITIVE_INFINITY) - (b.price ?? Number.POSITIVE_INFINITY) ||
        collator.compare(a.name, b.name),
    );

  return (
    <>
      <Topbar
        title={fullName}
        meta={CATEGORY_LABEL[model.vehicleCategory] ?? model.vehicleCategory}
        actions={
          <>
            <Link href={`/admin/trims?model=${model.id}`} className="fa-btn">
              <Layers aria-hidden="true" />
              <span className="fa-btn__label">Paketleri yönet</span>
            </Link>
            <a href={publicPath} target="_blank" rel="noopener noreferrer" className="fa-btn">
              <ExternalLink aria-hidden="true" />
              <span className="fa-btn__label">Sitede aç</span>
            </a>
          </>
        }
      />
      <div className="fa-canvas">
        <Link href="/admin/models" className="fa-backlink">
          <ChevronLeft aria-hidden="true" />
          Modeller
        </Link>

        <div className="fa-grid-form">
          <ModelForm
            id={model.id}
            brandName={model.brand.name}
            brands={[model.brand]}
            initial={{
              brandId: model.brand.id,
              vehicleCategory: model.vehicleCategory,
              name: model.name,
              slug: model.slug,
              bodyType: model.bodyType ?? '',
              trunkVolumeL: model.trunkVolumeL === null ? '' : String(model.trunkVolumeL),
              imageUrl: model.imageUrl ?? '',
              isActive: model.isActive,
            }}
          />

          <div className="fa-bm-aside">
            <section className="fa-panel" aria-labelledby="model-summary">
              <div className="fa-panel__head">
                <h2 className="fa-panel__title" id="model-summary">
                  Özet
                </h2>
                {model.isActive ? <Badge tone="ok">Yayında</Badge> : <Badge tone="outline">Yayında değil</Badge>}
              </div>
              <div className="fa-panel__body">
                <dl className="fa-dl">
                  <dt>Paket</dt>
                  <dd>
                    {fmtNum(s.activeTrims)}
                    {model.trims.length > s.activeTrims ? (
                      <span style={{ color: 'var(--fa-ink-3)', fontWeight: 500 }}> / {fmtNum(model.trims.length)}</span>
                    ) : null}
                  </dd>
                  <dt>Kampanyalı paket</dt>
                  <dd style={s.campaigns ? { color: 'var(--fa-down)' } : undefined}>{fmtNum(s.campaigns)}</dd>
                  <dt>Fiyat aralığı</dt>
                  <dd>{fmtRange(s.min, s.max, fmtTRY)}</dd>
                  <dt>Son fiyat değişimi</dt>
                  <dd title={s.lastPriceAt ? fmtDate(s.lastPriceAt) : undefined}>{s.lastPriceAt ? fmtAgo(s.lastPriceAt) : '—'}</dd>
                  <dt>Favoriye ekleyen</dt>
                  <dd>{fmtNum(model._count.favorites)}</dd>
                  <dt>Aktif fiyat alarmı</dt>
                  <dd>{fmtNum(model._count.priceAlerts)}</dd>
                </dl>
              </div>
            </section>

            <section className="fa-panel" aria-labelledby="model-trims">
              <div className="fa-panel__head">
                <h2 className="fa-panel__title" id="model-trims">
                  Paketler
                </h2>
                <Link href={`/admin/trims/new?model=${model.id}`} className="fa-btn fa-btn--sm">
                  <Plus aria-hidden="true" />
                  Paket ekle
                </Link>
              </div>
              {trims.length === 0 ? (
                <Empty icon={<Layers aria-hidden="true" />} title="Bu modelde paket yok" text="Paket ve fiyat ekleyince model sitede fiyatıyla listelenir." />
              ) : (
                <div className="fa-bm-list">
                  {trims.map((t) => (
                    <Link key={t.id} href={`/admin/trims?model=${model.id}`} className="fa-list__row" style={t.isActive ? undefined : { opacity: 0.6 }}>
                      <span className="fa-cell-copy">
                        <span className="fa-cell-title" style={{ maxWidth: 170 }} title={t.name}>
                          {t.name}
                        </span>
                        <span className="fa-cell-sub">{t.isActive ? 'Satışta' : 'Satışta değil'}</span>
                      </span>
                      <span className="fa-list__end">
                        <span className="fa-price">{fmtTRY(t.price)}</span>
                        {t.campaign && t.amount ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <span className="fa-strike">{fmtTRY(t.amount)}</span>
                            <Badge tone="ok">Kampanya</Badge>
                          </span>
                        ) : t.price === null ? (
                          <span className="fa-cell-sub">Fiyat yok</span>
                        ) : null}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </section>

            <ModelDangerZone id={model.id} name={fullName} />
          </div>
        </div>
      </div>
    </>
  );
}

import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowUpRight, Bike, Tag } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import SmartBackButton from '@/components/SmartBackButton';
import { prisma } from '@/lib/prisma';
import { getMotorcycleBrandDetail } from '@/lib/motorcycles';
import { MOTO_LICENSE_META } from '@/lib/vehicle-specs';
import { isTransparentStudioImage, toCardThumbUrl } from '@/lib/media-thumb';
import { buildBreadcrumbJsonLd, buildItemListJsonLd, getSiteUrl, serializeJsonLd } from '@/lib/seo';

export const revalidate = 1800;

const FMT = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  maximumFractionDigits: 0,
});

export async function generateStaticParams() {
  try {
    const brands = await prisma.brand.findMany({
      where: {
        isActive: true,
        models: { some: { isActive: true, vehicleCategory: 'Motosiklet' } },
      },
      select: { slug: true },
    });
    return brands.map((b) => ({ brand: b.slug }));
  } catch {
    return [];
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ brand: string }>;
}): Promise<Metadata> {
  const { brand: brandSlug } = await params;
  const data = await getMotorcycleBrandDetail(brandSlug);
  if (!data) return { title: 'Marka Bulunamadı | FiyatVer' };

  const baseUrl = getSiteUrl();
  const url = `${baseUrl}/motosiklet/${data.slug}`;
  const minPrice = data.models[0]?.minPrice ?? 0;
  const title = `${data.name} 2026 Motosiklet Fiyat Listesi (${data.models.length} Model) | FiyatVer`;
  const description = `${data.name} Türkiye yetkili distribütörü 2026 güncel motosiklet fiyat listesi. ${data.models.length} aktif model${minPrice > 0 ? `, ${FMT.format(minPrice)}’den başlayan fiyatlarla` : ''}.`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  };
}

export default async function MotoBrandPage({
  params,
}: {
  params: Promise<{ brand: string }>;
}) {
  const { brand: brandSlug } = await params;
  const data = await getMotorcycleBrandDetail(brandSlug);
  if (!data || data.models.length === 0) notFound();

  const totalTrims = data.models.reduce((acc, m) => acc + m.trims.length, 0);
  const minPrice = Math.min(...data.models.map((m) => m.minPrice));
  const maxPrice = Math.max(...data.models.map((m) => m.maxPrice));
  const campCount = data.models.filter((m) => m.hasCampaign).length;

  const breadcrumbLd = buildBreadcrumbJsonLd([
    { name: 'Ana Sayfa', path: '/' },
    { name: 'Motosiklet', path: '/motosiklet' },
    { name: data.name, path: `/motosiklet/${data.slug}` },
  ]);

  const itemListLd = buildItemListJsonLd({
    name: `${data.name} 2026 Motosiklet Fiyat Listesi`,
    description: `${data.name} yetkili distribütörü ${data.models.length} aktif motosiklet modeli`,
    path: `/motosiklet/${data.slug}`,
    items: data.models.map((m) => ({
      name: `${data.name} ${m.name}`,
      path: `/motosiklet/${data.slug}/${m.slug}`,
      price: m.minPrice,
      imageUrl: m.imageUrl,
    })),
  });

  return (
    <main className="mb-page">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(itemListLd) }}
      />
      <div className="mb-wrap">
        <nav className="mb-crumb" aria-label="Sayfa yolu">
          <SmartBackButton
            fallbackHref="/motosiklet"
            fallbackLabel="Tüm Motosiklet Markaları"
            className="mb-back-link"
            iconSize={14}
          />
          <span>/</span>
          <strong>{data.name}</strong>
        </nav>

        <header className="mb-head">
          <div className="mb-head__row">
            <div className="mb-head__id">
              <div className="mb-head__logo">
                <BrandLogo name={data.name} slug={data.slug} />
              </div>
              <div>
                <h1 className="mb-title">{data.name} Motosiklet Fiyat Listesi</h1>
                <p className="mb-lead">
                  {data.name} Türkiye güncel sıfır motosiklet ve scooter modelleri, ehliyet sınıfı uyumluluğu ve 2026 ÖTV dilimleri.
                </p>
              </div>
            </div>
            <Link href={`/motosiklet?brand=${data.slug}`} className="mb-vitrin-btn">
              <span>Model Vitrini</span>
              <ArrowUpRight size={14} />
            </Link>
          </div>
        </header>

        <dl className="mb-ledger">
          <div className="mb-ledger__cell">
            <dt>Aktif Model</dt>
            <dd>{data.models.length}</dd>
            <span>{totalTrims} listelenen versiyon</span>
          </div>
          <div className="mb-ledger__cell">
            <dt>En Uygun Giriş</dt>
            <dd>{FMT.format(minPrice)}</dd>
            <span>{data.models[0].name}</span>
          </div>
          <div className="mb-ledger__cell">
            <dt>Tepe Fiyat</dt>
            <dd>{FMT.format(maxPrice)}</dd>
            <span>Resmi anahtar teslim</span>
          </div>
          <div className="mb-ledger__cell">
            <dt>Kampanyalı Model</dt>
            <dd className="mb-green">{campCount}</dd>
            <span>Nakit indirim aktif</span>
          </div>
        </dl>

        {/* Visual Model Grid */}
        <section className="mb-section">
          <h2 className="mb-h2">{data.name} Modelleri ({data.models.length})</h2>
          <div className="mb-grid">
            {data.models.map((m, i) => (
              <Link
                key={m.id}
                href={`/motosiklet/${data.slug}/${m.slug}`}
                className="mb-card"
              >
                <div
                  className={`mb-card__stage${isTransparentStudioImage(m.imageUrl) ? ' mb-card__stage--hd6' : ''}`}
                  style={{ position: 'relative', overflow: 'hidden' }}
                >
                  {m.hasCampaign && (
                    <span className="mb-camp-pill">
                      <Tag size={11} /> Kampanya
                    </span>
                  )}
                  {m.imageUrl ? (
                    <Image
                      src={toCardThumbUrl(m.imageUrl) ?? m.imageUrl}
                      alt={`${data.name} ${m.name}`}
                      fill
                      sizes="(max-width: 720px) 100vw, 380px"
                      priority={i < 2}
                      style={{ objectFit: 'contain', padding: '12px' }}
                      unoptimized
                    />
                  ) : (
                    <Bike size={40} strokeWidth={1.2} opacity={0.4} />
                  )}
                </div>
                <div className="mb-card__body">
                  <div className="mb-card__tags">
                    <span className="mb-tag">{m.licenseClass}</span>
                    <span className="mb-tag">{m.bodyLabel}</span>
                    <span className="mb-tag">%{m.otvPct} ÖTV</span>
                  </div>
                  <h3>{data.name} {m.name}</h3>
                  <p className="mb-card__meta">
                    {[
                      m.engineCc ? `${m.engineCc} cc` : null,
                      m.powerHp ? `${m.powerHp} BG` : null,
                      `${m.trims.length} versiyon`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  <div className="mb-card__foot">
                    <strong>{FMT.format(m.minPrice)}</strong>
                    <span className="mb-card__go">
                      Detay <ArrowUpRight size={13} />
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Complete Official Price Table */}
        <section className="mb-section">
          <h2 className="mb-h2">{data.name} Tam Fiyat Tablosu (2026)</h2>
          <div className="mb-table-wrap">
            <table className="mb-table">
              <thead>
                <tr>
                  <th>Model</th>
                  <th>Versiyon</th>
                  <th>Hacim / Güç</th>
                  <th>Ehliyet</th>
                  <th>ÖTV</th>
                  <th className="num">Liste Fiyatı</th>
                  <th className="num">Güncel Fiyat</th>
                </tr>
              </thead>
              <tbody>
                {data.models.flatMap((m) =>
                  m.trims.map((t) => (
                    <tr key={t.id}>
                      <td>
                        <Link href={`/motosiklet/${data.slug}/${m.slug}`} className="mb-row-link">
                          {data.name} {m.name}
                        </Link>
                      </td>
                      <td className="muted">{t.name}</td>
                      <td className="muted">
                        {[t.engineCc ? `${t.engineCc} cc` : t.fuel, t.powerHp ? `${t.powerHp} BG` : null]
                          .filter(Boolean)
                          .join(' · ')}
                      </td>
                      <td>
                        <span className="mb-tag" title={MOTO_LICENSE_META[t.licenseClass].desc}>
                          {t.licenseClass}
                        </span>
                      </td>
                      <td className="muted">%{t.otvPct}</td>
                      <td className={`num${t.campaignPrice ? ' strike' : ''}`}>
                        {FMT.format(t.listPrice)}
                      </td>
                      <td className="num strong">
                        {FMT.format(t.effectivePrice)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <style>{`
        .mb-page { min-height: 100vh; padding: 6.75rem 1.25rem 5rem; font-variant-numeric: tabular-nums; }
        .mb-wrap { max-width: 1240px; margin: 0 auto; }
        .mb-crumb { display: flex; align-items: center; gap: 0.5rem; font-size: 0.8rem; color: var(--fg-muted); margin-bottom: 1.25rem; }
        .mb-crumb a { display: inline-flex; align-items: center; gap: 0.35rem; color: var(--fg-secondary); text-decoration: none; font-weight: 600; }
        .mb-crumb a:hover { color: var(--fg-primary); }
        .mb-crumb strong { color: var(--fg-primary); }
        .mb-head { padding-bottom: 1.35rem; border-bottom: 1px solid var(--border-subtle); }
        .mb-head__row { display: flex; align-items: center; justify-content: space-between; gap: 1.25rem; flex-wrap: wrap; }
        .mb-head__id { display: flex; align-items: center; gap: 1rem; }
        .mb-head__logo { padding: 0.55rem 0.85rem; border-radius: 14px; border: 1px solid var(--border-subtle); background: var(--bg-glass); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
        .mb-vitrin-btn { display: inline-flex; align-items: center; gap: 0.35rem; padding: 0.55rem 0.95rem; border-radius: 10px; border: 1px solid var(--border-subtle); background: var(--bg-glass); color: var(--fg-primary); font-size: 0.82rem; font-weight: 700; text-decoration: none; transition: border-color 0.15s; }
        .mb-vitrin-btn:hover { border-color: var(--border-highlight); }
        .mb-title { margin: 0; font-size: clamp(1.85rem, 3.2vw, 2.5rem); font-weight: 800; letter-spacing: -0.03em; color: var(--fg-primary); }
        .mb-lead { margin: 0.5rem 0 0; font-size: 0.93rem; color: var(--fg-secondary); max-width: 64ch; }
        .mb-ledger { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); margin: 0 0 2rem; border-bottom: 1px solid var(--border-subtle); }
        .mb-ledger__cell { padding: 1.1rem 1.25rem 1.1rem 0; margin-right: 1.25rem; border-right: 1px solid var(--border-subtle); }
        .mb-ledger__cell:last-child { border-right: none; margin-right: 0; padding-right: 0; }
        .mb-ledger__cell dt { font-size: 0.73rem; font-weight: 600; color: var(--fg-muted); margin-bottom: 0.25rem; }
        .mb-ledger__cell dd { margin: 0; font-size: 1.35rem; font-weight: 800; color: var(--fg-primary); }
        .mb-ledger__cell span { display: block; margin-top: 0.2rem; font-size: 0.74rem; color: var(--fg-muted); }
        .mb-green { color: var(--accent-success) !important; }
        .mb-section { margin-bottom: 2.75rem; }
        .mb-h2 { font-size: 1.12rem; font-weight: 800; letter-spacing: -0.02em; color: var(--fg-primary); margin: 0 0 1rem; }
        .mb-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1rem; }
        .mb-card { display: flex; flex-direction: column; border-radius: 14px; border: 1px solid var(--border-subtle); background: var(--bg-glass); text-decoration: none; overflow: hidden; transition: border-color 0.15s, transform 0.15s; }
        .mb-card:hover { border-color: var(--border-highlight); transform: translateY(-2px); }
        .mb-card__stage { position: relative; height: 176px; margin: 0.75rem 0.75rem 0; border-radius: 10px; background: #f5f6f8; display: flex; align-items: center; justify-content: center; overflow: hidden; color: #64748b; }
        .mb-card__stage--hd6 { background: radial-gradient(ellipse at 50% 65%, rgba(255, 255, 255, 0.04), transparent 74%), var(--bg-surface); border: 1px solid var(--border-subtle); color: var(--fg-muted); }
        [data-theme='light'] .mb-card__stage--hd6 { background: var(--bg-surface); }
        .mb-camp-pill { position: absolute; top: 8px; left: 8px; z-index: 2; display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 6px; background: #059669; color: #fff; font-size: 0.69rem; font-weight: 700; }
        .mb-card__body { padding: 0.85rem 0.9rem 0.95rem; display: flex; flex-direction: column; gap: 0.35rem; flex: 1; }
        .mb-card__tags { display: flex; align-items: center; gap: 0.35rem; flex-wrap: wrap; }
        .mb-tag { display: inline-flex; align-items: center; padding: 2px 7px; border-radius: 6px; font-size: 0.69rem; font-weight: 700; border: 1px solid var(--border-subtle); background: var(--bg-surface); color: var(--fg-secondary); }
        .mb-card__body h3 { margin: 0.15rem 0 0; font-size: 1rem; font-weight: 800; color: var(--fg-primary); }
        .mb-card__meta { margin: 0; font-size: 0.76rem; color: var(--fg-muted); }
        .mb-card__foot { margin-top: auto; padding-top: 0.65rem; border-top: 1px solid var(--border-subtle); display: flex; align-items: center; justify-content: space-between; }
        .mb-card__foot strong { font-size: 1.1rem; font-weight: 800; color: var(--fg-primary); }
        .mb-card__go { display: inline-flex; align-items: center; gap: 0.25rem; font-size: 0.76rem; font-weight: 700; color: var(--fg-secondary); }
        .mb-table-wrap { overflow-x: auto; border-radius: 12px; border: 1px solid var(--border-subtle); background: var(--bg-glass); }
        .mb-table { width: 100%; border-collapse: collapse; font-size: 0.84rem; }
        .mb-table th { text-align: left; padding: 0.78rem 0.95rem; font-size: 0.72rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--fg-muted); border-bottom: 1px solid var(--border-subtle); white-space: nowrap; }
        .mb-table td { padding: 0.75rem 0.95rem; border-bottom: 1px solid var(--border-subtle); color: var(--fg-primary); white-space: nowrap; }
        .mb-table tbody tr:last-child td { border-bottom: none; }
        .mb-table .num { text-align: right; }
        .mb-table .muted { color: var(--fg-secondary); }
        .mb-table .strike { color: var(--fg-muted); text-decoration: line-through; }
        .mb-table .strong { font-weight: 800; }
        .mb-row-link { font-weight: 700; color: var(--fg-primary); text-decoration: none; }
        .mb-row-link:hover { text-decoration: underline; }
        @media (max-width: 960px) {
          .mb-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .mb-ledger { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .mb-ledger__cell { border-right: none; margin-right: 0; border-bottom: 1px solid var(--border-subtle); }
        }
        @media (max-width: 640px) {
          .mb-grid { grid-template-columns: 1fr; }
        }
      `}</style>
    </main>
  );
}

import { cache } from 'react';
import type { Metadata } from 'next';
import { unstable_cache } from 'next/cache';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { Car } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { BrandLogo } from '@/components/BrandLogo';
import SmartBackButton from '@/components/SmartBackButton';
import { isOtvExemptEligible2026 } from '@/lib/turkey-tax';
import { toCardThumbUrl } from '@/lib/media-thumb';
import {
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildItemListJsonLd,
  serializeJsonLd,
} from '@/lib/seo';
import '@/app/seo-pages.css';

export const revalidate = 1800;

interface PageProps {
  params: Promise<{ brand: string }>;
}

const TL_FMT = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  maximumFractionDigits: 0,
});

export async function generateStaticParams() {
  try {
    const brands = await prisma.brand.findMany({
      where: {
        isActive: true,
        models: { some: { isActive: true, vehicleCategory: { not: 'Motosiklet' } } },
      },
      select: { slug: true },
    });
    return brands.map((b) => ({ brand: b.slug }));
  } catch {
    return [];
  }
}

const getBrandCatalog = cache(async (brandSlug: string) => {
  return unstable_cache(
    async () => {
      const brand = await prisma.brand.findFirst({
        where: { slug: brandSlug, isActive: true },
        select: {
          id: true,
          name: true,
          slug: true,
          models: {
            where: { isActive: true, vehicleCategory: { not: 'Motosiklet' } },
            orderBy: { name: 'asc' },
            select: {
              id: true,
              name: true,
              slug: true,
              imageUrl: true,
              trims: {
                where: { isActive: true },
                select: {
                  id: true,
                  name: true,
                  fuel: true,
                  gear: true,
                  prices: {
                    orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
                    take: 1,
                    select: { amount: true, campaignAmount: true, date: true },
                  },
                },
              },
            },
          },
        },
      });

      if (!brand) return null;

      let totalTrims = 0;
      let campaignModels = 0;
      let otvModels = 0;
      let latestDateMs = 0;

      const models = brand.models
        .map((m) => {
          const pricedTrims = m.trims
            .map((t) => {
              const p = t.prices[0];
              if (!p || !p.amount || p.amount <= 0) return null;
              const dateMs = p.date ? new Date(p.date).getTime() : 0;
              if (dateMs > latestDateMs) latestDateMs = dateMs;
              const listPrice = p.amount;
              const campaignPrice =
                p.campaignAmount && p.campaignAmount > 0 && p.campaignAmount < listPrice
                  ? p.campaignAmount
                  : null;
              const effectivePrice = campaignPrice ?? listPrice;
              return {
                id: t.id,
                name: t.name,
                fuel: t.fuel,
                gear: t.gear,
                listPrice,
                campaignPrice,
                effectivePrice,
              };
            })
            .filter((x): x is NonNullable<typeof x> => x !== null)
            .sort((a, b) => a.effectivePrice - b.effectivePrice);

          if (pricedTrims.length === 0) return null;
          totalTrims += pricedTrims.length;

          const entry = pricedTrims[0];
          const maxPrice = pricedTrims[pricedTrims.length - 1].effectivePrice;
          const hasCampaign = pricedTrims.some((t) => t.campaignPrice !== null);
          const otvEligible = isOtvExemptEligible2026(
            entry.effectivePrice,
            brand.slug,
            m.slug
          );

          if (hasCampaign) campaignModels++;
          if (otvEligible) otvModels++;

          const fuels = Array.from(
            new Set(
              pricedTrims
                .map((t) => (t.fuel === 'Hybrid' ? 'Hibrit' : t.fuel))
                .filter(Boolean)
            )
          );

          return {
            id: m.id,
            name: m.name,
            slug: m.slug,
            imageUrl: m.imageUrl,
            trimCount: pricedTrims.length,
            entryTrimName: entry.name,
            minPrice: entry.effectivePrice,
            entryListPrice: entry.listPrice,
            entryCampaignPrice: entry.campaignPrice,
            maxPrice,
            hasCampaign,
            otvEligible,
            fuelsLabel: fuels.join(' · '),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .sort((a, b) => a.minPrice - b.minPrice);

      const cheapest = models[0] ?? null;
      const mostExpensive =
        models.length > 0 ? [...models].sort((a, b) => b.maxPrice - a.maxPrice)[0] : null;

      return {
        id: brand.id,
        name: brand.name,
        slug: brand.slug,
        models,
        totalTrims,
        campaignModels,
        otvModels,
        cheapest,
        mostExpensive,
        lastUpdatedIso: latestDateMs > 0 ? new Date(latestDateMs).toISOString() : null,
      };
    },
    ['seo-brand-catalog-v1', brandSlug],
    {
      revalidate: 1800,
      tags: ['brands', 'models', `brand:${brandSlug}:models`],
    }
  )();
});

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { brand: brandSlug } = await params;
  const data = await getBrandCatalog(brandSlug);
  if (!data) {
    return { title: 'Marka Bulunamadı - FiyatVer' };
  }

  const year = new Date().getFullYear();
  const canonicalPath = `/fiyatlar/${data.slug}`;
  const title = `${year} ${data.name} Sıfır Araç Fiyat Listesi ve Kampanyaları - FiyatVer`;
  const description = data.cheapest
    ? `${year} ${data.name} sıfır km anahtar teslim fiyat listesi: ${data.models.length} model ve ${data.totalTrims} donanım paketi. En uygun ${data.name} ${data.cheapest.name} ${TL_FMT.format(data.cheapest.minPrice)} başlangıç fiyatıyla.`
    : `${year} ${data.name} güncel sıfır otomobil modelleri ve anahtar teslim fiyat listesi.`;

  return {
    title,
    description,
    alternates: { canonical: canonicalPath },
    openGraph: {
      type: 'website',
      locale: 'tr_TR',
      title,
      description,
      url: canonicalPath,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  };
}

export default async function BrandPriceListPage({ params }: PageProps) {
  const { brand: brandSlug } = await params;
  const data = await getBrandCatalog(brandSlug);

  if (!data || data.models.length === 0) {
    notFound();
  }

  const year = new Date().getFullYear();
  const updatedLabel = data.lastUpdatedIso
    ? new Date(data.lastUpdatedIso).toLocaleDateString('tr-TR', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : null;

  const faqs: Array<{ question: string; answer: string }> = [];
  if (data.cheapest) {
    faqs.push({
      question: `${year} en ucuz sıfır ${data.name} modeli hangisi ve ne kadar?`,
      answer: `${year} güncel resmi fiyat listesine göre en uygun sıfır ${data.name} modeli, ${TL_FMT.format(data.cheapest.minPrice)} başlangıç fiyatıyla ${data.name} ${data.cheapest.name} (${data.cheapest.entryTrimName}) seçeneğidir.`,
    });
  }
  faqs.push({
    question: `Türkiye'de kaç farklı ${data.name} modeli satışta?`,
    answer: `Güncel distribütör listesinde ${data.name} markasına ait ${data.models.length} aktif model ve toplam ${data.totalTrims} donanım paketi takip edilmektedir.${data.campaignModels > 0 ? ` Bu modellerin ${data.campaignModels} tanesinde aktif liste indirimi/kampanya bulunmaktadır.` : ''}`,
  });
  if (data.otvModels > 0) {
    faqs.push({
      question: `ÖTV muafiyetli ${data.name} modelleri var mı?`,
      answer: `Evet, ${data.name} ürün gamında Türkiye'de %40 ve üzeri yerli katkı oranıyla üretilen ve 2026 ÖTV muafiyeti üst limitinin altında kalan ${data.otvModels} model yer almaktadır.`,
    });
  }

  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Ana Sayfa', path: '/' },
    { name: 'Markalar', path: '/markalar' },
    { name: `${data.name} Fiyat Listesi`, path: `/fiyatlar/${data.slug}` },
  ]);

  const itemListJsonLd = buildItemListJsonLd({
    name: `${year} ${data.name} Sıfır Araç Fiyat Listesi`,
    description: `${data.name} markasının Türkiye güncel sıfır km model ve başlangıç fiyatları.`,
    path: `/fiyatlar/${data.slug}`,
    items: data.models.map((m) => ({
      name: `${data.name} ${m.name}`,
      path: `/fiyatlar/${data.slug}/${m.slug}`,
      price: m.minPrice,
      imageUrl: m.imageUrl,
    })),
  });

  return (
    <main className="seo-wrap">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(itemListJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(buildFaqJsonLd(faqs)) }}
      />

      <nav className="seo-crumbs" aria-label="Sayfa konumu">
        <Link href="/">Ana Sayfa</Link>
        <span>/</span>
        <Link href="/markalar">Markalar</Link>
        <span>/</span>
        <span>{data.name}</span>
      </nav>

      <header className="seo-head">
        <div>
          <div className="seo-brand-row">
            <BrandLogo name={data.name} slug={data.slug} />
            <h1 className="seo-title">
              {year} {data.name} Sıfır Araç Fiyat Listesi
            </h1>
          </div>
          <p className="seo-lead">
            {data.name} yetkili distribütörünün tavsiye ettiği anahtar teslim sıfır km
            otomobil fiyatları, kampanyalı paketler ve ÖTV/kredi hesaplama bağlantıları
            {updatedLabel ? ` (${updatedLabel} itibarıyla güncel)` : ''}.
          </p>
        </div>

        <dl className="seo-stats">
          <div className="seo-stat">
            <dt>Aktif model / paket</dt>
            <dd>
              {data.models.length} model · {data.totalTrims} paket
            </dd>
          </div>
          <div className="seo-stat">
            <dt>Başlangıç fiyatı</dt>
            <dd className="is-accent">
              {data.cheapest ? TL_FMT.format(data.cheapest.minPrice) : '—'}
            </dd>
          </div>
          <div className="seo-stat">
            <dt>Kampanyalı model</dt>
            <dd>{data.campaignModels > 0 ? `${data.campaignModels} model` : 'Liste fiyatı'}</dd>
          </div>
          <div className="seo-stat">
            <dt>2026 ÖTV muafiyeti</dt>
            <dd>{data.otvModels > 0 ? `${data.otvModels} uygun model` : 'Kapsam dışı'}</dd>
          </div>
        </dl>
      </header>

      <div className="seo-pills">
        <SmartBackButton
          fallbackHref="/markalar"
          fallbackLabel="Tüm Markalar"
          className="seo-pill"
          iconSize={14}
        />
        <Link href={`/markalar?brand=${data.slug}`} className="seo-pill">
          {data.name} Model Vitrini
        </Link>
        <Link href="/firsatlar" className="seo-pill">
          Aktif Kampanyalar
        </Link>
        <Link href="/kategori/otv-muafiyetli-araclar" className="seo-pill">
          2026 ÖTV Muafiyetli Araçlar
        </Link>
        <Link href="/kategori/elektrikli-arac-fiyatlari" className="seo-pill">
          Elektrikli Araç Fiyatları
        </Link>
        <Link href="/karsilastir" className="seo-pill">
          Modelleri Karşılaştır
        </Link>
      </div>

      <section className="seo-section" aria-label={`${data.name} modelleri`}>
        <h2 className="seo-section-title">
          Satıştaki {data.name} Modelleri ({data.models.length})
        </h2>

        <div className="seo-grid">
          {data.models.map((m, idx) => (
            <article key={m.id} className="seo-card">
              <Link
                href={`/fiyatlar/${data.slug}/${m.slug}`}
                prefetch={idx < 6}
                className="seo-card__stage"
              >
                <div className="seo-card__badges">
                  {m.hasCampaign ? <span className="seo-badge">Kampanyalı</span> : <span />}
                  {m.otvEligible && (
                    <span className="seo-badge seo-badge--otv">ÖTV Muaf</span>
                  )}
                </div>
                {m.imageUrl ? (
                  <Image
                    src={toCardThumbUrl(m.imageUrl) ?? m.imageUrl}
                    alt={`${data.name} ${m.name}`}
                    fill
                    sizes="(max-width: 620px) 100vw, (max-width: 960px) 50vw, 360px"
                    loading={idx < 3 ? 'eager' : 'lazy'}
                    style={{ objectFit: 'contain', padding: '14px' }}
                    unoptimized
                  />
                ) : (
                  <Car size={44} strokeWidth={1.1} opacity={0.28} />
                )}
              </Link>

              <div className="seo-card__body">
                <div className="seo-card__meta">
                  {[m.fuelsLabel, `${m.trimCount} paket`].filter(Boolean).join(' · ')}
                </div>
                <Link
                  href={`/fiyatlar/${data.slug}/${m.slug}`}
                  className="seo-card__title"
                >
                  {data.name} {m.name}
                </Link>
                <div className="seo-card__trim">Başlangıç: {m.entryTrimName}</div>

                <div className="seo-card__foot">
                  <div>
                    <span className="seo-card__price">{TL_FMT.format(m.minPrice)}</span>
                    {m.entryCampaignPrice && (
                      <span className="seo-card__old">
                        {TL_FMT.format(m.entryListPrice)}
                      </span>
                    )}
                  </div>
                  <Link
                    href={`/fiyatlar/${data.slug}/${m.slug}`}
                    className="seo-card__cta"
                  >
                    Paketleri Gör →
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {faqs.length > 0 && (
        <section className="seo-section" aria-label="Sıkça sorulan sorular">
          <h2 className="seo-section-title">
            {data.name} Fiyatları Hakkında Sıkça Sorulan Sorular
          </h2>
          <div className="seo-faq-list">
            {faqs.map((faq) => (
              <div key={faq.question} className="seo-faq">
                <h3>{faq.question}</h3>
                <p>{faq.answer}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}

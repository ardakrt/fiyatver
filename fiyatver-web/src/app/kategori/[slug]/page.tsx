import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { Car } from 'lucide-react';
import SmartBackButton from '@/components/SmartBackButton';
import { getSeoCategoryData, SEO_CATEGORIES } from '@/lib/seo-categories';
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
  params: Promise<{ slug: string }>;
}

const TL_FMT = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  maximumFractionDigits: 0,
});

export function generateStaticParams() {
  return SEO_CATEGORIES.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const data = await getSeoCategoryData(slug);
  if (!data) {
    return { title: 'Kategori Bulunamadı - FiyatVer' };
  }

  const { definition, items } = data;
  const cheapest = items.length > 0
    ? [...items].sort((a, b) => a.effectivePrice - b.effectivePrice)[0]
    : null;
  const canonicalPath = `/kategori/${definition.slug}`;
  const title = `${definition.titleTemplate} - FiyatVer`;
  const description = cheapest
    ? `${definition.lead} Toplam ${items.length} model listeleniyor; en uygun seçenek ${cheapest.brandName} ${cheapest.modelName} (${TL_FMT.format(cheapest.effectivePrice)}).`
    : definition.lead;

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

export default async function SeoCategoryPage({ params }: PageProps) {
  const { slug } = await params;
  const data = await getSeoCategoryData(slug);
  if (!data) {
    notFound();
  }

  const { definition, items, otvCeiling } = data;
  const byPriceAsc = [...items].sort((a, b) => a.effectivePrice - b.effectivePrice);
  const cheapest = byPriceAsc[0] ?? null;
  const brandSet = new Set(items.map((i) => i.brandSlug));
  const maxSavings = items.reduce((m, i) => (i.savingsAmount > m ? i.savingsAmount : m), 0);

  const faqs: Array<{ question: string; answer: string }> = [];
  if (cheapest) {
    faqs.push({
      question: `${definition.shortLabel} kategorisinde en uygun fiyatlı araç hangisi?`,
      answer: `Güncel distribütör verilerine göre bu kategorideki en uygun seçenek ${TL_FMT.format(cheapest.effectivePrice)} anahtar teslim fiyatıyla ${cheapest.brandName} ${cheapest.modelName} (${cheapest.trimName}) modelidir.`,
    });
  }
  if (slug === 'otv-muafiyetli-araclar') {
    faqs.push({
      question: '2026 Engelli ÖTV muafiyeti üst limiti ve yerlilik şartı nedir?',
      answer: `2026 yılında Engelli ÖTV muafiyeti için anahtar teslim satış fiyatı üst limiti ${TL_FMT.format(otvCeiling)} olarak uygulanmakta olup aracın Türkiye'de en az %40 yerli katkı oranıyla üretilmiş olması şartı aranmaktadır.`,
    });
  } else {
    faqs.push({
      question: `${definition.shortLabel} listesinde kaç farklı marka ve model var?`,
      answer: `FiyatVer veritabanında bu kriterleri sağlayan ${brandSet.size} farklı markaya ait toplam ${items.length} model güncel fiyatlarıyla listelenmektedir.`,
    });
  }

  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Ana Sayfa', path: '/' },
    { name: definition.shortLabel, path: `/kategori/${definition.slug}` },
  ]);

  const itemListJsonLd = buildItemListJsonLd({
    name: definition.titleTemplate,
    description: definition.lead,
    path: `/kategori/${definition.slug}`,
    items: items.map((it) => ({
      name: `${it.brandName} ${it.modelName} (${it.trimName})`,
      path: `/fiyatlar/${it.brandSlug}/${it.modelSlug}`,
      price: it.effectivePrice,
      imageUrl: it.imageUrl,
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
      {faqs.length > 0 && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(buildFaqJsonLd(faqs)) }}
        />
      )}

      <nav className="seo-crumbs" aria-label="Sayfa konumu">
        <SmartBackButton
          fallbackHref="/"
          fallbackLabel="Ana Sayfa"
          className="seo-pill"
          iconSize={13}
        />
        <span>/</span>
        <span>{definition.shortLabel}</span>
      </nav>

      <header className="seo-head">
        <div>
          <h1 className="seo-title">{definition.titleTemplate}</h1>
          <p className="seo-lead">{definition.lead}</p>
        </div>

        <dl className="seo-stats">
          <div className="seo-stat">
            <dt>Listelenen model</dt>
            <dd>
              {items.length} model · {brandSet.size} marka
            </dd>
          </div>
          <div className="seo-stat">
            <dt>En düşük fiyat</dt>
            <dd className="is-accent">
              {cheapest ? TL_FMT.format(cheapest.effectivePrice) : '—'}
            </dd>
          </div>
          <div className="seo-stat">
            <dt>
              {slug === 'otv-muafiyetli-araclar' ? '2026 ÖTV üst limiti' : 'En yüksek indirim'}
            </dt>
            <dd>
              {slug === 'otv-muafiyetli-araclar'
                ? TL_FMT.format(otvCeiling)
                : maxSavings > 0
                  ? TL_FMT.format(maxSavings)
                  : 'Liste fiyatı'}
            </dd>
          </div>
          <div className="seo-stat">
            <dt>En uygun model</dt>
            <dd>
              {cheapest ? `${cheapest.brandName} ${cheapest.modelName}` : '—'}
            </dd>
          </div>
        </dl>
      </header>

      <nav className="seo-pills" aria-label="Diğer fiyat kategorileri">
        {SEO_CATEGORIES.map((cat) => (
          <Link
            key={cat.slug}
            href={`/kategori/${cat.slug}`}
            className={`seo-pill${cat.slug === slug ? ' is-active' : ''}`}
          >
            {cat.shortLabel}
          </Link>
        ))}
      </nav>

      <section className="seo-section" aria-label={definition.shortLabel}>
        <h2 className="seo-section-title">
          Güncel Modeller ve Başlangıç Fiyatları ({items.length})
        </h2>

        <div className="seo-grid">
          {items.map((item, idx) => (
            <article key={`${item.modelId}-${item.trimName}`} className="seo-card">
              <Link
                href={`/fiyatlar/${item.brandSlug}/${item.modelSlug}`}
                prefetch={idx < 6}
                className="seo-card__stage"
              >
                <div className="seo-card__badges">
                  {item.savingsAmount > 0 ? (
                    <span className="seo-badge">
                      -{TL_FMT.format(item.savingsAmount)}
                    </span>
                  ) : (
                    <span />
                  )}
                  {item.otvEligible && (
                    <span className="seo-badge seo-badge--otv">ÖTV Muaf</span>
                  )}
                </div>

                {item.imageUrl ? (
                  <Image
                    src={toCardThumbUrl(item.imageUrl) ?? item.imageUrl}
                    alt={`${item.brandName} ${item.modelName}`}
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
                  {[
                    item.brandName,
                    item.fuel === 'Hybrid' ? 'Hibrit' : item.fuel,
                    item.gear,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>

                <Link
                  href={`/fiyatlar/${item.brandSlug}/${item.modelSlug}`}
                  className="seo-card__title"
                >
                  {item.brandName} {item.modelName}
                </Link>

                <div className="seo-card__trim">
                  {item.trimName}
                  {slug === 'otv-muafiyetli-araclar' && item.otvEstimatedPrice
                    ? ` · ÖTV'siz ~${TL_FMT.format(item.otvEstimatedPrice)}`
                    : ''}
                </div>

                <div className="seo-card__foot">
                  <div>
                    <span className="seo-card__price">
                      {TL_FMT.format(item.effectivePrice)}
                    </span>
                    {item.campaignPrice && (
                      <span className="seo-card__old">
                        {TL_FMT.format(item.listPrice)}
                      </span>
                    )}
                  </div>
                  <Link
                    href={`/fiyatlar/${item.brandSlug}/${item.modelSlug}`}
                    className="seo-card__cta"
                  >
                    İncele →
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {faqs.length > 0 && (
        <section className="seo-section" aria-label="Sıkça sorulan sorular">
          <h2 className="seo-section-title">Sıkça Sorulan Sorular</h2>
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

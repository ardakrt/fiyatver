export const SITE_NAME = 'FiyatVer';

export function getSiteUrl(): string {
  const raw = (process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL || '').trim();
  if (raw && /^https?:\/\//i.test(raw)) {
    const cleaned = raw.replace(/\/+$/, '');
    if (
      process.env.NODE_ENV === 'production' &&
      /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(cleaned)
    ) {
      return 'https://fiyatver.com';
    }
    return cleaned;
  }
  return 'https://fiyatver.com';
}

export function resolveAbsoluteImageUrl(imageUrl?: string | null): string | undefined {
  if (!imageUrl) return undefined;
  if (/^https?:\/\//i.test(imageUrl)) return imageUrl;
  const base = getSiteUrl();
  return `${base}${imageUrl.startsWith('/') ? '' : '/'}${imageUrl}`;
}

export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export function buildWebSiteJsonLd() {
  const siteUrl = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${siteUrl}/#organization`,
        name: SITE_NAME,
        url: siteUrl,
        logo: {
          '@type': 'ImageObject',
          url: `${siteUrl}/opengraph-image`,
          width: 1200,
          height: 630,
        },
      },
      {
        '@type': 'WebSite',
        '@id': `${siteUrl}/#website`,
        url: siteUrl,
        name: `${SITE_NAME} — Sıfır Araç Fiyat Listesi`,
        inLanguage: 'tr-TR',
        publisher: { '@id': `${siteUrl}/#organization` },
        potentialAction: {
          '@type': 'SearchAction',
          target: {
            '@type': 'EntryPoint',
            urlTemplate: `${siteUrl}/markalar?q={search_term_string}`,
          },
          'query-input': 'required name=search_term_string',
        },
      },
    ],
  };
}

export function buildBreadcrumbJsonLd(items: Array<{ name: string; path: string }>) {
  const siteUrl = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: `${siteUrl}${item.path.startsWith('/') ? item.path : `/${item.path}`}`,
    })),
  };
}

export function buildFaqJsonLd(faqs: Array<{ question: string; answer: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: f.answer,
      },
    })),
  };
}

export interface ModelTrimOfferInput {
  id: string;
  name: string;
  fuel?: string | null;
  gear?: string | null;
  effectivePrice: number;
}

export function buildModelProductJsonLd(params: {
  brandName: string;
  brandSlug: string;
  modelName: string;
  modelSlug: string;
  imageUrl?: string | null;
  description: string;
  trims: ModelTrimOfferInput[];
}) {
  const siteUrl = getSiteUrl();
  const pageUrl = `${siteUrl}/fiyatlar/${params.brandSlug}/${params.modelSlug}`;
  const validTrims = params.trims.filter((t) => t.effectivePrice > 0);
  const prices = validTrims.map((t) => t.effectivePrice);
  const lowPrice = prices.length > 0 ? Math.min(...prices) : undefined;
  const highPrice = prices.length > 0 ? Math.max(...prices) : undefined;
  const absImg = resolveAbsoluteImageUrl(params.imageUrl);

  return {
    '@context': 'https://schema.org',
    '@type': ['Product', 'Car'],
    name: `${params.brandName} ${params.modelName}`,
    description: params.description,
    url: pageUrl,
    ...(absImg ? { image: [absImg] } : {}),
    brand: {
      '@type': 'Brand',
      name: params.brandName,
      url: `${siteUrl}/fiyatlar/${params.brandSlug}`,
    },
    itemCondition: 'https://schema.org/NewCondition',
    ...(lowPrice && highPrice
      ? {
          offers: {
            '@type': 'AggregateOffer',
            url: pageUrl,
            priceCurrency: 'TRY',
            lowPrice,
            highPrice,
            offerCount: validTrims.length,
            availability: 'https://schema.org/InStock',
            offers: validTrims.slice(0, 15).map((t) => ({
              '@type': 'Offer',
              name: `${params.brandName} ${params.modelName} ${t.name}`,
              price: t.effectivePrice,
              priceCurrency: 'TRY',
              itemCondition: 'https://schema.org/NewCondition',
              availability: 'https://schema.org/InStock',
              url: pageUrl,
            })),
          },
        }
      : {}),
  };
}

export function buildItemListJsonLd(params: {
  name: string;
  description: string;
  path: string;
  items: Array<{
    name: string;
    path: string;
    price?: number | null;
    imageUrl?: string | null;
  }>;
}) {
  const siteUrl = getSiteUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: params.name,
    description: params.description,
    url: `${siteUrl}${params.path}`,
    numberOfItems: params.items.length,
    itemListElement: params.items.slice(0, 40).map((it, idx) => {
      const absImg = resolveAbsoluteImageUrl(it.imageUrl);
      return {
        '@type': 'ListItem',
        position: idx + 1,
        url: `${siteUrl}${it.path}`,
        name: it.name,
        ...(it.price && it.price > 0
          ? {
              item: {
                '@type': 'Product',
                name: it.name,
                url: `${siteUrl}${it.path}`,
                ...(absImg ? { image: absImg } : {}),
                offers: {
                  '@type': 'Offer',
                  price: it.price,
                  priceCurrency: 'TRY',
                  availability: 'https://schema.org/InStock',
                },
              },
            }
          : {}),
      };
    }),
  };
}

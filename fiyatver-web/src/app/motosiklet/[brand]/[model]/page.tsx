import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getMotorcycleModelDetail } from '@/lib/motorcycles';
import MotoDetailClient from './_components/MotoDetailClient';
import {
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  getSiteUrl,
  resolveAbsoluteImageUrl,
  serializeJsonLd,
} from '@/lib/seo';

export const revalidate = 1800;

export async function generateStaticParams() {
  return [];
}

const FMT = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  maximumFractionDigits: 0,
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ brand: string; model: string }>;
}): Promise<Metadata> {
  const { brand, model } = await params;
  const data = await getMotorcycleModelDetail(brand, model);
  if (!data) return { title: 'Motosiklet Bulunamadı | FiyatVer' };

  const baseUrl = getSiteUrl();
  const url = `${baseUrl}/motosiklet/${data.brand.slug}/${data.slug}`;
  return {
    title: `${data.brand.name} ${data.name} 2026 Fiyatı (${FMT.format(data.minPrice)}) | FiyatVer`,
    description: `${data.brand.name} ${data.name} 2026 resmi anahtar teslim fiyatı ${FMT.format(data.minPrice)}. ${data.licenseClass} ehliyet uyumluluğu, 2026 ÖTV/KDV vergi kırılımı ve benzer motosiklet alternatifleri.`,
    alternates: { canonical: url },
    openGraph: {
      title: `${data.brand.name} ${data.name} 2026 Fiyat Listesi | FiyatVer`,
      description: `${FMT.format(data.minPrice)}’den başlayan resmi liste fiyatları ve 2026 ÖTV analizi.`,
      url,
    },
  };
}

export default async function MotoModelDetailPage({
  params,
}: {
  params: Promise<{ brand: string; model: string }>;
}) {
  const { brand, model } = await params;
  const data = await getMotorcycleModelDetail(brand, model);
  if (!data) notFound();

  const baseUrl = getSiteUrl();
  const url = `${baseUrl}/motosiklet/${data.brand.slug}/${data.slug}`;

  const breadcrumbLd = buildBreadcrumbJsonLd([
    { name: 'Ana Sayfa', path: '/' },
    { name: 'Motosiklet', path: '/motosiklet' },
    { name: data.brand.name, path: `/motosiklet/${data.brand.slug}` },
    { name: data.name, path: `/motosiklet/${data.brand.slug}/${data.slug}` },
  ]);

  const absImg = resolveAbsoluteImageUrl(data.imageUrl);
  const description = `${data.brand.name} ${data.name} 2026 resmi anahtar teslim fiyatı ${FMT.format(data.minPrice)}. ${data.licenseClass} ehliyet uyumluluğu ve güncel ÖTV/KDV vergi kırılımı.`;

  const productLd = {
    '@context': 'https://schema.org',
    '@type': ['Product', 'Motorcycle'],
    name: `${data.brand.name} ${data.name}`,
    description,
    url,
    brand: {
      '@type': 'Brand',
      name: data.brand.name,
      url: `${baseUrl}/motosiklet/${data.brand.slug}`,
    },
    category: `Motosiklet / ${data.bodyLabel}`,
    itemCondition: 'https://schema.org/NewCondition',
    ...(absImg ? { image: [absImg] } : {}),
    ...(data.trims.length > 0 && data.minPrice > 0
      ? {
          offers: {
            '@type': 'AggregateOffer',
            priceCurrency: 'TRY',
            lowPrice: data.minPrice,
            highPrice: data.maxPrice,
            offerCount: data.trims.length,
            availability: 'https://schema.org/InStock',
            url,
            offers: data.trims.slice(0, 12).map((t) => ({
              '@type': 'Offer',
              name: `${data.brand.name} ${data.name} ${t.name}`,
              price: t.effectivePrice,
              priceCurrency: 'TRY',
              itemCondition: 'https://schema.org/NewCondition',
              availability: 'https://schema.org/InStock',
              url,
            })),
          },
        }
      : {}),
  };

  const faqLd = buildFaqJsonLd([
    {
      question: `${data.brand.name} ${data.name} 2026 sıfır fiyatı ne kadar?`,
      answer: `${data.brand.name} ${data.name} modelinin Türkiye yetkili distribütörü 2026 anahtar teslim fiyatı ${FMT.format(data.minPrice)} başlangıç fiyatıyla sunulmaktadır.`,
    },
    {
      question: `${data.brand.name} ${data.name} hangi ehliyet sınıfı ile kullanılır?`,
      answer: `${data.brand.name} ${data.name} modeli ${data.licenseClass} ehliyet sınıfı ile kullanıma uygundur.`,
    },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(productLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqLd) }}
      />
      <MotoDetailClient data={data} />
    </>
  );
}

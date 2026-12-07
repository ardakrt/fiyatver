import type { Metadata } from 'next';
import { getMotorcycleCatalog } from '@/lib/motorcycles';
import MotoHubClient from './_components/MotoHubClient';
import { getSiteUrl, serializeJsonLd } from '@/lib/seo';

export const revalidate = 1800;

export async function generateMetadata(): Promise<Metadata> {
  const catalog = await getMotorcycleCatalog();
  const baseUrl = getSiteUrl();
  return {
    title: `2026 Sıfır Motosiklet Fiyatları (${catalog.brandCount} Marka · ${catalog.modelCount} Model) | FiyatVer`,
    description: `Türkiye’deki ${catalog.brandCount} resmi distribütörün 2026 sıfır motosiklet ve scooter fiyat listeleri. Ehliyet sınıfına (B, A1, A2, A), motor hacmine ve %8 / %37 ÖTV dilimine göre karşılaştırın.`,
    alternates: { canonical: `${baseUrl}/motosiklet` },
    openGraph: {
      title: `2026 Sıfır Motosiklet Fiyatları — ${catalog.brandCount} Resmi Marka | FiyatVer`,
      description: `${catalog.modelCount} aktif motosiklet ve scooter modeli, günlük resmi liste fiyatları ve 2026 ÖTV analizi.`,
      url: `${baseUrl}/motosiklet`,
    },
  };
}

export default async function MotosikletPage() {
  const catalog = await getMotorcycleCatalog();
  const baseUrl = getSiteUrl();

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: '2026 Sıfır Motosiklet Fiyatları',
    url: `${baseUrl}/motosiklet`,
    description: `Türkiye’de satılan ${catalog.brandCount} resmi markanın ${catalog.modelCount} sıfır motosiklet ve scooter fiyat listesi.`,
    numberOfItems: catalog.modelCount,
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <MotoHubClient catalog={catalog} />
    </>
  );
}

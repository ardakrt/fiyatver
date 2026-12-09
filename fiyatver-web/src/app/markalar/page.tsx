import { BrandsClient } from './_components/BrandsClient';
import { getBrands } from '@/lib/brands';
import { Metadata } from 'next';

export const revalidate = 1800;

export const metadata: Metadata = {
  title: 'Tüm Markalar - FiyatVer',
  description: "Türkiye'deki 42 otomobil markasının güncel sıfır araç fiyat listeleri ve kampanyaları.",
  alternates: { canonical: '/markalar' },
  openGraph: {
    url: '/markalar',
    title: 'Tüm Otomobil Markaları — 2026 Fiyat Listeleri | FiyatVer',
    description: "Türkiye'deki 42 otomobil markasının güncel sıfır araç fiyat listeleri ve kampanyaları.",
  },
};

export default async function BrandsPage() {
  const brands = await getBrands();

  return <BrandsClient initialBrands={brands} />;
}

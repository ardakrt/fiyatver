import type { Metadata } from 'next';
import { getMarketIndex } from '@/lib/market-index';
import MarketIndexClient from './_components/MarketIndexClient';

export const revalidate = 1800;

export const metadata: Metadata = {
  title: 'Türkiye Sıfır Otomobil Piyasa Endeksi & 2026 Top 10 Listeleri - FiyatVer',
  description:
    'Türkiye sıfır otomobil piyasası canlı endeksi: 42 markanın ortalama fiyat konumlandırması, yakıt tipi dağılımı, en ucuz 10 otomatik/elektrikli/hibrit araç ve son fiyat değişimleri.',
  alternates: { canonical: '/piyasa' },
  openGraph: {
    url: '/piyasa',
    title: 'Türkiye Sıfır Otomobil Piyasa Endeksi & 2026 Top 10 | FiyatVer',
    description:
      '42 markanın ortalama fiyat konumlandırması, yakıt tipi dağılımı ve en ucuz 10 otomatik/elektrikli/hibrit sıfır araç listeleri.',
  },
};

export default async function PiyasaPage() {
  const data = await getMarketIndex();
  return <MarketIndexClient data={data} />;
}

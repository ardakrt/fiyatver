import type { Metadata } from 'next';
import { getMarketIndex } from '@/lib/market-index';
import MarketIndexClient from './_components/MarketIndexClient';

export const revalidate = 1800;

export const metadata: Metadata = {
  title: 'Türkiye Sıfır Otomobil Piyasa Endeksi & 2026 Top 10 Listeleri - FiyatVer',
  description:
    'Türkiye sıfır otomobil piyasası canlı endeksi: 42 markanın ortalama fiyat konumlandırması, yakıt tipi dağılımı, en ucuz 10 otomatik/elektrikli/hibrit araç ve son fiyat değişimleri.',
};

export default async function PiyasaPage() {
  const data = await getMarketIndex();
  return <MarketIndexClient data={data} />;
}

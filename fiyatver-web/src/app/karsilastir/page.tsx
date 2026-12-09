import type { Metadata } from 'next';
import CompareClient from './_components/CompareClient';

export const revalidate = 1800;

export const metadata: Metadata = {
  title: 'Sıfır Araç Karşılaştırma — Fiyat, Donanım, ÖTV & TCO | FiyatVer',
  description:
    'Türkiye sıfır otomobil piyasasındaki araçları yan yana karşılaştırın: anahtar teslim liste ve kampanya fiyatları, teknik özellikler, ÖTV dilimi ve 5 yıllık sahip olma maliyeti.',
  alternates: { canonical: '/karsilastir' },
  openGraph: {
    url: '/karsilastir',
    title: 'Sıfır Araç Karşılaştırma — Fiyat, Donanım & ÖTV | FiyatVer',
    description:
      'İki veya üç sıfır kilometre otomobili fiyat, yakıt, şanzıman, ÖTV dilimi ve TCO verileriyle yan yana kıyaslayın.',
  },
};

export default function ComparePage() {
  return <CompareClient />;
}

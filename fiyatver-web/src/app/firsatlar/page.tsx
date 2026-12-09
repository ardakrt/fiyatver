import type { Metadata } from 'next';
import { getDealsOverview } from '@/lib/deals';
import DealsClient from './_components/DealsClient';

export const revalidate = 1800;

export const metadata: Metadata = {
  title: 'Fırsat & Kampanya Radarı - FiyatVer',
  description:
    'Türkiye sıfır otomobil piyasasındaki güncel resmi kampanyalar, en yüksek indirimler, fiyatı düşen araçlar ve 2026 ÖTV muafiyetine uygun modeller.',
  alternates: { canonical: '/firsatlar' },
  openGraph: {
    url: '/firsatlar',
    title: 'Fırsat & Kampanya Radarı — Resmi Sıfır Araç İndirimleri | FiyatVer',
    description:
      'Türkiye sıfır otomobil piyasasındaki güncel resmi kampanyalar, en yüksek indirimler ve 2026 ÖTV muafiyetine uygun modeller.',
  },
};

export default async function DealsPage() {
  const overview = await getDealsOverview();
  return <DealsClient overview={overview} />;
}

import { BrandsClient } from './_components/BrandsClient';
import { getBrands } from '@/lib/brands';
import { Metadata } from 'next';

export const revalidate = 1800;

export const metadata: Metadata = {
  title: 'Tüm Markalar - FiyatVer',
  description: "Türkiye'deki tüm araç markalarının güncel fiyat listeleri.",
};

export default async function BrandsPage() {
  const brands = await getBrands();

  return <BrandsClient initialBrands={brands} />;
}

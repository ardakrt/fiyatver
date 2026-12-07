import { HomeClient } from './_components/HomeClient';
import { getBrands, getHomeStats } from '@/lib/brands';
import { getDealsOverview } from '@/lib/deals';
import { buildWebSiteJsonLd, serializeJsonLd } from '@/lib/seo';

export const revalidate = 1800;

export default async function Home() {
  const [brands, stats, deals] = await Promise.all([
    getBrands(),
    getHomeStats(),
    getDealsOverview(),
  ]);

  const jsonLd = buildWebSiteJsonLd();

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <HomeClient
        initialBrands={brands}
        totalTrims={stats.trimCount}
        deals={deals}
      />
    </>
  );
}

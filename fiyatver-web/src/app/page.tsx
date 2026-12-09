import type { Metadata } from 'next';
import { HomeClient, type HomeShowcaseData, type ShowcaseVehicle, type ShowcaseMove } from './_components/HomeClient';
import { getBrands, getHomeStats } from '@/lib/brands';
import { getDealsOverview, type DealItem } from '@/lib/deals';
import { getMotorcycleCatalog } from '@/lib/motorcycles';
import { getMarketIndex } from '@/lib/market-index';
import { buildWebSiteJsonLd, serializeJsonLd } from '@/lib/seo';
import {
  calculateMotorcycleTaxBreakdown,
  calculateTurkeyTaxBreakdown,
  getBddkLoanRule,
} from '@/lib/turkey-tax';

export const revalidate = 1800;

export const metadata: Metadata = {
  alternates: {
    canonical: '/',
  },
  openGraph: {
    url: '/',
  },
};

function scoreCarDeal(item: DealItem): number {
  return (
    (item.imageUrl ? 100 : 0) +
    (item.vehicleCategory === 'Binek' ? 25 : 0) +
    item.discountPct * 2.2 +
    Math.min(item.savingsAmount / 40_000, 10)
  );
}

function pickDiverseWithImages<
  T extends { modelId?: string; id?: string; brandSlug: string; imageUrl: string | null }
>(items: T[], limit: number): T[] {
  const seenModels = new Set<string>();
  const deduped: T[] = [];

  for (const item of items) {
    const key = item.modelId ?? item.id ?? '';
    if (!key || seenModels.has(key)) continue;
    seenModels.add(key);
    deduped.push(item);
  }

  const withImg = deduped.filter((i) => Boolean(i.imageUrl));
  const withoutImg = deduped.filter((i) => !i.imageUrl);
  const ordered = [...withImg, ...withoutImg];

  const picked: T[] = [];
  const pickedKeys = new Set<string>();
  const seenBrands = new Set<string>();

  // Pass 1: maximize brand variety
  for (const item of ordered) {
    if (picked.length >= limit) break;
    if (seenBrands.has(item.brandSlug)) continue;
    const key = item.modelId ?? item.id ?? '';
    seenBrands.add(item.brandSlug);
    pickedKeys.add(key);
    picked.push(item);
  }

  // Pass 2: fill remaining slots if fewer than `limit` distinct brands exist
  for (const item of ordered) {
    if (picked.length >= limit) break;
    const key = item.modelId ?? item.id ?? '';
    if (pickedKeys.has(key)) continue;
    pickedKeys.add(key);
    picked.push(item);
  }

  return picked;
}

function rotateByOffset<T>(items: T[], offset: number): T[] {
  if (items.length <= 1) return items;
  const shift = ((offset % items.length) + items.length) % items.length;
  if (shift === 0) return items;
  return [...items.slice(shift), ...items.slice(0, shift)];
}

export default async function Home() {
  const [brands, stats, deals, motoCatalog, marketIndex] = await Promise.all([
    getBrands(),
    getHomeStats(),
    getDealsOverview(),
    getMotorcycleCatalog(),
    getMarketIndex(),
  ]);

  const normalizedDrops: DealItem[] = deals.priceDrops
    .filter((d) => !d.campaignPrice && d.priceDropAmount >= 25_000 && d.prevPrice && d.prevPrice > d.effectivePrice)
    .map((d) => ({
      ...d,
      listPrice: d.prevPrice ?? d.listPrice,
      campaignPrice: d.effectivePrice,
      savingsAmount: d.priceDropAmount,
      discountPct: d.priceDropPct,
    }));

  const bestDealByModel = new Map<string, DealItem>();
  for (const candidate of [...deals.campaigns, ...normalizedDrops]) {
    const prev = bestDealByModel.get(candidate.modelId);
    if (!prev || scoreCarDeal(candidate) > scoreCarDeal(prev)) {
      bestDealByModel.set(candidate.modelId, candidate);
    }
  }
  const rankedDeals = Array.from(bestDealByModel.values()).sort(
    (a, b) => scoreCarDeal(b) - scoreCarDeal(a)
  );

  const rawCarPool = [...rankedDeals, ...deals.otvExemptPicks, ...deals.budgetPicks];

  const rotationSeed = Math.floor(Date.now() / 1000);

  const curatedCars: ShowcaseVehicle[] = pickDiverseWithImages(rawCarPool, 6).map((item) => {
    const tax = calculateTurkeyTaxBreakdown({
      grossPrice: item.effectivePrice,
      fuel: item.fuel,
      engine: item.engine,
      trimName: item.trimName,
      brandSlug: item.brandSlug,
      modelSlug: item.modelSlug,
    });
    return {
      id: item.modelId,
      kind: 'car',
      brandName: item.brandName,
      brandSlug: item.brandSlug,
      modelName: item.modelName,
      modelSlug: item.modelSlug,
      trimName: item.trimName,
      imageUrl: item.imageUrl,
      href: `/fiyatlar/${item.brandSlug}/${item.modelSlug}`,
      listPrice: item.listPrice,
      campaignPrice: item.campaignPrice,
      effectivePrice: item.effectivePrice,
      savingsAmount: item.savingsAmount,
      discountPct: item.discountPct,
      fuel: item.fuel === 'Hybrid' ? 'Hibrit' : item.fuel,
      gear: item.gear,
      engine: item.engine,
      tax: {
        basePrice: tax.basePrice,
        otvAmount: tax.otvAmount,
        kdvAmount: tax.kdvAmount,
        otvRatePct: Math.round(tax.otvRate * 100),
        taxSharePct: Math.round(tax.taxSharePct),
        bracketLabel: tax.bracketLabel,
        otvExemptEstimatedPrice: tax.otvExemptEstimatedPrice,
      },
    };
  });
  const featuredCars = rotateByOffset(curatedCars, rotationSeed);

  // Prioritize recognizable motorcycle models with real images and active campaigns
  const sortedMotoPool = [...motoCatalog.models].sort((a, b) => {
    const aImg = a.imageUrl ? 1 : 0;
    const bImg = b.imageUrl ? 1 : 0;
    if (bImg !== aImg) return bImg - aImg;
    const aCamp = a.hasCampaign ? 1 : 0;
    const bCamp = b.hasCampaign ? 1 : 0;
    if (bCamp !== aCamp) return bCamp - aCamp;
    const aScore = a.discountPct * 2 + a.discountAmount / 20_000;
    const bScore = b.discountPct * 2 + b.discountAmount / 20_000;
    return bScore - aScore;
  });

  const curatedMotos: ShowcaseVehicle[] = pickDiverseWithImages(sortedMotoPool, 5).map((m) => {
    const effective = m.campaignPrice ?? m.minPrice;
    const tax = calculateMotorcycleTaxBreakdown({
      grossPrice: effective,
      engineCc: m.engineCc,
      fuel: m.fuel,
      powerHp: m.powerHp,
    });
    return {
      id: m.id,
      kind: 'moto',
      brandName: m.brandName,
      brandSlug: m.brandSlug,
      modelName: m.name,
      modelSlug: m.slug,
      trimName: [
        m.bodyLabel,
        m.engineCc ? `${m.engineCc} cc` : null,
        m.powerHp ? `${m.powerHp} BG` : null,
      ]
        .filter(Boolean)
        .join(' · ') || `${m.licenseClass} Sınıfı`,
      imageUrl: m.imageUrl,
      href: `/motosiklet/${m.brandSlug}/${m.slug}`,
      listPrice: m.listPrice,
      campaignPrice: m.campaignPrice,
      effectivePrice: effective,
      savingsAmount: m.discountAmount,
      discountPct: m.discountPct,
      fuel: m.fuel,
      gear: m.gear,
      engine: m.engineCc ? `${m.engineCc} cc` : null,
      engineCc: m.engineCc,
      powerHp: m.powerHp,
      licenseClass: m.licenseClass,
      bodyLabel: m.bodyLabel,
      tax: {
        basePrice: tax.basePrice,
        otvAmount: tax.otvAmount,
        kdvAmount: tax.kdvAmount,
        otvRatePct: Math.round(tax.otvRate * 100),
        taxSharePct: Math.round(tax.taxSharePct),
        bracketLabel: tax.bracketLabel,
        otvExemptEstimatedPrice: null,
      },
    };
  });
  const featuredMotos = rotateByOffset(curatedMotos, rotationSeed);

  // Live recent price moves (honest mix of list changes, topped up with official campaigns only if < 4)
  const moveMap = new Map<string, ShowcaseMove>();
  for (const ch of marketIndex.recentChanges) {
    const key = `${ch.brandSlug}/${ch.modelSlug}`;
    if (moveMap.has(key)) continue;
    moveMap.set(key, {
      id: ch.trimId,
      brandName: ch.brandName,
      brandSlug: ch.brandSlug,
      modelName: ch.modelName,
      trimName: ch.trimName,
      href: `/fiyatlar/${ch.brandSlug}/${ch.modelSlug}`,
      prevPrice: ch.prevPrice,
      currentPrice: ch.currentPrice,
      deltaAmount: ch.deltaAmount,
      deltaPct: ch.deltaPct,
      kind: ch.deltaAmount < 0 ? 'drop' : 'hike',
      dateLabel: ch.date,
    });
    if (moveMap.size >= 4) break;
  }
  if (moveMap.size < 4) {
    for (const c of deals.campaigns) {
      const key = `${c.brandSlug}/${c.modelSlug}`;
      if (moveMap.has(key)) continue;
      moveMap.set(key, {
        id: c.trimId,
        brandName: c.brandName,
        brandSlug: c.brandSlug,
        modelName: c.modelName,
        trimName: c.trimName,
        href: `/fiyatlar/${c.brandSlug}/${c.modelSlug}`,
        prevPrice: c.listPrice,
        currentPrice: c.campaignPrice ?? c.effectivePrice,
        deltaAmount: -c.savingsAmount,
        deltaPct: -c.discountPct,
        kind: 'campaign',
        dateLabel: c.updatedAt,
      });
      if (moveMap.size >= 4) break;
    }
  }
  const recentMoves = Array.from(moveMap.values());

  // ÖTV & BDDK showcase pick
  const otvSource = deals.otvExemptPicks[0] ?? deals.campaigns[0] ?? deals.budgetPicks[0] ?? null;
  let otvShowcase: HomeShowcaseData['otvShowcase'] = null;
  if (otvSource) {
    const tax = calculateTurkeyTaxBreakdown({
      grossPrice: otvSource.effectivePrice,
      fuel: otvSource.fuel,
      engine: otvSource.engine,
      trimName: otvSource.trimName,
      brandSlug: otvSource.brandSlug,
      modelSlug: otvSource.modelSlug,
    });
    const bddk = getBddkLoanRule(otvSource.effectivePrice);
    otvShowcase = {
      brandName: otvSource.brandName,
      brandSlug: otvSource.brandSlug,
      modelName: otvSource.modelName,
      trimName: otvSource.trimName,
      href: `/fiyatlar/${otvSource.brandSlug}/${otvSource.modelSlug}`,
      effectivePrice: otvSource.effectivePrice,
      basePrice: tax.basePrice,
      otvAmount: tax.otvAmount,
      kdvAmount: tax.kdvAmount,
      otvRatePct: Math.round(tax.otvRate * 100),
      taxSharePct: Math.round(tax.taxSharePct),
      bracketLabel: tax.bracketLabel,
      localFactoryLabel: tax.localFactoryLabel,
      otvExemptEstimatedPrice: tax.otvExemptEstimatedPrice,
      bddkMaxMonths: bddk.maxMonths,
      bddkMaxLoanAmount: bddk.maxLoanAmount,
      bddkBandLabel: bddk.bandLabel,
    };
  }

  const comparePair = featuredCars.slice(0, 2);

  const showcaseData: HomeShowcaseData = {
    brands,
    counts: {
      carBrands: stats.brandCount,
      carModels: stats.modelCount,
      carTrims: stats.trimCount,
      motoBrands: motoCatalog.brandCount,
      motoModels: motoCatalog.modelCount,
      motoTrims: motoCatalog.trimCount,
      campaignCount: deals.stats.campaignCount + motoCatalog.campaignCount,
      otvExemptCount: deals.stats.otvExemptModelCount,
      maxSavingsAmount: deals.stats.maxSavingsAmount,
    },
    featuredCars,
    featuredMotos,
    recentMoves,
    otvShowcase,
    comparePair,
    fuelStats: marketIndex.fuelStats.slice(0, 4).map((f) => ({
      fuel: f.fuel,
      label: f.label,
      modelCount: f.modelCount,
      avgPrice: f.avgPrice,
      minPrice: f.minPrice,
      sharePct: f.sharePct,
      cheapestLabel: f.cheapestLabel,
      cheapestHref: `/fiyatlar/${f.cheapestBrandSlug}/${f.cheapestModelSlug}`,
    })),
  };

  const jsonLd = buildWebSiteJsonLd();

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <HomeClient data={showcaseData} />
    </>
  );
}

import { cache } from 'react';
import type { Metadata } from 'next';
import { unstable_cache } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { notFound, redirect } from 'next/navigation';
import ModelPriceClient from './ModelPriceClient';
import { getSimilarBudgetModels } from '@/lib/alternatives';
import { isOtvExemptEligible2026, OTV_EXEMPT_CEILING_2026 } from '@/lib/turkey-tax';
import {
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildModelProductJsonLd,
  serializeJsonLd,
} from '@/lib/seo';

export const revalidate = 1800;

export async function generateStaticParams() {
  return [];
}

interface PageProps {
  params: Promise<{
    brand: string;
    model: string;
  }>;
}

const PRICE_META_FMT = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  maximumFractionDigits: 0,
});

const fetchModelDetailCached = (brandSlug: string, modelSlug: string) =>
  unstable_cache(
    async () =>
      prisma.model.findFirst({
        where: {
          slug: modelSlug,
          isActive: true,
          brand: {
            slug: brandSlug,
            isActive: true,
          },
        },
        select: {
          id: true,
          name: true,
          slug: true,
          imageUrl: true,
          brandId: true,
          vehicleCategory: true,
          bodyType: true,
          trunkVolumeL: true,
          segment: true,
          seats: true,
          warrantyYears: true,
          warrantyKm: true,
          batteryWarrantyYears: true,
          batteryWarrantyKm: true,
          euroNcapStars: true,
          lengthMm: true,
          widthMm: true,
          wheelbaseMm: true,
          groundClearanceMm: true,
          brand: {
            select: { name: true, slug: true },
          },
          options: {
            where: { isActive: true },
            orderBy: { price: 'asc' },
            select: {
              id: true,
              name: true,
              category: true,
              price: true,
            },
          },
          trims: {
            where: { isActive: true },
            select: {
              id: true,
              name: true,
              rawName: true,
              engine: true,
              fuel: true,
              gear: true,
              powerHp: true,
              torqueNm: true,
              topSpeedKmh: true,
              drivetrain: true,
              gearboxLabel: true,
              wltpRangeKm: true,
              batteryKwh: true,
              dcChargeKw: true,
              dcChargeTimeMin: true,
              acChargeKw: true,
              fuelConsumption: true,
              acceleration0to100: true,
              highlights: true,
              prices: {
                orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
                take: 2,
                select: { amount: true, campaignAmount: true, date: true },
              },
            },
          },
        },
      }),
    ['model-detail-v3', brandSlug, modelSlug],
    {
      revalidate: 1800,
      tags: ['models', `brand:${brandSlug}:models`],
    }
  )();

const getModelDetail = cache(async (brandSlug: string, modelSlug: string) => {
  const raw = await fetchModelDetailCached(brandSlug, modelSlug);
  if (!raw) return null;
  return {
    ...raw,
    trims: raw.trims.map((t) => ({
      ...t,
      prices: t.prices.map((p) => ({
        ...p,
        date: p.date ? new Date(p.date) : null,
      })),
    })),
  };
});

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { brand: brandSlug, model: modelSlug } = await params;
  const model = await getModelDetail(brandSlug, modelSlug);

  if (!model) {
    return {
      title: 'Model Bulunamadı - FiyatVer',
    };
  }

  const effectivePrices = model.trims
    .map((t) => {
      const p = t.prices[0];
      if (!p) return 0;
      return p.campaignAmount && p.campaignAmount < p.amount ? p.campaignAmount : p.amount;
    })
    .filter((v) => v > 0);

  const minPrice = effectivePrices.length > 0 ? Math.min(...effectivePrices) : null;
  const year = new Date().getFullYear();
  const canonicalPath = `/fiyatlar/${model.brand.slug}/${model.slug}`;
  const title = `${year} ${model.brand.name} ${model.name} Fiyat Listesi ve Paketleri - FiyatVer`;
  const description = minPrice
    ? `${year} ${model.brand.name} ${model.name} sıfır araç fiyatları ${PRICE_META_FMT.format(minPrice)} başlangıç fiyatıyla. ${model.trims.length} donanım paketi, ÖTV/KDV kırılımı ve BDDK taşıt kredisi hesaplama.`
    : `${year} ${model.brand.name} ${model.name} güncel donanım seçenekleri ve tavsiye edilen anahtar teslim fiyat listesi.`;

  return {
    title,
    description,
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      type: 'website',
      locale: 'tr_TR',
      title,
      description,
      url: canonicalPath,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  };
}

export default async function ModelPricePage({ params }: PageProps) {
  const { brand: brandSlug, model: modelSlug } = await params;
  const model = await getModelDetail(brandSlug, modelSlug);

  if (!model) {
    notFound();
  }
  if (model.vehicleCategory === 'Motosiklet') {
    redirect(`/motosiklet/${brandSlug}/${modelSlug}`);
  }

  const latestTimestamp = model.trims.reduce((max, trim) => {
    const ts = trim.prices[0]?.date?.getTime() ?? 0;
    return ts > max ? ts : max;
  }, 0);

  const trimsData = model.trims.map((trim) => {
    const latestPrice = trim.prices[0];
    const prevPriceRow = trim.prices[1];
    const listPrice = latestPrice?.amount || 0;
    const campaignPrice =
      latestPrice?.campaignAmount &&
      latestPrice.campaignAmount > 0 &&
      latestPrice.campaignAmount < listPrice
        ? latestPrice.campaignAmount
        : null;
    const effective = campaignPrice || listPrice;
    const prevEffective = prevPriceRow
      ? prevPriceRow.campaignAmount && prevPriceRow.campaignAmount > 0 && prevPriceRow.campaignAmount < prevPriceRow.amount
        ? prevPriceRow.campaignAmount
        : prevPriceRow.amount
      : null;

    return {
      id: trim.id,
      name: trim.name,
      rawName: trim.rawName,
      engine: trim.engine,
      fuel: trim.fuel,
      gear: trim.gear,
      powerHp: trim.powerHp,
      torqueNm: trim.torqueNm,
      topSpeedKmh: trim.topSpeedKmh,
      drivetrain: trim.drivetrain,
      gearboxLabel: trim.gearboxLabel,
      wltpRangeKm: trim.wltpRangeKm,
      batteryKwh: trim.batteryKwh,
      dcChargeKw: trim.dcChargeKw,
      dcChargeTimeMin: trim.dcChargeTimeMin,
      acChargeKw: trim.acChargeKw,
      fuelConsumption: trim.fuelConsumption,
      acceleration0to100: trim.acceleration0to100,
      highlights: trim.highlights,
      price: listPrice,
      campaignPrice,
      prevPrice: prevEffective && prevEffective !== effective ? prevEffective : null,
      priceDate: latestPrice?.date ? latestPrice.date.toISOString() : null,
    };
  });

  const lastUpdated =
    latestTimestamp > 0
      ? new Date(latestTimestamp).toLocaleDateString('tr-TR', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })
      : null;

  const minEffectivePrice = trimsData.reduce((min, t) => {
    const eff = t.campaignPrice || t.price;
    return eff > 0 && eff < min ? eff : min;
  }, Infinity);

  const alternatives = Number.isFinite(minEffectivePrice)
    ? await getSimilarBudgetModels(model.id, model.brandId, minEffectivePrice, 6)
    : [];

  const year = new Date().getFullYear();
  const maxEffectivePrice = trimsData.reduce((max, t) => {
    const eff = t.campaignPrice || t.price;
    return eff > max ? eff : max;
  }, 0);
  const cheapestTrim = [...trimsData]
    .filter((t) => (t.campaignPrice || t.price) > 0)
    .sort((a, b) => (a.campaignPrice || a.price) - (b.campaignPrice || b.price))[0];
  const otvEligible =
    Number.isFinite(minEffectivePrice) &&
    isOtvExemptEligible2026(minEffectivePrice, model.brand.slug, model.slug);

  const productJsonLd = buildModelProductJsonLd({
    brandName: model.brand.name,
    brandSlug: model.brand.slug,
    modelName: model.name,
    modelSlug: model.slug,
    imageUrl: model.imageUrl,
    description: `${year} ${model.brand.name} ${model.name} tavsiye edilen sıfır km anahtar teslim fiyat listesi ve donanım paketleri.`,
    trims: trimsData.map((t) => ({
      id: t.id,
      name: t.name,
      fuel: t.fuel,
      gear: t.gear,
      effectivePrice: t.campaignPrice || t.price,
    })),
  });

  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Ana Sayfa', path: '/' },
    { name: 'Markalar', path: '/markalar' },
    { name: `${model.brand.name} Fiyat Listesi`, path: `/fiyatlar/${model.brand.slug}` },
    { name: `${model.brand.name} ${model.name}`, path: `/fiyatlar/${model.brand.slug}/${model.slug}` },
  ]);

  const faqItems: Array<{ question: string; answer: string }> = [];
  if (Number.isFinite(minEffectivePrice) && cheapestTrim) {
    faqItems.push({
      question: `${year} ${model.brand.name} ${model.name} en ucuz paketi ne kadar?`,
      answer: `${year} ${model.brand.name} ${model.name} modelinin başlangıç fiyatı ${cheapestTrim.name} donanım paketiyle ${PRICE_META_FMT.format(minEffectivePrice)} seviyesindedir.${maxEffectivePrice > minEffectivePrice ? ` En üst donanım paketi ise ${PRICE_META_FMT.format(maxEffectivePrice)} anahtar teslim fiyata sahiptir.` : ''}`,
    });
    faqItems.push({
      question: `${model.brand.name} ${model.name} 2026 Engelli ÖTV muafiyetine uygun mu?`,
      answer: otvEligible
        ? `Evet, ${model.brand.name} ${model.name} Türkiye'de en az %40 yerli katkı oranıyla üretildiği ve başlangıç fiyatı ${PRICE_META_FMT.format(OTV_EXEMPT_CEILING_2026)} üst limitinin altında kaldığı için 2026 Engelli ÖTV muafiyeti kapsamındadır.`
        : `Hayır, ${model.brand.name} ${model.name} mevcut başlangıç fiyatı (${PRICE_META_FMT.format(minEffectivePrice)}) veya %40 yerli üretim şartı nedeniyle 2026 Engelli ÖTV muafiyeti kapsamında yer almamaktadır.`,
    });
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(productJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd) }}
      />
      {faqItems.length > 0 && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(buildFaqJsonLd(faqItems)) }}
        />
      )}
      <ModelPriceClient
        modelId={model.id}
        modelName={model.name}
        modelSlug={model.slug}
        imageUrl={model.imageUrl}
        brandName={model.brand.name}
        brandSlug={model.brand.slug}
        vehicleCategory={model.vehicleCategory}
        bodyType={model.bodyType}
        trunkVolumeL={model.trunkVolumeL}
        segment={model.segment}
        seats={model.seats}
        warrantyYears={model.warrantyYears}
        warrantyKm={model.warrantyKm}
        batteryWarrantyYears={model.batteryWarrantyYears}
        batteryWarrantyKm={model.batteryWarrantyKm}
        euroNcapStars={model.euroNcapStars}
        lengthMm={model.lengthMm}
        widthMm={model.widthMm}
        wheelbaseMm={model.wheelbaseMm}
        groundClearanceMm={model.groundClearanceMm}
        options={model.options}
        trims={trimsData}
        alternatives={alternatives}
        lastUpdated={lastUpdated}
      />
    </>
  );
}

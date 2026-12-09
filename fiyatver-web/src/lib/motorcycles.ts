import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { prisma } from '@/lib/prisma';
import {
  BODY_TYPE_LABELS,
  inferMotoLicenseClass,
  type MotoLicenseClass,
} from '@/lib/vehicle-specs';
import {
  estimateRichMotoModelSpecs,
  estimateRichMotoTrimSpecs,
} from '@/lib/moto-rich-specs';
import { calculateMotorcycleTaxBreakdown } from '@/lib/turkey-tax';
import {
  calculateMotorcycle2026Mtv,
  DEFAULT_ENERGY_PRICES_2026,
} from '@/lib/turkey-tco';

export interface MotoBrandSummary {
  id: string;
  name: string;
  slug: string;
  modelCount: number;
  trimCount: number;
  minPrice: number | null;
  maxPrice: number | null;
}

export interface MotoModelCard {
  id: string;
  name: string;
  slug: string;
  brandId: string;
  brandName: string;
  brandSlug: string;
  imageUrl: string | null;
  bodyType: string;
  bodyLabel: string;
  minPrice: number;
  maxPrice: number;
  listPrice: number;
  campaignPrice: number | null;
  hasCampaign: boolean;
  discountAmount: number;
  discountPct: number;
  engineCc: number | null;
  powerHp: number | null;
  fuel: string;
  gear: string;
  licenseClass: MotoLicenseClass;
  otvPct: number;
  trimCount: number;
}

export interface MotoCatalogSummary {
  brandCount: number;
  modelCount: number;
  trimCount: number;
  campaignCount: number;
  minPrice: number;
  avgPrice: number;
  brands: MotoBrandSummary[];
  models: MotoModelCard[];
}

const getMotorcycleCatalogCached = unstable_cache(
  async (): Promise<MotoCatalogSummary> => {
    const rawModels = await prisma.model.findMany({
      where: {
        isActive: true,
        vehicleCategory: 'Motosiklet',
        brand: { isActive: true },
      },
      orderBy: [{ brand: { name: 'asc' } }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        slug: true,
        imageUrl: true,
        bodyType: true,
        brandId: true,
        brand: { select: { id: true, name: true, slug: true } },
        trims: {
          where: { isActive: true },
          select: {
            id: true,
            name: true,
            engine: true,
            engineCc: true,
            powerHp: true,
            fuel: true,
            gear: true,
            prices: {
              orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
              take: 1,
              select: { amount: true, campaignAmount: true },
            },
          },
        },
      },
    });

    const brandMap = new Map<string, MotoBrandSummary>();
    const models: MotoModelCard[] = [];
    let totalTrims = 0;
    let campaignCount = 0;

    for (const m of rawModels) {
      const pricedTrims = m.trims
        .map((t) => {
          const p = t.prices[0];
          if (!p || p.amount <= 0) return null;
          const camp =
            p.campaignAmount && p.campaignAmount > 0 && p.campaignAmount < p.amount
              ? p.campaignAmount
              : null;
          const effective = camp ?? p.amount;
          return { ...t, listPrice: p.amount, campaignPrice: camp, effective };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      if (pricedTrims.length === 0) continue;

      pricedTrims.sort((a, b) => a.effective - b.effective);
      const cheapest = pricedTrims[0];
      const highest = pricedTrims[pricedTrims.length - 1];
      const hasCampaign = pricedTrims.some((t) => t.campaignPrice !== null);
      if (hasCampaign) campaignCount++;

      const bestCampTrim = pricedTrims
        .filter((t) => t.campaignPrice !== null)
        .sort(
          (a, b) =>
            (b.listPrice - (b.campaignPrice ?? b.listPrice)) -
            (a.listPrice - (a.campaignPrice ?? a.listPrice))
        )[0];

      const discountAmount = bestCampTrim
        ? bestCampTrim.listPrice - (bestCampTrim.campaignPrice ?? bestCampTrim.listPrice)
        : 0;
      const discountPct =
        bestCampTrim && bestCampTrim.listPrice > 0
          ? (discountAmount / bestCampTrim.listPrice) * 100
          : 0;

      const engineCc = cheapest.engineCc ?? pricedTrims.find((t) => t.engineCc)?.engineCc ?? null;
      const powerHp = cheapest.powerHp ?? pricedTrims.find((t) => t.powerHp)?.powerHp ?? null;
      const fuel = cheapest.fuel ?? 'Benzin';
      const gear = cheapest.gear ?? 'Manuel';
      const licenseClass = inferMotoLicenseClass({
        engineCc,
        powerHp,
        fuel,
        modelName: m.name,
      });
      const tax = calculateMotorcycleTaxBreakdown({
        grossPrice: cheapest.effective,
        engineCc,
        fuel,
        powerHp,
      });

      const bodyKey = m.bodyType ?? 'Commuter';
      const bodyLabel =
        BODY_TYPE_LABELS[bodyKey as keyof typeof BODY_TYPE_LABELS] ?? bodyKey;

      models.push({
        id: m.id,
        name: m.name,
        slug: m.slug,
        brandId: m.brandId,
        brandName: m.brand.name,
        brandSlug: m.brand.slug,
        imageUrl: m.imageUrl,
        bodyType: bodyKey,
        bodyLabel,
        minPrice: cheapest.effective,
        maxPrice: highest.effective,
        listPrice: cheapest.listPrice,
        campaignPrice: cheapest.campaignPrice,
        hasCampaign,
        discountAmount,
        discountPct,
        engineCc,
        powerHp,
        fuel,
        gear,
        licenseClass,
        otvPct: Math.round(tax.otvRate * 100),
        trimCount: pricedTrims.length,
      });

      totalTrims += pricedTrims.length;

      const cur = brandMap.get(m.brand.slug);
      if (!cur) {
        brandMap.set(m.brand.slug, {
          id: m.brand.id,
          name: m.brand.name,
          slug: m.brand.slug,
          modelCount: 1,
          trimCount: pricedTrims.length,
          minPrice: cheapest.effective,
          maxPrice: highest.effective,
        });
      } else {
        cur.modelCount += 1;
        cur.trimCount += pricedTrims.length;
        cur.minPrice = cur.minPrice ? Math.min(cur.minPrice, cheapest.effective) : cheapest.effective;
        cur.maxPrice = cur.maxPrice ? Math.max(cur.maxPrice, highest.effective) : highest.effective;
      }
    }

    const brands = Array.from(brandMap.values()).sort((a, b) =>
      a.name.localeCompare(b.name, 'tr')
    );

    const minPrice = models.length > 0 ? Math.min(...models.map((m) => m.minPrice)) : 0;
    const avgPrice =
      models.length > 0
        ? Math.round(models.reduce((sum, m) => sum + m.minPrice, 0) / models.length)
        : 0;

    return {
      brandCount: brands.length,
      modelCount: models.length,
      trimCount: totalTrims,
      campaignCount,
      minPrice,
      avgPrice,
      brands,
      models,
    };
  },
  ['moto-catalog-v1'],
  { revalidate: 1800, tags: ['motos', 'models', 'brands'] }
);

export const getMotorcycleCatalog = cache(getMotorcycleCatalogCached);

const VALID_MOTO_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const getMotorcycleBrandDetail = cache(async (brandSlug: string) => {
  const cleanSlug = typeof brandSlug === 'string' ? brandSlug.trim().toLowerCase() : '';
  if (!cleanSlug || cleanSlug.length > 80 || !VALID_MOTO_SLUG_RE.test(cleanSlug)) {
    return null;
  }
  return unstable_cache(
    async () => {
      const brand = await prisma.brand.findFirst({
        where: {
          slug: cleanSlug,
          isActive: true,
          models: { some: { isActive: true, vehicleCategory: 'Motosiklet' } },
        },
        select: {
          id: true,
          name: true,
          slug: true,
          models: {
            where: { isActive: true, vehicleCategory: 'Motosiklet' },
            orderBy: { name: 'asc' },
            select: {
              id: true,
              name: true,
              slug: true,
              imageUrl: true,
              bodyType: true,
              trims: {
                where: { isActive: true },
                select: {
                  id: true,
                  name: true,
                  engine: true,
                  engineCc: true,
                  powerHp: true,
                  fuel: true,
                  gear: true,
                  prices: {
                    orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
                    take: 1,
                    select: { amount: true, campaignAmount: true, date: true },
                  },
                },
              },
            },
          },
        },
      });

      if (!brand) return null;

      const models = brand.models
        .map((m) => {
          const trims = m.trims
            .map((t) => {
              const p = t.prices[0];
              if (!p || p.amount <= 0) return null;
              const camp =
                p.campaignAmount && p.campaignAmount > 0 && p.campaignAmount < p.amount
                  ? p.campaignAmount
                  : null;
              const effective = camp ?? p.amount;
              const licenseClass = inferMotoLicenseClass({
                engineCc: t.engineCc,
                powerHp: t.powerHp,
                fuel: t.fuel,
                modelName: m.name,
              });
              const tax = calculateMotorcycleTaxBreakdown({
                grossPrice: effective,
                engineCc: t.engineCc,
                fuel: t.fuel,
                powerHp: t.powerHp,
              });
              return {
                id: t.id,
                name: t.name,
                engine: t.engine,
                engineCc: t.engineCc,
                powerHp: t.powerHp,
                fuel: t.fuel ?? 'Benzin',
                gear: t.gear ?? 'Manuel',
                listPrice: p.amount,
                campaignPrice: camp,
                effectivePrice: effective,
                dateIso: p.date.toISOString(),
                licenseClass,
                otvPct: Math.round(tax.otvRate * 100),
              };
            })
            .filter((x): x is NonNullable<typeof x> => x !== null)
            .sort((a, b) => a.effectivePrice - b.effectivePrice);

          if (trims.length === 0) return null;
          const bodyKey = m.bodyType ?? 'Commuter';
          return {
            id: m.id,
            name: m.name,
            slug: m.slug,
            imageUrl: m.imageUrl,
            bodyType: bodyKey,
            bodyLabel:
              BODY_TYPE_LABELS[bodyKey as keyof typeof BODY_TYPE_LABELS] ?? bodyKey,
            minPrice: trims[0].effectivePrice,
            maxPrice: trims[trims.length - 1].effectivePrice,
            hasCampaign: trims.some((t) => t.campaignPrice !== null),
            engineCc: trims[0].engineCc,
            powerHp: trims[0].powerHp,
            licenseClass: trims[0].licenseClass,
            otvPct: trims[0].otvPct,
            trims,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .sort((a, b) => a.minPrice - b.minPrice);

      return {
        id: brand.id,
        name: brand.name,
        slug: brand.slug,
        models,
      };
    },
    ['moto-brand-detail-v1', cleanSlug],
    { revalidate: 1800, tags: ['motos', 'models', 'brands', `brand:${cleanSlug}:models`] }
  )();
});

const getMotorcycleModelCore = cache(async (brandSlug: string, modelSlug: string) => {
  const cleanBrand = typeof brandSlug === 'string' ? brandSlug.trim().toLowerCase() : '';
  const cleanModel = typeof modelSlug === 'string' ? modelSlug.trim().toLowerCase() : '';
  if (
    !cleanBrand ||
    !cleanModel ||
    cleanBrand.length > 80 ||
    cleanModel.length > 80 ||
    !VALID_MOTO_SLUG_RE.test(cleanBrand) ||
    !VALID_MOTO_SLUG_RE.test(cleanModel)
  ) {
    return null;
  }
  return unstable_cache(
    async () => {
      const model = await prisma.model.findFirst({
        where: {
          slug: cleanModel,
          isActive: true,
          vehicleCategory: 'Motosiklet',
          brand: { slug: cleanBrand, isActive: true },
        },
        select: {
          id: true,
          name: true,
          slug: true,
          imageUrl: true,
          bodyType: true,
          segment: true,
          warrantyYears: true,
          warrantyKm: true,
          batteryWarrantyYears: true,
          batteryWarrantyKm: true,
          brandId: true,
          brand: { select: { id: true, name: true, slug: true } },
          trims: {
            where: { isActive: true },
            select: {
              id: true,
              name: true,
              engine: true,
              engineCc: true,
              powerHp: true,
              torqueNm: true,
              topSpeedKmh: true,
              fuelConsumption: true,
              seatHeightMm: true,
              wetWeightKg: true,
              tankVolumeL: true,
              wltpRangeKm: true,
              batteryKwh: true,
              emissionStd: true,
              gearboxLabel: true,
              drivetrain: true,
              highlights: true,
              fuel: true,
              gear: true,
              prices: {
                orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
                take: 2,
                select: { amount: true, campaignAmount: true, date: true },
              },
            },
          },
        },
      });

      if (!model) return null;

      const modelFallback = estimateRichMotoModelSpecs({
        brandSlug: model.brand.slug,
        bodyType: model.bodyType,
        engineCc: model.trims[0]?.engineCc ?? null,
        fuels: model.trims.map((t) => t.fuel),
      });

      const trims = model.trims
        .map((t) => {
          const latest = t.prices[0];
          if (!latest || latest.amount <= 0) return null;
          const prev = t.prices[1] ?? null;
          const camp =
            latest.campaignAmount &&
            latest.campaignAmount > 0 &&
            latest.campaignAmount < latest.amount
              ? latest.campaignAmount
              : null;
          const effective = camp ?? latest.amount;
          const richTrim = estimateRichMotoTrimSpecs({
            brandSlug: model.brand.slug,
            modelName: model.name,
            trimName: t.name,
            bodyType: model.bodyType,
            engine: t.engine,
            engineCc: t.engineCc,
            powerHp: t.powerHp,
            fuel: t.fuel,
            gear: t.gear,
          });
          const powerHp = t.powerHp ?? richTrim.powerHp;
          const torqueNm = t.torqueNm ?? richTrim.torqueNm;
          const topSpeedKmh = t.topSpeedKmh ?? richTrim.topSpeedKmh;
          const fuelConsumption = t.fuelConsumption ?? richTrim.fuelConsumption;
          const seatHeightMm = t.seatHeightMm ?? richTrim.seatHeightMm;
          const wetWeightKg = t.wetWeightKg ?? richTrim.wetWeightKg;
          const tankVolumeL = t.tankVolumeL ?? richTrim.tankVolumeL;
          const wltpRangeKm = t.wltpRangeKm ?? richTrim.wltpRangeKm;
          const batteryKwh = t.batteryKwh ?? richTrim.batteryKwh;
          const emissionStd = t.emissionStd ?? richTrim.emissionStd;
          const gearboxLabel = t.gearboxLabel ?? richTrim.gearboxLabel;
          const drivetrain = t.drivetrain ?? richTrim.drivetrain;
          const highlights = t.highlights.length > 0 ? t.highlights : richTrim.highlights;

          const fuelStr = t.fuel ?? 'Benzin';
          const isEv = fuelStr === 'Elektrik';
          const costPer100Km = Math.round(
            fuelConsumption *
              (isEv
                ? DEFAULT_ENERGY_PRICES_2026.homeKwh
                : DEFAULT_ENERGY_PRICES_2026.benzinPerLiter)
          );

          const tax = calculateMotorcycleTaxBreakdown({
            grossPrice: effective,
            engineCc: t.engineCc,
            fuel: t.fuel,
            powerHp,
          });
          const mtv = calculateMotorcycle2026Mtv({
            engineCc: t.engineCc,
            fuel: t.fuel,
            powerHp,
          });
          const licenseClass = inferMotoLicenseClass({
            engineCc: t.engineCc,
            powerHp,
            fuel: t.fuel,
            modelName: model.name,
          });
          return {
            id: t.id,
            name: t.name,
            engine: t.engine,
            engineCc: t.engineCc,
            powerHp,
            torqueNm,
            topSpeedKmh,
            fuelConsumption,
            costPer100Km,
            seatHeightMm,
            wetWeightKg,
            tankVolumeL,
            wltpRangeKm,
            batteryKwh,
            emissionStd,
            gearboxLabel,
            drivetrain,
            highlights,
            fuel: fuelStr,
            gear: t.gear ?? 'Manuel',
            listPrice: latest.amount,
            campaignPrice: camp,
            effectivePrice: effective,
            previousPrice: prev ? prev.campaignAmount ?? prev.amount : null,
            dateIso: latest.date.toISOString(),
            licenseClass,
            tax,
            mtv,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .sort((a, b) => a.effectivePrice - b.effectivePrice);

      if (trims.length === 0) return null;

      const minPrice = trims[0].effectivePrice;
      const bodyKey = model.bodyType ?? 'Commuter';

      return {
        id: model.id,
        name: model.name,
        slug: model.slug,
        imageUrl: model.imageUrl,
        bodyType: bodyKey,
        bodyLabel:
          BODY_TYPE_LABELS[bodyKey as keyof typeof BODY_TYPE_LABELS] ?? bodyKey,
        segment: model.segment ?? modelFallback.segment,
        warrantyYears: model.warrantyYears ?? modelFallback.warrantyYears,
        warrantyKm: model.warrantyKm ?? modelFallback.warrantyKm,
        batteryWarrantyYears: model.batteryWarrantyYears ?? modelFallback.batteryWarrantyYears,
        batteryWarrantyKm: model.batteryWarrantyKm ?? modelFallback.batteryWarrantyKm,
        brand: model.brand,
        minPrice,
        maxPrice: trims[trims.length - 1].effectivePrice,
        licenseClass: trims[0].licenseClass,
        trims,
      };
    },
    ['moto-model-detail-v3', brandSlug, modelSlug],
    { revalidate: 1800, tags: ['motos', 'models', 'brands', `brand:${brandSlug}:models`] }
  )();
});

export const getMotorcycleModelDetail = cache(async (brandSlug: string, modelSlug: string) => {
  const [core, catalog] = await Promise.all([
    getMotorcycleModelCore(brandSlug, modelSlug),
    getMotorcycleCatalog(),
  ]);
  if (!core) return null;

  const alternatives = catalog.models
    .filter((m) => m.id !== core.id)
    .map((m) => {
      const priceDiff = Math.abs(m.minPrice - core.minPrice) / Math.max(core.minPrice, 1);
      const sameBody = m.bodyType === core.bodyType ? -0.22 : 0;
      const sameLicense = m.licenseClass === core.licenseClass ? -0.12 : 0;
      return { model: m, score: priceDiff + sameBody + sameLicense };
    })
    .sort((a, b) => a.score - b.score)
    .slice(0, 6)
    .map((x) => x.model);

  return {
    ...core,
    alternatives,
  };
});

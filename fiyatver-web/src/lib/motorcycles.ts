import { unstable_cache } from 'next/cache';
import { prisma } from '@/lib/prisma';
import {
  BODY_TYPE_LABELS,
  inferMotoLicenseClass,
  type MotoLicenseClass,
} from '@/lib/vehicle-specs';
import { calculateMotorcycleTaxBreakdown } from '@/lib/turkey-tax';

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

export const getMotorcycleCatalog = unstable_cache(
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

export async function getMotorcycleBrandDetail(brandSlug: string) {
  return unstable_cache(
    async () => {
      const brand = await prisma.brand.findFirst({
        where: {
          slug: brandSlug,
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
    ['moto-brand-detail-v1', brandSlug],
    { revalidate: 1800, tags: ['motos', 'models', 'brands'] }
  )();
}

export async function getMotorcycleModelDetail(brandSlug: string, modelSlug: string) {
  return unstable_cache(
    async () => {
      const model = await prisma.model.findFirst({
        where: {
          slug: modelSlug,
          isActive: true,
          vehicleCategory: 'Motosiklet',
          brand: { slug: brandSlug, isActive: true },
        },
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
                take: 2,
                select: { amount: true, campaignAmount: true, date: true },
              },
            },
          },
        },
      });

      if (!model) return null;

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
          const tax = calculateMotorcycleTaxBreakdown({
            grossPrice: effective,
            engineCc: t.engineCc,
            fuel: t.fuel,
            powerHp: t.powerHp,
          });
          const licenseClass = inferMotoLicenseClass({
            engineCc: t.engineCc,
            powerHp: t.powerHp,
            fuel: t.fuel,
            modelName: model.name,
          });
          return {
            id: t.id,
            name: t.name,
            engine: t.engine,
            engineCc: t.engineCc,
            powerHp: t.powerHp,
            fuel: t.fuel ?? 'Benzin',
            gear: t.gear ?? 'Manuel',
            listPrice: latest.amount,
            campaignPrice: camp,
            effectivePrice: effective,
            previousPrice: prev ? prev.campaignAmount ?? prev.amount : null,
            dateIso: latest.date.toISOString(),
            licenseClass,
            tax,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .sort((a, b) => a.effectivePrice - b.effectivePrice);

      if (trims.length === 0) return null;

      const minPrice = trims[0].effectivePrice;
      const bodyKey = model.bodyType ?? 'Commuter';

      // Fetch similar budget & same-bodyType motorcycles
      const catalog = await getMotorcycleCatalog();
      const alternatives = catalog.models
        .filter((m) => m.id !== model.id)
        .map((m) => {
          const priceDiff = Math.abs(m.minPrice - minPrice) / Math.max(minPrice, 1);
          const sameBody = m.bodyType === bodyKey ? -0.22 : 0;
          const sameLicense = m.licenseClass === trims[0].licenseClass ? -0.12 : 0;
          return { model: m, score: priceDiff + sameBody + sameLicense };
        })
        .sort((a, b) => a.score - b.score)
        .slice(0, 6)
        .map((x) => x.model);

      return {
        id: model.id,
        name: model.name,
        slug: model.slug,
        imageUrl: model.imageUrl,
        bodyType: bodyKey,
        bodyLabel:
          BODY_TYPE_LABELS[bodyKey as keyof typeof BODY_TYPE_LABELS] ?? bodyKey,
        brand: model.brand,
        minPrice,
        maxPrice: trims[trims.length - 1].effectivePrice,
        licenseClass: trims[0].licenseClass,
        trims,
        alternatives,
      };
    },
    ['moto-model-detail-v1', brandSlug, modelSlug],
    { revalidate: 1800, tags: ['motos', 'models', 'brands'] }
  )();
}

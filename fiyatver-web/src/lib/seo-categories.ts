import { unstable_cache } from 'next/cache';
import { prisma } from '@/lib/prisma';
import {
  calculateTurkeyTaxBreakdown,
  isOtvExemptEligible2026,
  OTV_EXEMPT_CEILING_2026,
} from '@/lib/turkey-tax';

export interface SeoCategoryDefinition {
  slug: string;
  shortLabel: string;
  titleTemplate: string;
  lead: string;
}

export const SEO_CATEGORIES: SeoCategoryDefinition[] = [
  {
    slug: 'otv-muafiyetli-araclar',
    shortLabel: '2026 ÖTV Muafiyetli Araçlar',
    titleTemplate: '2026 Engelli ÖTV Muafiyetli Araçlar ve Fiyat Listesi (%40 Yerli)',
    lead: '2026 yılı 2.873.900 TL üst limitinin altında kalan ve Sanayi ve Teknoloji Bakanlığı %40 yerli katkı şartını sağlayan sıfır km otomobiller ile tahmini ÖTV muafiyetli anahtar teslim fiyatları.',
  },
  {
    slug: 'elektrikli-arac-fiyatlari',
    shortLabel: 'Elektrikli Araç Fiyatları',
    titleTemplate: '2026 Elektrikli Sıfır Araç Fiyatları ve En Ucuz EV Modelleri',
    lead: "Türkiye'de resmi distribütörler tarafından satışa sunulan %100 elektrikli (BEV) sıfır otomobillerin güncel başlangıç fiyatları, kampanyaları ve donanım paketleri.",
  },
  {
    slug: 'hibrit-arac-fiyatlari',
    shortLabel: 'Hibrit Araç Fiyatları',
    titleTemplate: '2026 Hibrit Sıfır Araç Fiyatları (Tam Hibrit, MHEV & Plug-in)',
    lead: "Türkiye pazarındaki tüm tam hibrit, hafif hibrit (MHEV) ve şarj edilebilir hibrit (PHEV) sıfır km otomobil modellerinin karşılaştırmalı güncel fiyat listesi.",
  },
  {
    slug: 'en-ucuz-otomatik-araclar',
    shortLabel: 'En Ucuz Otomatik Araçlar',
    titleTemplate: '2026 En Ucuz Otomatik Vites Sıfır Araçlar ve Fiyatları',
    lead: 'Türkiye sıfır otomobil piyasasında otomatik şanzımanlı en uygun fiyatlı modellerin ucuzdan pahalıya sıralanmış güncel resmi distribütör listesi.',
  },
  {
    slug: 'en-ucuz-sifir-araclar',
    shortLabel: 'En Ucuz Sıfır Araçlar',
    titleTemplate: '2026 En Ucuz Sıfır Otomobil Fiyatları (Güncel Sıralama)',
    lead: '42 markanın resmi fiyat listeleri taranarak derlenen, Türkiye pazarındaki en erişilebilir sıfır kilometre binek otomobiller ve giriş paketi fiyatları.',
  },
  {
    slug: 'kampanyali-sifir-araclar',
    shortLabel: 'Kampanyalı Sıfır Araçlar',
    titleTemplate: '2026 Güncel Sıfır Araç Kampanyaları ve İndirimli Fiyat Listesi',
    lead: 'Yetkili distribütörlerin resmi fiyat listelerinde aktif nakit indirimi ve kampanyalı anahtar teslim fiyatı bulunan sıfır otomobiller, indirim tutarına göre sıralı.',
  },
  {
    slug: 'suv-arac-fiyatlari',
    shortLabel: 'SUV Araç Fiyatları',
    titleTemplate: '2026 Sıfır SUV ve Crossover Fiyat Listesi (En Ucuz SUV Modelleri)',
    lead: "Türkiye'de satışta olan tüm sıfır kilometre B-SUV, C-SUV ve D-SUV modellerinin başlangıç fiyatları, bagaj hacimleri ve motor seçenekleri.",
  },
  {
    slug: 'hafif-ticari-arac-fiyatlari',
    shortLabel: 'Hafif Ticari Araç Fiyatları',
    titleTemplate: '2026 Hafif Ticari Araç Fiyatları (Doblo, Rifter, Kangoo, Courier, Hilux)',
    lead: "Türkiye'deki resmi distribütörlerin hafif ticari combi, camlı van, panelvan ve pick-up modellerinin güncel anahtar teslim fiyatları ve ticari ÖTV avantajları.",
  },
];

export interface SeoCategoryVehicle {
  modelId: string;
  brandName: string;
  brandSlug: string;
  modelName: string;
  modelSlug: string;
  imageUrl: string | null;
  vehicleCategory: string;
  bodyType: string | null;
  trimName: string;
  engine: string | null;
  fuel: string | null;
  gear: string | null;
  listPrice: number;
  campaignPrice: number | null;
  effectivePrice: number;
  savingsAmount: number;
  otvEligible: boolean;
  otvEstimatedPrice: number | null;
  trimCount: number;
}

const getBaseVehiclePool = unstable_cache(
  async (): Promise<SeoCategoryVehicle[]> => {
    const models = await prisma.model.findMany({
      where: { isActive: true, vehicleCategory: { not: 'Motosiklet' }, brand: { isActive: true } },
      select: {
        id: true,
        name: true,
        slug: true,
        imageUrl: true,
        vehicleCategory: true,
        bodyType: true,
        brand: { select: { name: true, slug: true } },
        trims: {
          where: { isActive: true },
          select: {
            id: true,
            name: true,
            engine: true,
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

    const rows: SeoCategoryVehicle[] = [];
    for (const m of models) {
      for (const t of m.trims) {
        const p = t.prices[0];
        if (!p || !p.amount || p.amount <= 0) continue;
        const listPrice = p.amount;
        const campaignPrice =
          p.campaignAmount && p.campaignAmount > 0 && p.campaignAmount < listPrice
            ? p.campaignAmount
            : null;
        const effectivePrice = campaignPrice ?? listPrice;
        const savingsAmount = campaignPrice ? listPrice - campaignPrice : 0;
        const otvEligible = isOtvExemptEligible2026(
          effectivePrice,
          m.brand.slug,
          m.slug
        );
        const tax = otvEligible
          ? calculateTurkeyTaxBreakdown({
              grossPrice: effectivePrice,
              fuel: t.fuel,
              engine: t.engine,
              trimName: t.name,
              brandSlug: m.brand.slug,
              modelSlug: m.slug,
            })
          : null;

        rows.push({
          modelId: m.id,
          brandName: m.brand.name,
          brandSlug: m.brand.slug,
          modelName: m.name,
          modelSlug: m.slug,
          imageUrl: m.imageUrl,
          vehicleCategory: m.vehicleCategory,
          bodyType: m.bodyType,
          trimName: t.name,
          engine: t.engine,
          fuel: t.fuel,
          gear: t.gear,
          listPrice,
          campaignPrice,
          effectivePrice,
          savingsAmount,
          otvEligible,
          otvEstimatedPrice: tax?.otvExemptEstimatedPrice ?? null,
          trimCount: m.trims.length,
        });
      }
    }

    return rows;
  },
  ['seo-category-pool-v3'],
  { revalidate: 1800, tags: ['models', 'brands', 'deals', 'seo-categories'] }
);

function dedupeCheapestByModel(items: SeoCategoryVehicle[]): SeoCategoryVehicle[] {
  const bestByModel = new Map<string, SeoCategoryVehicle>();
  for (const it of items) {
    const existing = bestByModel.get(it.modelId);
    if (!existing || it.effectivePrice < existing.effectivePrice) {
      bestByModel.set(it.modelId, it);
    }
  }
  return Array.from(bestByModel.values());
}

function dedupeHighestSavingsByModel(items: SeoCategoryVehicle[]): SeoCategoryVehicle[] {
  const bestByModel = new Map<string, SeoCategoryVehicle>();
  for (const it of items) {
    const existing = bestByModel.get(it.modelId);
    if (!existing || it.savingsAmount > existing.savingsAmount) {
      bestByModel.set(it.modelId, it);
    }
  }
  return Array.from(bestByModel.values());
}

export async function getSeoCategoryData(slug: string) {
  const def = SEO_CATEGORIES.find((c) => c.slug === slug);
  if (!def) return null;

  const pool = await getBaseVehiclePool();
  let items: SeoCategoryVehicle[] = [];

  switch (slug) {
    case 'otv-muafiyetli-araclar':
      items = dedupeCheapestByModel(pool.filter((r) => r.otvEligible)).sort(
        (a, b) => a.effectivePrice - b.effectivePrice
      );
      break;
    case 'elektrikli-arac-fiyatlari':
      items = dedupeCheapestByModel(pool.filter((r) => r.fuel === 'Elektrik')).sort(
        (a, b) => a.effectivePrice - b.effectivePrice
      );
      break;
    case 'hibrit-arac-fiyatlari':
      items = dedupeCheapestByModel(pool.filter((r) => r.fuel === 'Hybrid')).sort(
        (a, b) => a.effectivePrice - b.effectivePrice
      );
      break;
    case 'en-ucuz-otomatik-araclar':
      items = dedupeCheapestByModel(pool.filter((r) => r.gear === 'Otomatik'))
        .sort((a, b) => a.effectivePrice - b.effectivePrice)
        .slice(0, 48);
      break;
    case 'en-ucuz-sifir-araclar':
      items = dedupeCheapestByModel(pool.filter((r) => r.vehicleCategory === 'Binek'))
        .sort((a, b) => a.effectivePrice - b.effectivePrice)
        .slice(0, 48);
      break;
    case 'kampanyali-sifir-araclar':
      items = dedupeHighestSavingsByModel(pool.filter((r) => r.savingsAmount > 0))
        .sort((a, b) => b.savingsAmount - a.savingsAmount)
        .slice(0, 48);
      break;
    case 'suv-arac-fiyatlari':
      items = dedupeCheapestByModel(
        pool.filter(
          (r) =>
            r.vehicleCategory === 'Binek' &&
            (r.bodyType === 'SUV' || r.bodyType === 'Crossover')
        )
      )
        .sort((a, b) => a.effectivePrice - b.effectivePrice)
        .slice(0, 64);
      break;
    case 'hafif-ticari-arac-fiyatlari':
      items = dedupeCheapestByModel(pool.filter((r) => r.vehicleCategory === 'Ticari')).sort(
        (a, b) => a.effectivePrice - b.effectivePrice
      );
      break;
    default:
      return null;
  }

  return {
    definition: def,
    items,
    otvCeiling: OTV_EXEMPT_CEILING_2026,
  };
}

import fs from 'fs';
import path from 'path';
import { PrismaClient, BodyType, FuelType, GearType } from '@prisma/client';

const prisma = new PrismaClient();

const DATA_DIR = '/opt/fiyatver/python_scrapers/moto/data';

interface MotoRecord {
  model: string;
  model_slug: string;
  trim: string;
  list_price: number;
  campaign_price: number | null;
  engine: string | null;
  engine_cc: number | null;
  power_hp: number | null;
  fuel: string;
  gear: string;
  body_type: string;
  image_url: string | null;
}

interface MotoBrandPayload {
  brand: string;
  brand_slug: string;
  source_url: string;
  count: number;
  records: MotoRecord[];
}

const VALID_BODY_TYPES = new Set<string>([
  'Scooter',
  'Naked',
  'Supersport',
  'Touring',
  'Enduro',
  'Cruiser',
  'Commuter',
  'ATV',
  'Cross',
  'Moped',
]);

function toFuel(raw: string): FuelType {
  if (raw === 'Elektrik') return 'Elektrik';
  if (raw === 'Hybrid') return 'Hybrid';
  if (raw === 'Dizel') return 'Dizel';
  return 'Benzin';
}

function toGear(raw: string): GearType {
  return raw === 'Otomatik' ? 'Otomatik' : 'Manuel';
}

function toBodyType(raw: string): BodyType {
  return (VALID_BODY_TYPES.has(raw) ? raw : 'Commuter') as BodyType;
}

async function main() {
  if (!fs.existsSync(DATA_DIR)) {
    throw new Error(`Moto data directory not found: ${DATA_DIR}`);
  }

  const files = fs
    .readdirSync(DATA_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort();

  let totalBrands = 0;
  let totalModels = 0;
  let totalTrims = 0;
  let newPrices = 0;

  for (const file of files) {
    const payload = JSON.parse(
      fs.readFileSync(path.join(DATA_DIR, file), 'utf-8')
    ) as MotoBrandPayload;

    if (!payload.records || payload.records.length === 0) {
      console.log(`  [SKIP] ${payload.brand} (0 records)`);
      continue;
    }

    const brand = await prisma.brand.upsert({
      where: { slug: payload.brand_slug },
      update: { isActive: true },
      create: {
        name: payload.brand,
        slug: payload.brand_slug,
        isActive: true,
      },
    });

    totalBrands++;

    // Group records by model_slug
    const byModel = new Map<string, MotoRecord[]>();
    for (const r of payload.records) {
      if (!r.model_slug || !r.list_price || r.list_price < 25_000) continue;
      const arr = byModel.get(r.model_slug) ?? [];
      arr.push(r);
      byModel.set(r.model_slug, arr);
    }

    const activeModelIds: string[] = [];

    for (const [mSlug, recs] of byModel.entries()) {
      const lead = recs[0];
      const bestImg = recs.find((r) => r.image_url)?.image_url ?? null;

      // Avoid slug collision with an existing car model under shared brands (Honda, Suzuki)
      const existingSameSlug = await prisma.model.findUnique({
        where: { brandId_slug: { brandId: brand.id, slug: mSlug } },
        select: { id: true, vehicleCategory: true, imageUrl: true },
      });

      const finalSlug =
        existingSameSlug && existingSameSlug.vehicleCategory !== 'Motosiklet'
          ? `${mSlug}-moto`
          : mSlug;

      const existingMoto =
        finalSlug === mSlug
          ? existingSameSlug
          : await prisma.model.findUnique({
              where: { brandId_slug: { brandId: brand.id, slug: finalSlug } },
              select: { id: true, vehicleCategory: true, imageUrl: true },
            });

      const nextImageUrl =
        bestImg && (!existingMoto?.imageUrl || existingMoto.imageUrl.startsWith('/media/motosiklet/'))
          ? bestImg
          : existingMoto?.imageUrl ?? bestImg;

      const model = await prisma.model.upsert({
        where: { brandId_slug: { brandId: brand.id, slug: finalSlug } },
        update: {
          name: lead.model,
          vehicleCategory: 'Motosiklet',
          bodyType: toBodyType(lead.body_type),
          imageUrl: nextImageUrl,
          isActive: true,
        },
        create: {
          brandId: brand.id,
          name: lead.model,
          slug: finalSlug,
          vehicleCategory: 'Motosiklet',
          bodyType: toBodyType(lead.body_type),
          imageUrl: nextImageUrl,
          isActive: true,
        },
      });

      activeModelIds.push(model.id);
      totalModels++;

      const existingTrims = await prisma.trim.findMany({
        where: { modelId: model.id },
        include: {
          prices: {
            orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
            take: 1,
          },
        },
      });

      const trimByKey = new Map(existingTrims.map((t) => [t.name.toLowerCase(), t]));
      const activeTrimIds: string[] = [];

      // Deduplicate trims within same model
      const seenTrimNames = new Set<string>();
      for (const r of recs) {
        const tName = (r.trim || 'Standart').trim();
        const key = tName.toLowerCase();
        if (seenTrimNames.has(key)) continue;
        seenTrimNames.add(key);

        const prev = trimByKey.get(key);
        let trimId: string;

        if (prev) {
          await prisma.trim.update({
            where: { id: prev.id },
            data: {
              engine: r.engine,
              engineCc: r.engine_cc,
              powerHp: r.power_hp,
              fuel: toFuel(r.fuel),
              gear: toGear(r.gear),
              isActive: true,
            },
          });
          trimId = prev.id;
        } else {
          const created = await prisma.trim.create({
            data: {
              modelId: model.id,
              name: tName,
              rawName: `${payload.brand} ${lead.model} ${tName}`,
              engine: r.engine,
              engineCc: r.engine_cc,
              powerHp: r.power_hp,
              fuel: toFuel(r.fuel),
              gear: toGear(r.gear),
              isActive: true,
            },
          });
          trimId = created.id;
        }

        activeTrimIds.push(trimId);
        totalTrims++;

        const latest = prev?.prices[0];
        const prevAmt = latest?.amount ?? null;
        const prevCamp = latest?.campaignAmount ?? null;
        const nextCamp =
          r.campaign_price && r.campaign_price > 0 && r.campaign_price < r.list_price
            ? r.campaign_price
            : null;

        if (prevAmt !== r.list_price || prevCamp !== nextCamp) {
          await prisma.price.create({
            data: {
              trimId,
              amount: r.list_price,
              campaignAmount: nextCamp,
              currency: 'TRY',
              date: new Date(),
            },
          });
          newPrices++;
        }
      }

      // Deactivate removed trims for this motorcycle model
      if (activeTrimIds.length > 0) {
        await prisma.trim.updateMany({
          where: {
            modelId: model.id,
            id: { notIn: activeTrimIds },
            isActive: true,
          },
          data: { isActive: false },
        });
      }
    }

    // Deactivate motorcycle models for this brand that disappeared from official list (never touches Binek/Ticari)
    if (activeModelIds.length > 0) {
      await prisma.model.updateMany({
        where: {
          brandId: brand.id,
          vehicleCategory: 'Motosiklet',
          id: { notIn: activeModelIds },
          isActive: true,
        },
        data: { isActive: false },
      });
    }

    console.log(
      `  [DB] ${payload.brand.padEnd(12)} -> ${byModel.size} models, ${payload.records.length} trims synced`
    );
  }

  console.log(
    `\n=== IMPORT DONE: ${totalBrands} brands | ${totalModels} motorcycle models | ${totalTrims} trims | ${newPrices} price entries written ===`
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

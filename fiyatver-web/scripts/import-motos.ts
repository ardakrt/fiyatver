import fs from 'fs';
import path from 'path';
import { PrismaClient, BodyType, FuelType, GearType, CurrencyType } from '@prisma/client';
import {
  estimateRichMotoModelSpecs,
  estimateRichMotoTrimSpecs,
} from '../src/lib/moto-rich-specs';

const prisma = new PrismaClient();

const DEFAULT_DATA_DIR = '/opt/fiyatver/python_scrapers/moto/data';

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

interface DropShieldAlert {
  brand: string;
  brandSlug: string;
  previousModels: number;
  incomingModels: number;
  dropPct: number;
}

interface QuarantinedPriceAlert {
  brand: string;
  model: string;
  trim: string;
  prevPrice: number;
  incomingPrice: number;
  changePct: number;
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

const DROP_SHIELD_MIN_PREV_MODELS = 4;
const DROP_SHIELD_KEEP_RATIO = 0.7;
const MAX_SINGLE_DAY_JUMP = 1.45;
const MIN_SINGLE_DAY_DROP = 0.65;

function toBodyType(raw: string): BodyType {
  if (VALID_BODY_TYPES.has(raw)) return raw as BodyType;
  return 'Commuter';
}

function toFuel(raw: string): FuelType {
  if (raw === 'Elektrik' || raw === 'Hybrid' || raw === 'Dizel' || raw === 'Benzin') {
    return raw as FuelType;
  }
  return 'Benzin';
}

function toGear(raw: string): GearType {
  return raw === 'Otomatik' ? 'Otomatik' : 'Manuel';
}

function resolveArgValue(flag: string): string | null {
  const idx = process.argv.indexOf(flag);
  if (idx >= 0 && process.argv[idx + 1]) return process.argv[idx + 1];
  return null;
}

async function main() {
  const forceImport = process.argv.includes('--force');
  const freshDir = resolveArgValue('--fresh-dir');
  const dataDir = freshDir || DEFAULT_DATA_DIR;
  const summaryFile = path.join(DEFAULT_DATA_DIR, '_last_import_summary.json');
  const runTimestamp = new Date();

  if (!fs.existsSync(dataDir)) {
    throw new Error(`Moto data dir not found: ${dataDir}`);
  }

  const files = fs
    .readdirSync(dataDir)
    .filter((f) => f.endsWith('.json') && !f.startsWith('_'))
    .sort();

  // Bulk-load existing DB state once (eliminates ~2,200+ N+1 queries per daily sync)
  const [allBrands, allModels, motoTrims, latestMotoPrices] = await Promise.all([
    prisma.brand.findMany({ select: { id: true, slug: true, name: true, isActive: true } }),
    prisma.model.findMany({
      select: {
        id: true,
        brandId: true,
        slug: true,
        name: true,
        vehicleCategory: true,
        bodyType: true,
        imageUrl: true,
        isActive: true,
      },
    }),
    prisma.trim.findMany({
      where: { model: { vehicleCategory: 'Motosiklet' } },
      select: {
        id: true,
        modelId: true,
        name: true,
        engine: true,
        engineCc: true,
        powerHp: true,
        fuel: true,
        gear: true,
        isActive: true,
      },
    }),
    prisma.price.findMany({
      where: { trim: { model: { vehicleCategory: 'Motosiklet' } } },
      distinct: ['trimId'],
      orderBy: [{ trimId: 'asc' }, { date: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
      select: { trimId: true, amount: true, campaignAmount: true },
    }),
  ]);

  const brandBySlug = new Map(allBrands.map((b) => [b.slug, b]));
  const modelByBrandSlug = new Map(allModels.map((m) => [`${m.brandId}|${m.slug}`, m]));
  const activeMotoCountByBrand = new Map<string, number>();
  for (const m of allModels) {
    if (m.vehicleCategory === 'Motosiklet' && m.isActive) {
      activeMotoCountByBrand.set(m.brandId, (activeMotoCountByBrand.get(m.brandId) ?? 0) + 1);
    }
  }

  const trimsByModelId = new Map<string, Map<string, (typeof motoTrims)[number]>>();
  for (const t of motoTrims) {
    let mMap = trimsByModelId.get(t.modelId);
    if (!mMap) {
      mMap = new Map();
      trimsByModelId.set(t.modelId, mMap);
    }
    mMap.set(t.name.toLowerCase(), t);
  }

  const latestPriceByTrimId = new Map(latestMotoPrices.map((p) => [p.trimId, p]));

  let totalBrands = 0;
  let totalModels = 0;
  let totalTrims = 0;
  let newPrices = 0;
  let deactivatedModels = 0;
  let updatedTrims = 0;
  const zeroBrands: string[] = [];
  const shieldedBrands: DropShieldAlert[] = [];
  const quarantinedPrices: QuarantinedPriceAlert[] = [];
  const pendingPrices: Array<{
    trimId: string;
    amount: number;
    campaignAmount: number | null;
    currency: CurrencyType;
    date: Date;
  }> = [];

  for (const file of files) {
    const full = path.join(dataDir, file);
    const payload: MotoBrandPayload = JSON.parse(fs.readFileSync(full, 'utf-8'));

    if (!payload.records || payload.records.length === 0) {
      console.log(`  [SKIP/KALKAN] ${payload.brand} (0 kayıt — mevcut veriler korundu)`);
      zeroBrands.push(payload.brand || file.replace(/\.json$/, ''));
      continue;
    }

    let brand = brandBySlug.get(payload.brand_slug);
    if (!brand) {
      brand = await prisma.brand.upsert({
        where: { slug: payload.brand_slug },
        update: { isActive: true },
        create: { name: payload.brand, slug: payload.brand_slug, isActive: true },
        select: { id: true, slug: true, name: true, isActive: true },
      });
      brandBySlug.set(brand.slug, brand);
    } else if (!brand.isActive) {
      await prisma.brand.update({ where: { id: brand.id }, data: { isActive: true } });
      brand.isActive = true;
    }

    totalBrands++;

    const byModel = new Map<string, MotoRecord[]>();
    for (const r of payload.records) {
      if (!r.model_slug || !r.list_price || r.list_price < 25_000 || r.list_price > 20_000_000) {
        continue;
      }
      const arr = byModel.get(r.model_slug) ?? [];
      arr.push(r);
      byModel.set(r.model_slug, arr);
    }

    if (byModel.size === 0) {
      console.log(`  [SKIP/KALKAN] ${payload.brand} (geçerli fiyatlı model yok — mevcut veriler korundu)`);
      zeroBrands.push(payload.brand);
      continue;
    }

    const prevActiveModelCount = activeMotoCountByBrand.get(brand.id) ?? 0;
    const minAllowedModels = Math.ceil(prevActiveModelCount * DROP_SHIELD_KEEP_RATIO);
    const dropShieldActive =
      !forceImport &&
      prevActiveModelCount >= DROP_SHIELD_MIN_PREV_MODELS &&
      byModel.size < minAllowedModels;

    if (dropShieldActive) {
      const dropPct = Math.round(((prevActiveModelCount - byModel.size) / prevActiveModelCount) * 100);
      shieldedBrands.push({
        brand: payload.brand,
        brandSlug: payload.brand_slug,
        previousModels: prevActiveModelCount,
        incomingModels: byModel.size,
        dropPct,
      });
      console.warn(
        `  [DROP KALKANI] ${payload.brand}: ${prevActiveModelCount} -> ${byModel.size} model (-%${dropPct}); mevcut aktif modeller korundu!`
      );
    }

    const activeModelIds: string[] = [];
    const staleTrimIdsToDeactivate: string[] = [];

    for (const [mSlug, recs] of byModel.entries()) {
      const lead = recs[0];
      const bestImg = recs.find((r) => r.image_url)?.image_url ?? null;

      // Avoid slug collision with an existing car model under shared brands (Honda, Suzuki)
      const existingSameSlug = modelByBrandSlug.get(`${brand.id}|${mSlug}`);
      const finalSlug =
        existingSameSlug && existingSameSlug.vehicleCategory !== 'Motosiklet'
          ? `${mSlug}-moto`
          : mSlug;

      const existingMoto = modelByBrandSlug.get(`${brand.id}|${finalSlug}`);
      const existingUrl = existingMoto?.imageUrl ?? null;
      const hasCuratedStudioImage =
        existingUrl !== null &&
        (existingUrl.includes('-fiyatver-hd6') || existingUrl.includes('v=hd6'));

      const nextImageUrl = hasCuratedStudioImage
        ? existingUrl
        : bestImg && (!existingUrl || existingUrl.startsWith('/media/motosiklet/'))
          ? bestImg
          : existingUrl ?? bestImg;

      const nextBodyType = toBodyType(lead.body_type);
      const richMotoModel = estimateRichMotoModelSpecs({
        brandSlug: payload.brand_slug,
        bodyType: nextBodyType,
        engineCc: lead.engine_cc,
        fuels: recs.map((r) => toFuel(r.fuel)),
      });
      let modelId: string;

      if (!existingMoto) {
        const created = await prisma.model.upsert({
          where: { brandId_slug: { brandId: brand.id, slug: finalSlug } },
          update: {
            name: lead.model,
            vehicleCategory: 'Motosiklet',
            bodyType: nextBodyType,
            segment: richMotoModel.segment,
            warrantyYears: richMotoModel.warrantyYears,
            warrantyKm: richMotoModel.warrantyKm,
            batteryWarrantyYears: richMotoModel.batteryWarrantyYears,
            batteryWarrantyKm: richMotoModel.batteryWarrantyKm,
            imageUrl: nextImageUrl,
            isActive: true,
          },
          create: {
            brandId: brand.id,
            name: lead.model,
            slug: finalSlug,
            vehicleCategory: 'Motosiklet',
            bodyType: nextBodyType,
            segment: richMotoModel.segment,
            warrantyYears: richMotoModel.warrantyYears,
            warrantyKm: richMotoModel.warrantyKm,
            batteryWarrantyYears: richMotoModel.batteryWarrantyYears,
            batteryWarrantyKm: richMotoModel.batteryWarrantyKm,
            imageUrl: nextImageUrl,
            isActive: true,
          },
          select: {
            id: true,
            brandId: true,
            slug: true,
            name: true,
            vehicleCategory: true,
            bodyType: true,
            imageUrl: true,
            isActive: true,
          },
        });
        modelByBrandSlug.set(`${brand.id}|${finalSlug}`, created);
        modelId = created.id;
      } else {
        modelId = existingMoto.id;
        if (
          existingMoto.name !== lead.model ||
          existingMoto.bodyType !== nextBodyType ||
          existingMoto.imageUrl !== nextImageUrl ||
          !existingMoto.isActive
        ) {
          await prisma.model.update({
            where: { id: modelId },
            data: {
              name: lead.model,
              bodyType: nextBodyType,
              imageUrl: nextImageUrl,
              isActive: true,
            },
          });
          existingMoto.name = lead.model;
          existingMoto.bodyType = nextBodyType;
          existingMoto.imageUrl = nextImageUrl;
          existingMoto.isActive = true;
        }
      }

      activeModelIds.push(modelId);
      totalModels++;

      const trimByKey = trimsByModelId.get(modelId) ?? new Map();
      const activeTrimIdSet = new Set<string>();
      const seenTrimNames = new Set<string>();

      for (const r of recs) {
        const tName = (r.trim || 'Standart').trim();
        const key = tName.toLowerCase();
        if (seenTrimNames.has(key)) continue;
        seenTrimNames.add(key);

        const nextFuel = toFuel(r.fuel);
        const nextGear = toGear(r.gear);
        const richMt = estimateRichMotoTrimSpecs({
          brandSlug: payload.brand_slug,
          modelName: lead.model,
          trimName: tName,
          bodyType: nextBodyType,
          engine: r.engine,
          engineCc: r.engine_cc,
          powerHp: r.power_hp,
          fuel: nextFuel,
          gear: nextGear,
        });
        const finalHp = r.power_hp && r.power_hp > 0 ? r.power_hp : richMt.powerHp;
        const prev = trimByKey.get(key);
        let trimId: string;

        if (prev) {
          trimId = prev.id;
          // Diff-check: skip unconditional DB writes for unchanged trims
          if (
            prev.engine !== r.engine ||
            prev.engineCc !== r.engine_cc ||
            prev.powerHp !== finalHp ||
            prev.fuel !== nextFuel ||
            prev.gear !== nextGear ||
            !prev.isActive
          ) {
            await prisma.trim.update({
              where: { id: prev.id },
              data: {
                engine: r.engine,
                engineCc: r.engine_cc,
                powerHp: finalHp,
                fuel: nextFuel,
                gear: nextGear,
                torqueNm: richMt.torqueNm,
                topSpeedKmh: richMt.topSpeedKmh,
                fuelConsumption: richMt.fuelConsumption,
                seatHeightMm: richMt.seatHeightMm,
                wetWeightKg: richMt.wetWeightKg,
                tankVolumeL: richMt.tankVolumeL,
                wltpRangeKm: richMt.wltpRangeKm,
                batteryKwh: richMt.batteryKwh,
                emissionStd: richMt.emissionStd,
                gearboxLabel: richMt.gearboxLabel,
                drivetrain: richMt.drivetrain,
                highlights: richMt.highlights,
                isActive: true,
              },
            });
            updatedTrims++;
          }
        } else {
          const created = await prisma.trim.create({
            data: {
              modelId,
              name: tName,
              rawName: `${payload.brand} ${lead.model} ${tName}`,
              engine: r.engine,
              engineCc: r.engine_cc,
              powerHp: finalHp,
              fuel: nextFuel,
              gear: nextGear,
              torqueNm: richMt.torqueNm,
              topSpeedKmh: richMt.topSpeedKmh,
              fuelConsumption: richMt.fuelConsumption,
              seatHeightMm: richMt.seatHeightMm,
              wetWeightKg: richMt.wetWeightKg,
              tankVolumeL: richMt.tankVolumeL,
              wltpRangeKm: richMt.wltpRangeKm,
              batteryKwh: richMt.batteryKwh,
              emissionStd: richMt.emissionStd,
              gearboxLabel: richMt.gearboxLabel,
              drivetrain: richMt.drivetrain,
              highlights: richMt.highlights,
              isActive: true,
            },
            select: {
              id: true,
              modelId: true,
              name: true,
              engine: true,
              engineCc: true,
              powerHp: true,
              fuel: true,
              gear: true,
              isActive: true,
            },
          });
          trimByKey.set(key, created);
          trimsByModelId.set(modelId, trimByKey);
          trimId = created.id;
        }

        activeTrimIdSet.add(trimId);
        totalTrims++;

        const latest = latestPriceByTrimId.get(trimId);
        const prevAmt = latest?.amount ?? null;
        const prevCamp = latest?.campaignAmount ?? null;
        const nextCamp =
          r.campaign_price && r.campaign_price > 0 && r.campaign_price < r.list_price
            ? r.campaign_price
            : null;

        if (prevAmt !== r.list_price || prevCamp !== nextCamp) {
          // Quarantine both list & campaign single-day price anomalies
          if (!forceImport && prevAmt && prevAmt > 0) {
            const prevEff = prevCamp && prevCamp > 0 && prevCamp < prevAmt ? prevCamp : prevAmt;
            const nextEff = nextCamp ?? r.list_price;
            const listRatio = r.list_price / prevAmt;
            const effRatio = nextEff / prevEff;
            if (
              listRatio > MAX_SINGLE_DAY_JUMP ||
              listRatio < MIN_SINGLE_DAY_DROP ||
              effRatio > MAX_SINGLE_DAY_JUMP ||
              effRatio < MIN_SINGLE_DAY_DROP
            ) {
              const changePct = Math.round((effRatio - 1) * 100);
              quarantinedPrices.push({
                brand: payload.brand,
                model: lead.model,
                trim: tName,
                prevPrice: prevEff,
                incomingPrice: nextEff,
                changePct,
              });
              console.warn(
                `  [FİYAT KARANTİNA] ${payload.brand} ${lead.model} (${tName}): ${prevEff} -> ${nextEff} (%${changePct}) atlandı`
              );
              continue;
            }
          }

          pendingPrices.push({
            trimId,
            amount: r.list_price,
            campaignAmount: nextCamp,
            currency: CurrencyType.TRY,
            date: runTimestamp,
          });
          latestPriceByTrimId.set(trimId, { trimId, amount: r.list_price, campaignAmount: nextCamp });
          newPrices++;
        }
      }

      if (!dropShieldActive && activeTrimIdSet.size > 0) {
        for (const t of trimByKey.values()) {
          if (t.isActive && !activeTrimIdSet.has(t.id)) {
            staleTrimIdsToDeactivate.push(t.id);
          }
        }
      }
    }

    if (staleTrimIdsToDeactivate.length > 0) {
      await prisma.trim.updateMany({
        where: { id: { in: staleTrimIdsToDeactivate } },
        data: { isActive: false },
      });
    }

    if (!dropShieldActive && activeModelIds.length > 0) {
      const deactivated = await prisma.model.updateMany({
        where: {
          brandId: brand.id,
          vehicleCategory: 'Motosiklet',
          id: { notIn: activeModelIds },
          isActive: true,
        },
        data: { isActive: false },
      });
      deactivatedModels += deactivated.count;
      if (deactivated.count > 0) {
        await prisma.trim.updateMany({
          where: {
            model: {
              brandId: brand.id,
              vehicleCategory: 'Motosiklet',
              isActive: false,
            },
            isActive: true,
          },
          data: { isActive: false },
        });
      }
    }

    console.log(
      `  [DB] ${payload.brand.padEnd(12)} -> ${byModel.size} models, ${payload.records.length} trims synced${dropShieldActive ? ' [KALKAN]' : ''}`
    );
  }

  // Batch insert all new motorcycle prices in chunks of 250
  const CHUNK_SIZE = 250;
  for (let i = 0; i < pendingPrices.length; i += CHUNK_SIZE) {
    await prisma.price.createMany({ data: pendingPrices.slice(i, i + CHUNK_SIZE) });
  }

  // Evaluate active motorcycle PriceAlerts (with anti-spam one-shot target & upward baseline tracking)
  let alertsTriggered = 0;
  const motoAlerts = await prisma.priceAlert.findMany({
    where: {
      isActive: true,
      model: { isActive: true, vehicleCategory: 'Motosiklet', brand: { isActive: true } },
    },
    select: {
      id: true,
      userId: true,
      modelId: true,
      targetPrice: true,
      baselinePrice: true,
      triggeredAt: true,
      model: {
        select: {
          name: true,
          slug: true,
          brand: { select: { name: true, slug: true } },
          trims: {
            where: { isActive: true },
            select: {
              prices: {
                orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
                take: 1,
                select: { amount: true, campaignAmount: true },
              },
            },
          },
        },
      },
    },
  });

  const tlFmt = new Intl.NumberFormat('tr-TR', {
    style: 'currency',
    currency: 'TRY',
    maximumFractionDigits: 0,
  });

  for (const alert of motoAlerts) {
    const vals = alert.model.trims
      .map((t) => {
        const p = t.prices[0];
        if (!p) return 0;
        return p.campaignAmount && p.campaignAmount < p.amount ? p.campaignAmount : p.amount;
      })
      .filter((v) => v > 0);
    if (vals.length === 0) continue;

    const currentMin = Math.min(...vals);
    const alreadyTriggeredAtPrice =
      alert.triggeredAt !== null && alert.baselinePrice > 0 && currentMin >= alert.baselinePrice;
    const hitTarget =
      alert.targetPrice !== null && currentMin <= alert.targetPrice && !alreadyTriggeredAtPrice;
    const droppedBelowBaseline = alert.baselinePrice > 0 && currentMin < alert.baselinePrice;

    if (hitTarget || droppedBelowBaseline) {
      const motoName = `${alert.model.brand.name} ${alert.model.name}`;
      const diff = Math.max(0, alert.baselinePrice - currentMin);
      await prisma.$transaction([
        prisma.notification.create({
          data: {
            userId: alert.userId,
            type: hitTarget ? 'target_hit' : 'price_drop',
            title: hitTarget ? `${motoName} hedef fiyatına ulaştı!` : `${motoName} fiyatı düştü!`,
            message: hitTarget
              ? `Yeni başlangıç fiyatı ${tlFmt.format(currentMin)} (hedef: ${tlFmt.format(alert.targetPrice!)}).`
              : `Başlangıç fiyatı ${tlFmt.format(diff)} düşerek ${tlFmt.format(currentMin)} oldu.`,
            href: `/motosiklet/${alert.model.brand.slug}/${alert.model.slug}`,
          },
        }),
        prisma.priceAlert.update({
          where: { id: alert.id },
          data: {
            baselinePrice: currentMin,
            triggeredAt: runTimestamp,
            ...(hitTarget ? { isActive: false } : {}),
          },
        }),
      ]);
      alertsTriggered++;
    } else if (alert.baselinePrice > 0 && currentMin > alert.baselinePrice) {
      await prisma.priceAlert.update({
        where: { id: alert.id },
        data: { baselinePrice: currentMin },
      });
    }
  }

  const summary = {
    finishedAt: new Date().toISOString(),
    totalBrandFiles: files.length,
    syncedBrands: totalBrands,
    totalModels,
    totalTrims,
    updatedTrims,
    newPrices,
    deactivatedModels,
    alertsTriggered,
    zeroBrands,
    shieldedBrands,
    quarantinedPrices,
  };

  try {
    fs.mkdirSync(path.dirname(summaryFile), { recursive: true });
    const tmp = `${summaryFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(summary, null, 2), 'utf-8');
    fs.renameSync(tmp, summaryFile);
  } catch (err) {
    console.warn('[WARN] Özet dosyası yazılamadı:', err);
  }

  console.log(
    `\n=== IMPORT DONE: ${totalBrands}/${files.length} brands | ${totalModels} motorcycle models | ${totalTrims} trims (${updatedTrims} updated) | ${newPrices} price entries | ${alertsTriggered} alerts | ${shieldedBrands.length} shielded | ${quarantinedPrices.length} quarantined prices ===`
  );
}

main()
  .catch((err) => {
    console.error('IMPORT ERROR:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

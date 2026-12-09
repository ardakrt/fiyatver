import { CurrencyType, PrismaClient } from '@prisma/client';
import {
  estimateRichModelSpecs,
  estimateRichTrimSpecs,
} from '../src/lib/auto-rich-specs';
import {
  estimateRichMotoModelSpecs,
  estimateRichMotoTrimSpecs,
} from '../src/lib/moto-rich-specs';
import {
  estimateTrimEngineeringSpecs,
  inferBodyTypeAndTrunk,
  inferOptionCategory,
  inferVehicleCategory,
} from '../src/lib/vehicle-specs';

const prisma = new PrismaClient();

interface SeedOption {
  name: string;
  category: string;
  price: number;
}

const EXACT_MODEL_OPTIONS: Record<string, SeedOption[]> = {
  'togg/t10x': [
    { name: 'Panoramik Cam Tavan', category: 'Tavan & Dış Tasarım', price: 50_000 },
    { name: 'Meridyen Premium Ses Sistemi', category: 'Teknoloji & Ses', price: 50_000 },
    { name: '22 kW AC Şarj Kapasitesi', category: 'Şarj & Enerji', price: 30_000 },
    { name: 'Kış Paketi (Isıtmalı Ön Cam & Arka Koltuk)', category: 'Konfor & Kış', price: 25_000 },
    { name: 'Akıllı Destek Paketi (Yoğun Trafik Pilotu)', category: 'Sürüş & Güvenlik', price: 30_000 },
    { name: 'Krem Sentetik Deri Koltuk Paketi', category: 'Konfor & Kış', price: 20_000 },
  ],
  'togg/t10f': [
    { name: 'Panoramik Cam Tavan', category: 'Tavan & Dış Tasarım', price: 50_000 },
    { name: 'Meridyen Premium Ses Sistemi', category: 'Teknoloji & Ses', price: 50_000 },
    { name: '22 kW AC Şarj Kapasitesi', category: 'Şarj & Enerji', price: 30_000 },
    { name: 'Kış Paketi', category: 'Konfor & Kış', price: 25_000 },
    { name: 'Akıllı Destek Paketi', category: 'Sürüş & Güvenlik', price: 30_000 },
  ],
  'tesla/model-y': [
    { name: 'Quicksilver / Ultra Red Özel Boya', category: 'Renk & Gövde', price: 58_000 },
    { name: 'Siyah & Beyaz Premium İç Mekan', category: 'Konfor & Kış', price: 42_500 },
    { name: '20" Induction / Helix Jant Seti', category: 'Tavan & Dış Tasarım', price: 68_000 },
    { name: 'Geliştirilmiş Otopilot (EAP)', category: 'Sürüş & Güvenlik', price: 115_630 },
    { name: 'Çeki Demiri Paketi (1.600 kg)', category: 'Tavan & Dış Tasarım', price: 42_000 },
  ],
};

function getBrandDefaultOptions(
  brandSlug: string,
  isElectric: boolean,
  isCommercial: boolean,
  minPrice: number
): SeedOption[] {
  if (isCommercial) {
    return [
      { name: 'Metalik Gövde Rengi', category: 'Renk & Gövde', price: 16_500 },
      { name: 'Geri Görüş Kamerası & Park Paketi', category: 'Sürüş & Güvenlik', price: 24_000 },
      { name: 'Kış & Sürücü Konfor Paketi', category: 'Konfor & Kış', price: 28_500 },
      ...(isElectric
        ? [{ name: '11 kW 3 Fazlı Hızlı AC Şarj Ünitesi', category: 'Şarj & Enerji', price: 29_000 }]
        : [{ name: 'Çeki Demiri & Yük Bölümü Koruma Paketi', category: 'Tavan & Dış Tasarım', price: 32_000 }]),
    ];
  }

  const isPremium = ['bmw', 'mercedes-benz', 'audi', 'porsche', 'volvo', 'land-rover', 'lexus', 'ds-automobiles', 'mini', 'alfa-romeo'].includes(
    brandSlug
  );

  if (isPremium || minPrice >= 3_400_000) {
    return [
      { name: 'Metalik / Özel Tasarım Dış Renk', category: 'Renk & Gövde', price: 48_000 },
      { name: 'Elektrikli Panoramik Cam Tavan', category: 'Tavan & Dış Tasarım', price: 92_000 },
      { name: 'Premium Surround Ses Sistemi (Harman Kardon / Bose)', category: 'Teknoloji & Ses', price: 64_000 },
      { name: 'Sürüş Asistanı Pro & Matrix LED Paketi', category: 'Sürüş & Güvenlik', price: 110_000 },
      ...(isElectric
        ? [{ name: '22 kW AC Yerleşik Şarj & Isı Pompası', category: 'Şarj & Enerji', price: 56_000 }]
        : [{ name: 'Kış & Havalandırmalı Deri Koltuk Paketi', category: 'Konfor & Kış', price: 74_000 }]),
    ];
  }

  return [
    { name: 'Metalik / Sedefli Gövde Rengi', category: 'Renk & Gövde', price: 19_500 },
    { name: 'Çift Renk (Bi-Tone) Tavan Kombinasyonu', category: 'Renk & Gövde', price: 24_000 },
    { name: 'Panoramik Açılır Cam Tavan', category: 'Tavan & Dış Tasarım', price: 52_000 },
    { name: 'Teknoloji & 360° Kamera Sürüş Paketi', category: 'Sürüş & Güvenlik', price: 44_000 },
    ...(isElectric
      ? [{ name: 'Isı Pompası & 22 kW AC Şarj Paketi', category: 'Şarj & Enerji', price: 36_000 }]
      : [{ name: 'Kış Paketi (Isıtmalı Koltuk & Direksiyon)', category: 'Konfor & Kış', price: 27_500 }]),
  ];
}

async function main() {
  console.log('🔧 Katalog teknik özellik, hafif ticari ve opsiyon zenginleştirmesi başlıyor...');

  const models = await prisma.model.findMany({
    where: {
      isActive: true,
      vehicleCategory: { not: 'Motosiklet' },
      brand: { isActive: true },
    },
    select: {
      id: true,
      name: true,
      slug: true,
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
      brand: { select: { slug: true, name: true } },
      options: { where: { isActive: true }, select: { id: true, name: true, category: true } },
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
            take: 1,
            select: { amount: true, campaignAmount: true },
          },
        },
      },
    },
  });

  let updatedModels = 0;
  let updatedTrims = 0;
  let createdOptions = 0;
  let commercialCount = 0;
  const now = new Date();

  for (const m of models) {
    const category = inferVehicleCategory(m.brand.slug, m.slug, m.name, m.vehicleCategory);
    if (category === 'Ticari') commercialCount++;

    const { bodyType, trunkVolumeL } = inferBodyTypeAndTrunk(
      m.brand.slug,
      m.slug,
      m.name,
      category
    );

    const richModel = estimateRichModelSpecs({
      brandSlug: m.brand.slug,
      modelSlug: m.slug,
      bodyType,
      vehicleCategory: category,
      fuels: m.trims.map((t) => t.fuel),
    });

    if (
      m.vehicleCategory !== category ||
      m.bodyType !== bodyType ||
      m.trunkVolumeL !== trunkVolumeL ||
      m.segment !== richModel.segment ||
      m.seats !== richModel.seats ||
      m.warrantyYears !== richModel.warrantyYears ||
      m.warrantyKm !== richModel.warrantyKm ||
      m.batteryWarrantyYears !== richModel.batteryWarrantyYears ||
      m.batteryWarrantyKm !== richModel.batteryWarrantyKm ||
      m.euroNcapStars !== richModel.euroNcapStars ||
      m.lengthMm !== richModel.lengthMm ||
      m.widthMm !== richModel.widthMm ||
      m.wheelbaseMm !== richModel.wheelbaseMm ||
      m.groundClearanceMm !== richModel.groundClearanceMm
    ) {
      await prisma.model.update({
        where: { id: m.id },
        data: {
          vehicleCategory: category,
          bodyType,
          trunkVolumeL,
          segment: richModel.segment,
          seats: richModel.seats,
          warrantyYears: richModel.warrantyYears,
          warrantyKm: richModel.warrantyKm,
          batteryWarrantyYears: richModel.batteryWarrantyYears,
          batteryWarrantyKm: richModel.batteryWarrantyKm,
          euroNcapStars: richModel.euroNcapStars,
          lengthMm: richModel.lengthMm,
          widthMm: richModel.widthMm,
          wheelbaseMm: richModel.wheelbaseMm,
          groundClearanceMm: richModel.groundClearanceMm,
        },
      });
      updatedModels++;
    }

    let minModelPrice = Infinity;
    let hasElectric = false;

    for (const t of m.trims) {
      if (t.fuel === 'Elektrik') hasElectric = true;
      const p = t.prices[0];
      if (p) {
        const eff = p.campaignAmount && p.campaignAmount < p.amount ? p.campaignAmount : p.amount;
        if (eff > 0 && eff < minModelPrice) minModelPrice = eff;
      }

      const specs = estimateTrimEngineeringSpecs({
        brandSlug: m.brand.slug,
        modelSlug: m.slug,
        trimName: t.name,
        rawName: t.rawName,
        engine: t.engine,
        fuel: t.fuel,
        bodyType,
        vehicleCategory: category,
        existingPowerHp: t.powerHp,
      });

      const richTrim = estimateRichTrimSpecs({
        brandSlug: m.brand.slug,
        modelSlug: m.slug,
        trimName: t.name,
        rawName: t.rawName,
        engine: t.engine,
        fuel: t.fuel,
        gear: t.gear,
        powerHp: specs.powerHp,
        dcChargeKw: specs.dcChargeKw,
        vehicleCategory: category,
      });

      const highlightsChanged =
        t.highlights.length !== richTrim.highlights.length ||
        t.highlights.some((h, i) => h !== richTrim.highlights[i]);

      if (
        t.powerHp !== specs.powerHp ||
        t.wltpRangeKm !== specs.wltpRangeKm ||
        t.batteryKwh !== specs.batteryKwh ||
        t.dcChargeKw !== specs.dcChargeKw ||
        t.fuelConsumption !== specs.fuelConsumption ||
        t.acceleration0to100 !== specs.acceleration0to100 ||
        t.torqueNm !== richTrim.torqueNm ||
        t.topSpeedKmh !== richTrim.topSpeedKmh ||
        t.drivetrain !== richTrim.drivetrain ||
        t.gearboxLabel !== richTrim.gearboxLabel ||
        t.dcChargeTimeMin !== richTrim.dcChargeTimeMin ||
        t.acChargeKw !== richTrim.acChargeKw ||
        highlightsChanged
      ) {
        await prisma.trim.update({
          where: { id: t.id },
          data: {
            powerHp: specs.powerHp,
            wltpRangeKm: specs.wltpRangeKm,
            batteryKwh: specs.batteryKwh,
            dcChargeKw: specs.dcChargeKw,
            fuelConsumption: specs.fuelConsumption,
            acceleration0to100: specs.acceleration0to100,
            torqueNm: richTrim.torqueNm,
            topSpeedKmh: richTrim.topSpeedKmh,
            drivetrain: richTrim.drivetrain,
            gearboxLabel: richTrim.gearboxLabel,
            dcChargeTimeMin: richTrim.dcChargeTimeMin,
            acChargeKw: richTrim.acChargeKw,
            highlights: richTrim.highlights,
          },
        });
        updatedTrims++;
      }
    }

    // Backfill category on scraped options if missing
    for (const existingOpt of m.options) {
      if (!existingOpt.category) {
        await prisma.option.update({
          where: { id: existingOpt.id },
          data: { category: inferOptionCategory(existingOpt.name) },
        });
      }
    }

    // Populate curated distributor options for models that had fewer than 2 scraped options
    if (m.options.length < 2 && m.trims.length > 0) {
      const modelKey = `${m.brand.slug}/${m.slug}`.toLowerCase();
      const seeds =
        EXACT_MODEL_OPTIONS[modelKey] ??
        getBrandDefaultOptions(
          m.brand.slug,
          hasElectric,
          category === 'Ticari',
          Number.isFinite(minModelPrice) ? minModelPrice : 1_800_000
        );

      const existingNames = new Set(m.options.map((o) => o.name.toLowerCase()));
      for (const seed of seeds) {
        if (existingNames.has(seed.name.toLowerCase())) continue;
        const opt = await prisma.option.upsert({
          where: { modelId_name: { modelId: m.id, name: seed.name } },
          create: {
            modelId: m.id,
            name: seed.name,
            category: seed.category,
            price: seed.price,
            currency: CurrencyType.TRY,
            date: now,
            isActive: true,
          },
          update: {
            category: seed.category,
            price: seed.price,
            isActive: true,
          },
        });
        await prisma.optionPrice.create({
          data: {
            optionId: opt.id,
            amount: seed.price,
            currency: CurrencyType.TRY,
            date: now,
          },
        });
        createdOptions++;
      }
    }
  }

  console.log(
    `✅ Otomobil/Ticari zenginleştirme: ${updatedModels} model (${commercialCount} hafif ticari), ${updatedTrims} donanım teknik verisi, ${createdOptions} yeni opsiyon paketi işlendi.`
  );

  // Motosiklet kataloğunu zenginleştir
  const motoModels = await prisma.model.findMany({
    where: {
      isActive: true,
      vehicleCategory: 'Motosiklet',
      brand: { isActive: true },
    },
    select: {
      id: true,
      name: true,
      bodyType: true,
      segment: true,
      warrantyYears: true,
      warrantyKm: true,
      batteryWarrantyYears: true,
      batteryWarrantyKm: true,
      brand: { select: { slug: true } },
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
        },
      },
    },
  });

  let updatedMotoModels = 0;
  let updatedMotoTrims = 0;

  for (const mm of motoModels) {
    const leadCc = mm.trims[0]?.engineCc ?? null;
    const richMotoModel = estimateRichMotoModelSpecs({
      brandSlug: mm.brand.slug,
      bodyType: mm.bodyType,
      engineCc: leadCc,
      fuels: mm.trims.map((t) => t.fuel),
    });

    if (
      mm.segment !== richMotoModel.segment ||
      mm.warrantyYears !== richMotoModel.warrantyYears ||
      mm.warrantyKm !== richMotoModel.warrantyKm ||
      mm.batteryWarrantyYears !== richMotoModel.batteryWarrantyYears ||
      mm.batteryWarrantyKm !== richMotoModel.batteryWarrantyKm
    ) {
      await prisma.model.update({
        where: { id: mm.id },
        data: {
          segment: richMotoModel.segment,
          warrantyYears: richMotoModel.warrantyYears,
          warrantyKm: richMotoModel.warrantyKm,
          batteryWarrantyYears: richMotoModel.batteryWarrantyYears,
          batteryWarrantyKm: richMotoModel.batteryWarrantyKm,
        },
      });
      updatedMotoModels++;
    }

    for (const mt of mm.trims) {
      const richMt = estimateRichMotoTrimSpecs({
        brandSlug: mm.brand.slug,
        modelName: mm.name,
        trimName: mt.name,
        bodyType: mm.bodyType,
        engine: mt.engine,
        engineCc: mt.engineCc,
        powerHp: mt.powerHp,
        fuel: mt.fuel,
        gear: mt.gear,
      });

      const hlChanged =
        mt.highlights.length !== richMt.highlights.length ||
        mt.highlights.some((h, i) => h !== richMt.highlights[i]);

      if (
        mt.powerHp !== richMt.powerHp ||
        mt.torqueNm !== richMt.torqueNm ||
        mt.topSpeedKmh !== richMt.topSpeedKmh ||
        mt.fuelConsumption !== richMt.fuelConsumption ||
        mt.seatHeightMm !== richMt.seatHeightMm ||
        mt.wetWeightKg !== richMt.wetWeightKg ||
        mt.tankVolumeL !== richMt.tankVolumeL ||
        mt.wltpRangeKm !== richMt.wltpRangeKm ||
        mt.batteryKwh !== richMt.batteryKwh ||
        mt.emissionStd !== richMt.emissionStd ||
        mt.gearboxLabel !== richMt.gearboxLabel ||
        mt.drivetrain !== richMt.drivetrain ||
        hlChanged
      ) {
        await prisma.trim.update({
          where: { id: mt.id },
          data: {
            powerHp: mt.powerHp && mt.powerHp > 0 ? mt.powerHp : richMt.powerHp,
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
          },
        });
        updatedMotoTrims++;
      }
    }
  }

  console.log(
    `✅ Motosiklet zenginleştirme: ${updatedMotoModels}/${motoModels.length} model, ${updatedMotoTrims} versiyon işlendi.`
  );
}

main()
  .catch((err) => {
    console.error('Zenginleştirme hatası:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

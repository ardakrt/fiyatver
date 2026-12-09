import type { BodyType, FuelType, GearType } from '@prisma/client';

export interface MotoBrandWarranty {
  years: number;
  km: number;
  batteryYears: number | null;
  batteryKm: number | null;
  label: string;
}

const MOTO_WARRANTY_TABLE: Record<string, { years: number; km: number }> = {
  honda: { years: 2, km: 0 },
  yamaha: { years: 2, km: 0 },
  suzuki: { years: 2, km: 0 },
  aprilia: { years: 2, km: 0 },
  vespa: { years: 2, km: 0 },
  'moto-guzzi': { years: 2, km: 0 },
  piaggio: { years: 2, km: 0 },
  ktm: { years: 2, km: 0 },
  husqvarna: { years: 2, km: 0 },
  gasgas: { years: 2, km: 0 },
  bajaj: { years: 2, km: 30_000 },
  kanuni: { years: 2, km: 30_000 },
  cfmoto: { years: 2, km: 30_000 },
  mondial: { years: 2, km: 30_000 },
  rks: { years: 2, km: 30_000 },
  kuba: { years: 2, km: 30_000 },
  benelli: { years: 2, km: 30_000 },
  sym: { years: 2, km: 30_000 },
  hero: { years: 2, km: 30_000 },
  voge: { years: 2, km: 30_000 },
  bmw: { years: 3, km: 0 },
  ducati: { years: 2, km: 0 },
  kawasaki: { years: 2, km: 0 },
  triumph: { years: 2, km: 0 },
  kymco: { years: 2, km: 30_000 },
};

export function getMotoBrandWarranty(brandSlug: string, hasElectric = false): MotoBrandWarranty {
  const clean = brandSlug.toLowerCase().trim();
  const base = MOTO_WARRANTY_TABLE[clean] ?? { years: 2, km: 30_000 };
  const label =
    base.km > 0
      ? `${base.years} yıl / ${base.km.toLocaleString('tr-TR')} km`
      : `${base.years} yıl · Sınırsız km`;

  return {
    years: base.years,
    km: base.km,
    batteryYears: hasElectric ? 3 : null,
    batteryKm: hasElectric ? 30_000 : null,
    label,
  };
}

export interface RichMotoModelSpecs {
  segment: string;
  warrantyYears: number;
  warrantyKm: number;
  batteryWarrantyYears: number | null;
  batteryWarrantyKm: number | null;
}

export interface RichMotoTrimSpecs {
  powerHp: number;
  torqueNm: number;
  topSpeedKmh: number;
  fuelConsumption: number;
  seatHeightMm: number;
  wetWeightKg: number;
  tankVolumeL: number;
  wltpRangeKm: number | null;
  batteryKwh: number | null;
  emissionStd: string;
  gearboxLabel: string;
  drivetrain: string;
  highlights: string[];
}

export function inferMotoSegment(
  bodyType: BodyType | string | null | undefined,
  engineCc: number | null | undefined,
  fuel: FuelType | string | null | undefined
): string {
  if (fuel === 'Elektrik') return 'Elektrikli Motosiklet';
  const cc = engineCc ?? 125;
  switch (bodyType) {
    case 'Scooter':
      return cc >= 250 ? 'Maxi Scooter' : 'Şehir İçi Scooter';
    case 'Moped':
      return 'Moped / Cub';
    case 'Supersport':
      return cc >= 600 ? 'Süpersport' : 'Hafif Sport';
    case 'Enduro':
      return cc >= 650 ? 'Adventure Touring' : 'Dual Sport / Enduro';
    case 'Touring':
      return 'Sport / Grand Touring';
    case 'Cruiser':
      return cc >= 650 ? 'Ağır Cruiser' : 'Cruiser / Bobber';
    case 'Cross':
      return 'Motocross / Off-Road';
    case 'ATV':
      return 'ATV / Quad';
    case 'Naked':
      if (cc >= 750) return 'Hyper / Büyük Naked';
      if (cc >= 350) return 'Orta Sınıf Naked';
      return 'Giriş Sınıf Naked';
    default:
      return cc >= 200 ? 'Yol / Touring' : 'Şehir İçi Commuter';
  }
}

export function estimateRichMotoModelSpecs(params: {
  brandSlug: string;
  bodyType: BodyType | string | null | undefined;
  engineCc: number | null | undefined;
  fuels: Array<FuelType | string | null | undefined>;
}): RichMotoModelSpecs {
  const hasEv = params.fuels.some((f) => f === 'Elektrik');
  const warranty = getMotoBrandWarranty(params.brandSlug, hasEv);
  const segment = inferMotoSegment(params.bodyType, params.engineCc, hasEv ? 'Elektrik' : 'Benzin');
  return {
    segment,
    warrantyYears: warranty.years,
    warrantyKm: warranty.km,
    batteryWarrantyYears: warranty.batteryYears,
    batteryWarrantyKm: warranty.batteryKm,
  };
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function estimateRichMotoTrimSpecs(params: {
  brandSlug: string;
  modelName: string;
  trimName: string;
  bodyType: BodyType | string | null | undefined;
  engine: string | null | undefined;
  engineCc: number | null | undefined;
  powerHp: number | null | undefined;
  fuel: FuelType | string | null | undefined;
  gear: GearType | string | null | undefined;
}): RichMotoTrimSpecs {
  const body = String(params.bodyType ?? 'Commuter');
  const fuel = String(params.fuel ?? 'Benzin');
  const gear = String(params.gear ?? 'Manuel');
  const isEv = fuel === 'Elektrik';
  const cc = params.engineCc && params.engineCc > 0 ? params.engineCc : isEv ? 125 : 125;
  const fullText = `${params.modelName} ${params.trimName} ${params.engine ?? ''}`.toLowerCase();

  // Power HP fallback if missing
  let powerHp = params.powerHp && params.powerHp > 0 ? params.powerHp : 0;
  if (!powerHp) {
    if (isEv) {
      powerHp = cc <= 50 ? 4 : cc <= 125 ? 11 : 28;
    } else if (body === 'Supersport') {
      powerHp = cc >= 990 ? 195 : cc >= 600 ? 115 : cc >= 400 ? 47 : cc >= 250 ? 32 : 15;
    } else if (body === 'Scooter' || body === 'Moped') {
      powerHp = cc >= 500 ? 44 : cc >= 300 ? 27 : cc >= 200 ? 19 : cc >= 110 ? 11 : 4;
    } else if (body === 'Cruiser') {
      powerHp = Math.round(cc * 0.068);
    } else if (body === 'Enduro' || body === 'Touring') {
      powerHp = cc >= 1100 ? 135 : cc >= 800 ? 95 : cc >= 500 ? 52 : cc >= 250 ? 27 : 14;
    } else {
      powerHp = cc >= 900 ? 115 : cc >= 650 ? 74 : cc >= 400 ? 43 : cc >= 250 ? 26 : cc >= 110 ? 12 : 4;
    }
    powerHp = clamp(powerHp, 3, 220);
  }

  // Torque (Nm)
  let torqueNm: number;
  if (isEv) {
    torqueNm = clamp(Math.round(powerHp * 3.4), 25, 160);
  } else if (body === 'Cruiser') {
    torqueNm = clamp(Math.round(cc * 0.082), 10, 175);
  } else if (body === 'Enduro' || body === 'Touring') {
    torqueNm = clamp(Math.round(cc * 0.088), 11, 150);
  } else if (body === 'Supersport') {
    torqueNm = clamp(Math.round(cc * 0.095), 11, 130);
  } else if (body === 'Scooter' || body === 'Moped') {
    torqueNm = clamp(Math.round(cc * 0.082), 4, 58);
  } else {
    torqueNm = clamp(Math.round(cc * 0.085), 5, 135);
  }

  // Top Speed (km/h)
  let topSpeedKmh: number;
  if (isEv) {
    topSpeedKmh = cc <= 50 ? 45 : powerHp >= 25 ? 135 : 95;
  } else if (body === 'Moped' || cc <= 55) {
    topSpeedKmh = 68;
  } else if (body === 'Cross') {
    topSpeedKmh = 115;
  } else if (body === 'ATV') {
    topSpeedKmh = clamp(Math.round(58 + powerHp * 0.9), 65, 115);
  } else if (body === 'Supersport') {
    topSpeedKmh = clamp(Math.round(98 + Math.sqrt(powerHp) * 14.5), 120, 299);
  } else if (body === 'Scooter') {
    topSpeedKmh = clamp(Math.round(68 + Math.sqrt(powerHp) * 13.5), 88, 178);
  } else {
    topSpeedKmh = clamp(Math.round(76 + Math.sqrt(powerHp) * 13.5), 95, 255);
  }

  // Consumption (L/100km or kWh/100km for EV)
  let fuelConsumption: number;
  let batteryKwh: number | null = null;
  let wltpRangeKm: number | null = null;
  if (isEv) {
    fuelConsumption = cc <= 50 ? 3.2 : powerHp >= 20 ? 6.5 : 4.4;
    batteryKwh = cc <= 50 ? 2.1 : powerHp >= 20 ? 11.5 : 4.2;
    wltpRangeKm = Math.round((batteryKwh / fuelConsumption) * 100);
  } else if (cc <= 55) {
    fuelConsumption = 1.9;
  } else if (cc <= 155) {
    fuelConsumption = body === 'Scooter' ? 2.4 : 2.2;
  } else if (cc <= 350) {
    fuelConsumption = body === 'Scooter' ? 3.3 : 3.2;
  } else if (cc <= 650) {
    fuelConsumption = 4.3;
  } else if (cc <= 950) {
    fuelConsumption = 5.1;
  } else {
    fuelConsumption = 5.9;
  }

  // Seat Height (mm)
  let seatHeightMm = 795;
  if (body === 'Enduro' || body === 'Cross') seatHeightMm = cc >= 650 ? 855 : 880;
  else if (body === 'Supersport') seatHeightMm = cc >= 400 ? 825 : 795;
  else if (body === 'Cruiser') seatHeightMm = 705;
  else if (body === 'Scooter') seatHeightMm = cc >= 250 ? 785 : 770;
  else if (body === 'Moped') seatHeightMm = 760;
  else if (body === 'ATV') seatHeightMm = 865;
  else if (body === 'Naked') seatHeightMm = cc >= 600 ? 815 : 795;
  else if (body === 'Touring') seatHeightMm = 820;

  // Wet Weight (kg)
  let wetWeightKg: number;
  if (isEv) {
    wetWeightKg = cc <= 50 ? 78 : powerHp >= 20 ? 195 : 118;
  } else if (body === 'ATV') {
    wetWeightKg = cc >= 500 ? 365 : 235;
  } else if (body === 'Cross') {
    wetWeightKg = cc >= 350 ? 112 : 104;
  } else if (body === 'Moped') {
    wetWeightKg = 98;
  } else if (body === 'Scooter') {
    wetWeightKg = cc >= 450 ? 222 : cc >= 250 ? 182 : 124;
  } else if (body === 'Touring' || body === 'Cruiser') {
    wetWeightKg = cc >= 900 ? 252 : cc >= 500 ? 208 : 165;
  } else if (body === 'Enduro') {
    wetWeightKg = cc >= 900 ? 232 : cc >= 500 ? 198 : 154;
  } else {
    wetWeightKg = cc >= 900 ? 208 : cc >= 500 ? 188 : cc >= 250 ? 162 : 138;
  }

  // Tank Volume (L)
  let tankVolumeL = 0;
  if (!isEv) {
    if (body === 'Moped' || cc <= 55) tankVolumeL = 4.5;
    else if (body === 'Scooter') tankVolumeL = cc >= 250 ? 12.5 : 7.2;
    else if (body === 'Cross') tankVolumeL = 7.5;
    else if (body === 'Enduro' || body === 'Touring') tankVolumeL = cc >= 650 ? 20 : 15;
    else if (body === 'Cruiser') tankVolumeL = 14.5;
    else tankVolumeL = cc >= 600 ? 16 : cc >= 250 ? 13.5 : 11.5;
  }

  // Emission standard
  const emissionStd = isEv ? 'Sıfır Emisyon' : 'Euro 5+';

  // Gearbox label
  const hasDct = /\bdct\b/.test(fullText);
  const hasQuickshifter = /quickshifter|\bqs\b|\bsp\b|\brr\b|\bfactory\b/i.test(fullText) || (cc >= 650 && (body === 'Supersport' || body === 'Naked' || body === 'Enduro'));
  let gearboxLabel: string;
  if (isEv) {
    gearboxLabel = 'Doğrudan Tahrik (Otomatik)';
  } else if (hasDct) {
    gearboxLabel = '6 İleri DCT Çift Kavrama';
  } else if (body === 'Scooter' || gear === 'Otomatik') {
    gearboxLabel = body === 'Moped' ? '4 İleri Yarı Otomatik' : 'CVT Otomatik Varyatör';
  } else {
    const speeds = cc <= 115 ? 4 : cc <= 155 ? 5 : 6;
    gearboxLabel = hasQuickshifter
      ? `${speeds} İleri · Çift Yönlü Quickshifter`
      : cc >= 300
        ? `${speeds} İleri · Kaydırmalı Kavrama`
        : `${speeds} İleri Sıralı Şanzıman`;
  }

  // Drivetrain
  let drivetrain = 'Zincir Aktarma';
  if (isEv && cc <= 125) drivetrain = 'Arka Teker Hub Motor';
  else if (body === 'Scooter' || body === 'ATV') drivetrain = 'V-Kayış Varyatör';
  else if (/gold wing|\bgs\b|\br\s?1300|\br\s?1250|v85|stelvio|fjr/i.test(fullText)) drivetrain = 'Şaft Aktarma';
  else if (body === 'Cruiser' && cc >= 700) drivetrain = 'Dişli Kayış / Şaft';

  // Rich Highlights (up to 4 bullets matching motorcycle segment & specs)
  const highlights: string[] = [];
  if (isEv) {
    highlights.push('Ev tipi prizden taşınabilir şarj adaptörü');
    highlights.push('Rejeneratif frenleme & sessiz şehir içi sürüş');
    highlights.push('Dijital gösterge paneli & geri vites modu');
  } else {
    if (cc >= 600 && (body === 'Supersport' || body === 'Enduro' || body === 'Touring')) {
      highlights.push('Viraj ABS (Cornering) & çekiş kontrolü (TCS)');
    } else if (cc >= 125) {
      highlights.push('Çift kanallı ABS & kombini güvenli frenleme');
    } else {
      highlights.push('CBS kombine fren sistemi & hafif şasi');
    }

    if (cc >= 400 || /tft|tech\s?max|dx|adv|gt\b|trophy/i.test(fullText)) {
      highlights.push('Full LED aydınlatma & renkli TFT akıllı ekran');
    } else {
      highlights.push('LED ön far & dijital LCD yol bilgisayarı');
    }

    if (body === 'Scooter' && cc >= 125) {
      highlights.push('Anahtarsız çalıştırma (Keyless) & sele altı bagaj');
    } else if (body === 'Enduro' || body === 'Touring') {
      highlights.push('Uzun stroklu süspansiyon & yüksek rüzgarlık');
    } else if (body === 'Supersport') {
      highlights.push('Ters (USD) ön çatal & aerodinamik grenaj');
    } else if (body === 'Cruiser') {
      highlights.push('Alçak sele ergonomisi & klasik v-silindir duruşu');
    } else {
      highlights.push('Ekonomik yakıt enjeksiyonu & şehir içi kıvraklık');
    }

    if (hasDct) {
      highlights.push('Otomatik ve kulakçıklı manuel DCT vites seçeneği');
    } else if (cc >= 650) {
      highlights.push('Çoklu sürüş modları & cruise control (hız sabitleme)');
    } else {
      highlights.push(`${gearboxLabel}`);
    }
  }

  return {
    powerHp,
    torqueNm,
    topSpeedKmh,
    fuelConsumption,
    seatHeightMm,
    wetWeightKg,
    tankVolumeL,
    wltpRangeKm,
    batteryKwh,
    emissionStd,
    gearboxLabel,
    drivetrain,
    highlights: highlights.slice(0, 4),
  };
}

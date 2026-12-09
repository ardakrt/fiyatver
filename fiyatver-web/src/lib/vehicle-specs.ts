import type { BodyType, FuelType, VehicleCategory } from '@prisma/client';

export const BODY_TYPE_LABELS: Record<BodyType, string> = {
  SUV: 'SUV',
  Sedan: 'Sedan',
  Hatchback: 'Hatchback',
  Crossover: 'Crossover',
  StationWagon: 'Station Wagon',
  Coupe: 'Coupé',
  Cabrio: 'Cabrio',
  MPV: 'MPV / Yolcu Van',
  Pickup: 'Pick-Up',
  Panelvan: 'Panelvan / Cargo',
  Combi: 'Combi / Camlı Van',
  Scooter: 'Scooter',
  Naked: 'Naked',
  Supersport: 'Supersport',
  Touring: 'Touring / Adventure',
  Enduro: 'Enduro / Dual-Sport',
  Cruiser: 'Cruiser / Chopper',
  Commuter: 'Commuter / Klasik',
  ATV: 'ATV / UTV',
  Cross: 'Cross / Motokros',
  Moped: 'Moped / Cub',
};

export const VEHICLE_CATEGORY_LABELS: Record<VehicleCategory, string> = {
  Binek: 'Binek',
  Ticari: 'Hafif Ticari',
  Motosiklet: 'Motosiklet',
};

export type MotoLicenseClass = 'B' | 'A1' | 'A2' | 'A';

export const MOTO_LICENSE_META: Record<
  MotoLicenseClass,
  { code: MotoLicenseClass; label: string; desc: string }
> = {
  B: { code: 'B', label: 'B Ehliyet (50cc)', desc: 'Otomobil ehliyetiyle sürülebilir (≤50cc)' },
  A1: { code: 'A1', label: 'A1 (≤125cc)', desc: '16+ yaş · 125cc ve ≤11 kW (15 BG)' },
  A2: { code: 'A2', label: 'A2 (≤35 kW)', desc: '18+ yaş · 47 BG’ye kadar orta sınıf' },
  A: { code: 'A', label: 'A (Sınırsız)', desc: '35 kW (47 BG) üzeri yüksek performans' },
};

export function inferMotoLicenseClass(params: {
  engineCc?: number | null;
  powerHp?: number | null;
  fuel?: string | null;
  modelName?: string | null;
}): MotoLicenseClass {
  const cc = params.engineCc ?? 0;
  const hp = params.powerHp ?? 0;
  const name = (params.modelName ?? '').toLowerCase();

  if (params.fuel === 'Elektrik') {
    if (hp > 0 && hp <= 6) return 'B';
    if (hp > 0 && hp <= 15) return 'A1';
    if (hp > 0 && hp <= 47) return 'A2';
    if (hp > 47) return 'A';
    return 'A1';
  }

  if (cc > 0 && cc <= 50) return 'B';
  if (cc === 0 && /50|50cc|50\s*i/.test(name)) return 'B';
  if ((cc > 50 && cc <= 125) && (hp === 0 || hp <= 15)) return 'A1';
  if (hp > 0 && hp <= 47) return 'A2';
  if (hp > 47) return 'A';
  if (cc > 125 && cc <= 500) return 'A2';
  if (cc > 500) return 'A';
  return 'A2';
}

const COMMERCIAL_SLUG_PATTERNS = [
  /(?:^|-)(?:doblo|fiorino|scudo|ducato|pratico)(?:-|$)/,
  /(?:^|-)(?:tourneo|transit|ranger)(?:-|$)/,
  /(?:^|-)(?:kangoo|express|trafic|master)(?:-|$)/,
  /(?:^|-)(?:caddy|transporter|caravelle|amarok|crafter)(?:-|$)/,
  /(?:^|-)(?:rifter|e-rifter|partner|expert|traveller|boxer)(?:-|$)/,
  /(?:^|-)(?:berlingo|e-berlingo|jumpy|jumper|spacetourer)(?:-|$)/,
  /(?:^|-)(?:combo|vivaro|movano|zafira)(?:-|$)/,
  /(?:^|-)(?:proace|hilux)(?:-|$)/,
  /(?:^|-)(?:d-max|musso|edeliver|e-deliver|deliver|t90)(?:-|$)/,
  /(?:^|-)(?:sprinter|vito|citan|staria|h-100|townstar|l200|tasman)(?:-|$)/,
];

export function inferVehicleCategory(
  brandSlug: string,
  modelSlug: string,
  modelName: string,
  explicit?: string | null
): VehicleCategory {
  if (explicit === 'Motosiklet') return 'Motosiklet';
  if (explicit === 'Ticari') return 'Ticari';
  const s = `${brandSlug}/${modelSlug}`.toLowerCase();
  const n = modelName.toLowerCase();

  if (
    n.includes('panelvan') ||
    n.includes('kamyonet') ||
    n.includes('cargo') ||
    n.includes('van') ||
    n.includes('combi') ||
    n.includes('minibüs') ||
    n.includes('minibus') ||
    n.includes('şasi') ||
    n.includes('sasi')
  ) {
    return 'Ticari';
  }

  if (brandSlug === 'isuzu') return 'Ticari';
  if (brandSlug === 'maxus' && !modelSlug.includes('mifa')) return 'Ticari';

  for (const rx of COMMERCIAL_SLUG_PATTERNS) {
    if (rx.test(modelSlug) || rx.test(s)) {
      return 'Ticari';
    }
  }

  return 'Binek';
}

interface ModelSpecSeed {
  bodyType: BodyType;
  trunkVolumeL?: number;
}

const EXACT_MODEL_SPECS: Record<string, ModelSpecSeed> = {
  // Togg
  'togg/t10x': { bodyType: 'SUV', trunkVolumeL: 441 },
  'togg/t10f': { bodyType: 'Sedan', trunkVolumeL: 505 },
  // Tesla
  'tesla/model-y': { bodyType: 'SUV', trunkVolumeL: 854 },
  'tesla/model-3': { bodyType: 'Sedan', trunkVolumeL: 594 },
  // BYD
  'byd/atto-2': { bodyType: 'SUV', trunkVolumeL: 400 },
  'byd/atto-3': { bodyType: 'SUV', trunkVolumeL: 440 },
  'byd/dolphin': { bodyType: 'Hatchback', trunkVolumeL: 345 },
  'byd/seal': { bodyType: 'Sedan', trunkVolumeL: 400 },
  'byd/seal-u': { bodyType: 'SUV', trunkVolumeL: 425 },
  'byd/seal-u-dm-i': { bodyType: 'SUV', trunkVolumeL: 425 },
  'byd/seal-u-ev': { bodyType: 'SUV', trunkVolumeL: 425 },
  'byd/han': { bodyType: 'Sedan', trunkVolumeL: 410 },
  'byd/tang': { bodyType: 'SUV', trunkVolumeL: 940 },
  // Chery / Jaecoo / Omoda
  'chery/tiggo-7': { bodyType: 'SUV', trunkVolumeL: 475 },
  'chery/tiggo-7-pro': { bodyType: 'SUV', trunkVolumeL: 475 },
  'chery/tiggo-7-pro-max': { bodyType: 'SUV', trunkVolumeL: 475 },
  'chery/tiggo-8': { bodyType: 'SUV', trunkVolumeL: 889 },
  'chery/tiggo-8-pro': { bodyType: 'SUV', trunkVolumeL: 889 },
  'chery/tiggo-8-pro-max': { bodyType: 'SUV', trunkVolumeL: 889 },
  'chery/omoda-5': { bodyType: 'Crossover', trunkVolumeL: 378 },
  'chery/omoda-5-pro': { bodyType: 'Crossover', trunkVolumeL: 378 },
  'jaecoo/j7': { bodyType: 'SUV', trunkVolumeL: 424 },
  'jaecoo/7': { bodyType: 'SUV', trunkVolumeL: 424 },
  'omoda/5': { bodyType: 'Crossover', trunkVolumeL: 378 },
  'omoda/omoda-5': { bodyType: 'Crossover', trunkVolumeL: 378 },
  // Fiat
  'fiat/egea-sedan': { bodyType: 'Sedan', trunkVolumeL: 520 },
  'fiat/egea-cross': { bodyType: 'Crossover', trunkVolumeL: 440 },
  'fiat/500e': { bodyType: 'Hatchback', trunkVolumeL: 185 },
  'fiat/600': { bodyType: 'Crossover', trunkVolumeL: 385 },
  'fiat/600e': { bodyType: 'Crossover', trunkVolumeL: 360 },
  'fiat/panda': { bodyType: 'Hatchback', trunkVolumeL: 225 },
  'fiat/grande-panda': { bodyType: 'Crossover', trunkVolumeL: 361 },
  'fiat/topolino': { bodyType: 'Hatchback', trunkVolumeL: 63 },
  'fiat/ulysse': { bodyType: 'MPV', trunkVolumeL: 989 },
  // Renault
  'renault/clio': { bodyType: 'Hatchback', trunkVolumeL: 391 },
  'renault/megane-sedan': { bodyType: 'Sedan', trunkVolumeL: 550 },
  'renault/megane-e-tech': { bodyType: 'Crossover', trunkVolumeL: 440 },
  'renault/captur': { bodyType: 'Crossover', trunkVolumeL: 422 },
  'renault/duster': { bodyType: 'SUV', trunkVolumeL: 517 },
  'renault/austral': { bodyType: 'SUV', trunkVolumeL: 500 },
  'renault/rafale': { bodyType: 'SUV', trunkVolumeL: 530 },
  'renault/boreal': { bodyType: 'SUV', trunkVolumeL: 520 },
  'renault/r5-e-tech': { bodyType: 'Hatchback', trunkVolumeL: 326 },
  'renault/5-e-tech': { bodyType: 'Hatchback', trunkVolumeL: 326 },
  // Dacia
  'dacia/sandero': { bodyType: 'Hatchback', trunkVolumeL: 328 },
  'dacia/sandero-stepway': { bodyType: 'Crossover', trunkVolumeL: 328 },
  'dacia/jogger': { bodyType: 'MPV', trunkVolumeL: 708 },
  'dacia/spring': { bodyType: 'Hatchback', trunkVolumeL: 308 },
  'dacia/bigster': { bodyType: 'SUV', trunkVolumeL: 667 },
  // Toyota
  'toyota/corolla': { bodyType: 'Sedan', trunkVolumeL: 471 },
  'toyota/corolla-hatchback': { bodyType: 'Hatchback', trunkVolumeL: 361 },
  'toyota/corolla-cross': { bodyType: 'SUV', trunkVolumeL: 436 },
  'toyota/c-hr': { bodyType: 'Crossover', trunkVolumeL: 388 },
  'toyota/yaris': { bodyType: 'Hatchback', trunkVolumeL: 286 },
  'toyota/yaris-cross': { bodyType: 'SUV', trunkVolumeL: 397 },
  'toyota/rav4': { bodyType: 'SUV', trunkVolumeL: 580 },
  'toyota/camry': { bodyType: 'Sedan', trunkVolumeL: 524 },
  'toyota/land-cruiser-prado': { bodyType: 'SUV', trunkVolumeL: 620 },
  'toyota/hilux': { bodyType: 'Pickup', trunkVolumeL: 1000 },
  // Volkswagen
  'volkswagen/polo': { bodyType: 'Hatchback', trunkVolumeL: 351 },
  'volkswagen/golf': { bodyType: 'Hatchback', trunkVolumeL: 381 },
  'volkswagen/t-cross': { bodyType: 'Crossover', trunkVolumeL: 455 },
  'volkswagen/taigo': { bodyType: 'Crossover', trunkVolumeL: 440 },
  'volkswagen/t-roc': { bodyType: 'SUV', trunkVolumeL: 445 },
  'volkswagen/tiguan': { bodyType: 'SUV', trunkVolumeL: 652 },
  'volkswagen/tayron': { bodyType: 'SUV', trunkVolumeL: 885 },
  'volkswagen/touareg': { bodyType: 'SUV', trunkVolumeL: 810 },
  'volkswagen/passat': { bodyType: 'StationWagon', trunkVolumeL: 690 },
  'volkswagen/id-4': { bodyType: 'SUV', trunkVolumeL: 543 },
  'volkswagen/id-7': { bodyType: 'Sedan', trunkVolumeL: 532 },
  // Hyundai
  'hyundai/i10': { bodyType: 'Hatchback', trunkVolumeL: 252 },
  'hyundai/i20': { bodyType: 'Hatchback', trunkVolumeL: 352 },
  'hyundai/elantra': { bodyType: 'Sedan', trunkVolumeL: 474 },
  'hyundai/bayon': { bodyType: 'Crossover', trunkVolumeL: 411 },
  'hyundai/kona': { bodyType: 'SUV', trunkVolumeL: 466 },
  'hyundai/tucson': { bodyType: 'SUV', trunkVolumeL: 620 },
  'hyundai/santa-fe': { bodyType: 'SUV', trunkVolumeL: 711 },
  'hyundai/ioniq-5': { bodyType: 'SUV', trunkVolumeL: 527 },
  'hyundai/ioniq-6': { bodyType: 'Sedan', trunkVolumeL: 401 },
  'hyundai/ioniq-3': { bodyType: 'Crossover', trunkVolumeL: 410 },
  'hyundai/inster': { bodyType: 'Crossover', trunkVolumeL: 280 },
  'hyundai/staria': { bodyType: 'MPV', trunkVolumeL: 831 },
  // Kia
  'kia/picanto': { bodyType: 'Hatchback', trunkVolumeL: 255 },
  'kia/stonic': { bodyType: 'Crossover', trunkVolumeL: 352 },
  'kia/ceed': { bodyType: 'Hatchback', trunkVolumeL: 395 },
  'kia/xceed': { bodyType: 'Crossover', trunkVolumeL: 426 },
  'kia/seltos': { bodyType: 'SUV', trunkVolumeL: 433 },
  'kia/niro': { bodyType: 'Crossover', trunkVolumeL: 451 },
  'kia/sportage': { bodyType: 'SUV', trunkVolumeL: 591 },
  'kia/sorento': { bodyType: 'SUV', trunkVolumeL: 821 },
  'kia/ev3': { bodyType: 'SUV', trunkVolumeL: 460 },
  'kia/ev6': { bodyType: 'Crossover', trunkVolumeL: 490 },
  'kia/ev9': { bodyType: 'SUV', trunkVolumeL: 828 },
  // Peugeot
  'peugeot/208': { bodyType: 'Hatchback', trunkVolumeL: 352 },
  'peugeot/e-208': { bodyType: 'Hatchback', trunkVolumeL: 309 },
  'peugeot/308': { bodyType: 'Hatchback', trunkVolumeL: 412 },
  'peugeot/e-308': { bodyType: 'Hatchback', trunkVolumeL: 361 },
  'peugeot/408': { bodyType: 'Crossover', trunkVolumeL: 536 },
  'peugeot/2008': { bodyType: 'SUV', trunkVolumeL: 434 },
  'peugeot/e-2008': { bodyType: 'SUV', trunkVolumeL: 434 },
  'peugeot/3008': { bodyType: 'SUV', trunkVolumeL: 520 },
  'peugeot/e-3008': { bodyType: 'SUV', trunkVolumeL: 520 },
  'peugeot/5008': { bodyType: 'SUV', trunkVolumeL: 748 },
  'peugeot/e-5008': { bodyType: 'SUV', trunkVolumeL: 748 },
  // Citroën
  'citroen/ami': { bodyType: 'Hatchback', trunkVolumeL: 63 },
  'citroen/c3': { bodyType: 'Hatchback', trunkVolumeL: 310 },
  'citroen/e-c3': { bodyType: 'Hatchback', trunkVolumeL: 310 },
  'citroen/c3-aircross': { bodyType: 'SUV', trunkVolumeL: 460 },
  'citroen/e-c3-aircross': { bodyType: 'SUV', trunkVolumeL: 460 },
  'citroen/c4': { bodyType: 'Crossover', trunkVolumeL: 380 },
  'citroen/e-c4': { bodyType: 'Crossover', trunkVolumeL: 380 },
  'citroen/c4-x': { bodyType: 'Crossover', trunkVolumeL: 510 },
  'citroen/e-c4-x': { bodyType: 'Crossover', trunkVolumeL: 510 },
  'citroen/c5-aircross': { bodyType: 'SUV', trunkVolumeL: 580 },
  // Opel
  'opel/corsa': { bodyType: 'Hatchback', trunkVolumeL: 309 },
  'opel/corsa-elektrik': { bodyType: 'Hatchback', trunkVolumeL: 267 },
  'opel/astra': { bodyType: 'Hatchback', trunkVolumeL: 422 },
  'opel/astra-elektrik': { bodyType: 'Hatchback', trunkVolumeL: 352 },
  'opel/mokka': { bodyType: 'Crossover', trunkVolumeL: 350 },
  'opel/mokka-elektrik': { bodyType: 'Crossover', trunkVolumeL: 310 },
  'opel/frontera': { bodyType: 'SUV', trunkVolumeL: 460 },
  'opel/frontera-elektrik': { bodyType: 'SUV', trunkVolumeL: 460 },
  'opel/grandland': { bodyType: 'SUV', trunkVolumeL: 550 },
  'opel/grandland-elektrik': { bodyType: 'SUV', trunkVolumeL: 550 },
  // Skoda
  'skoda/fabia': { bodyType: 'Hatchback', trunkVolumeL: 380 },
  'skoda/scala': { bodyType: 'Hatchback', trunkVolumeL: 467 },
  'skoda/octavia': { bodyType: 'Sedan', trunkVolumeL: 600 },
  'skoda/superb': { bodyType: 'Sedan', trunkVolumeL: 645 },
  'skoda/kamiq': { bodyType: 'Crossover', trunkVolumeL: 400 },
  'skoda/karoq': { bodyType: 'SUV', trunkVolumeL: 521 },
  'skoda/kodiaq': { bodyType: 'SUV', trunkVolumeL: 910 },
  'skoda/elroq': { bodyType: 'SUV', trunkVolumeL: 470 },
  'skoda/enyaq': { bodyType: 'SUV', trunkVolumeL: 585 },
  // Ford
  'ford/focus': { bodyType: 'Sedan', trunkVolumeL: 511 },
  'ford/puma': { bodyType: 'Crossover', trunkVolumeL: 456 },
  'ford/puma-gen-e': { bodyType: 'Crossover', trunkVolumeL: 523 },
  'ford/kuga': { bodyType: 'SUV', trunkVolumeL: 475 },
  'ford/explorer': { bodyType: 'SUV', trunkVolumeL: 470 },
  'ford/capri': { bodyType: 'Crossover', trunkVolumeL: 572 },
  'ford/mustang-mach-e': { bodyType: 'SUV', trunkVolumeL: 402 },
  // Honda / Nissan / Suzuki / MG / Cupra / Seat
  'honda/city': { bodyType: 'Sedan', trunkVolumeL: 519 },
  'honda/civic': { bodyType: 'Sedan', trunkVolumeL: 512 },
  'honda/jazz': { bodyType: 'Hatchback', trunkVolumeL: 304 },
  'honda/hr-v': { bodyType: 'Crossover', trunkVolumeL: 335 },
  'honda/zr-v': { bodyType: 'SUV', trunkVolumeL: 380 },
  'honda/cr-v': { bodyType: 'SUV', trunkVolumeL: 587 },
  'nissan/juke': { bodyType: 'Crossover', trunkVolumeL: 422 },
  'nissan/qashqai': { bodyType: 'SUV', trunkVolumeL: 504 },
  'nissan/x-trail': { bodyType: 'SUV', trunkVolumeL: 575 },
  'suzuki/swift': { bodyType: 'Hatchback', trunkVolumeL: 265 },
  'suzuki/vitara': { bodyType: 'SUV', trunkVolumeL: 362 },
  'suzuki/s-cross': { bodyType: 'Crossover', trunkVolumeL: 430 },
  'cupra/formentor': { bodyType: 'Crossover', trunkVolumeL: 450 },
  'cupra/terramar': { bodyType: 'SUV', trunkVolumeL: 540 },
  'cupra/born': { bodyType: 'Hatchback', trunkVolumeL: 385 },
  'cupra/leon': { bodyType: 'Hatchback', trunkVolumeL: 380 },
  'cupra/ateca': { bodyType: 'SUV', trunkVolumeL: 485 },
  'seat/ibiza': { bodyType: 'Hatchback', trunkVolumeL: 355 },
  'seat/leon': { bodyType: 'Hatchback', trunkVolumeL: 380 },
  'seat/arona': { bodyType: 'Crossover', trunkVolumeL: 400 },
  'seat/ateca': { bodyType: 'SUV', trunkVolumeL: 510 },
  'mg/mg3': { bodyType: 'Hatchback', trunkVolumeL: 293 },
  'mg/mg4': { bodyType: 'Hatchback', trunkVolumeL: 363 },
  'mg/zs': { bodyType: 'SUV', trunkVolumeL: 443 },
  'mg/hs': { bodyType: 'SUV', trunkVolumeL: 507 },
  // Volvo
  'volvo/ex30': { bodyType: 'SUV', trunkVolumeL: 318 },
  'volvo/ex40': { bodyType: 'SUV', trunkVolumeL: 452 },
  'volvo/ec40': { bodyType: 'Crossover', trunkVolumeL: 404 },
  'volvo/xc40': { bodyType: 'SUV', trunkVolumeL: 452 },
  'volvo/xc60': { bodyType: 'SUV', trunkVolumeL: 483 },
  'volvo/xc90': { bodyType: 'SUV', trunkVolumeL: 680 },
  'volvo/ex90': { bodyType: 'SUV', trunkVolumeL: 655 },
};

export function inferBodyTypeAndTrunk(
  brandSlug: string,
  modelSlug: string,
  modelName: string,
  vehicleCategory: VehicleCategory
): { bodyType: BodyType; trunkVolumeL: number } {
  const key = `${brandSlug}/${modelSlug}`.toLowerCase();
  const exact = EXACT_MODEL_SPECS[key];
  if (exact) {
    return {
      bodyType: exact.bodyType,
      trunkVolumeL: exact.trunkVolumeL ?? defaultTrunkForBody(exact.bodyType),
    };
  }

  const s = `${modelSlug} ${modelName}`.toLowerCase();

  // Commercial body classifications first
  if (
    s.includes('pickup') ||
    s.includes('pick-up') ||
    s.includes('hilux') ||
    s.includes('d-max') ||
    s.includes('musso') ||
    s.includes('ranger') ||
    s.includes('amarok') ||
    s.includes('t90') ||
    s.includes('l200')
  ) {
    return { bodyType: 'Pickup', trunkVolumeL: 1050 };
  }

  if (vehicleCategory === 'Ticari') {
    if (
      s.includes('panelvan') ||
      s.includes('cargo') ||
      s.includes('van') ||
      s.includes('kamyonet') ||
      s.includes('şasi') ||
      s.includes('sasi') ||
      s.includes('ducato') ||
      s.includes('boxer') ||
      s.includes('jumper') ||
      s.includes('master-panelvan') ||
      s.includes('edeliver') ||
      s.includes('deliver')
    ) {
      if (
        s.includes('combi') ||
        s.includes('multix') ||
        s.includes('journey') ||
        s.includes('verso') ||
        s.includes('traveller') ||
        s.includes('spacetourer') ||
        s.includes('zafira')
      ) {
        return { bodyType: 'Combi', trunkVolumeL: 775 };
      }
      return { bodyType: 'Panelvan', trunkVolumeL: 3800 };
    }
    if (
      s.includes('minibüs') ||
      s.includes('minibus') ||
      s.includes('traveller') ||
      s.includes('spacetourer') ||
      s.includes('zafira') ||
      s.includes('verso') ||
      s.includes('caravelle') ||
      s.includes('ulysse')
    ) {
      return { bodyType: 'MPV', trunkVolumeL: 1200 };
    }
    return { bodyType: 'Combi', trunkVolumeL: 775 };
  }

  // Passenger cars heuristics
  if (
    s.includes('cabrio') ||
    s.includes('convertible') ||
    s.includes('roadster') ||
    s.includes('spider') ||
    s.includes('boxster')
  ) {
    return { bodyType: 'Cabrio', trunkVolumeL: 260 };
  }

  if (
    s.includes('coupe') ||
    s.includes('coupé') ||
    /\b(?:911|718-cayman|amg-gt|cle|a110|gr86|supra)\b/.test(s)
  ) {
    return { bodyType: 'Coupe', trunkVolumeL: 340 };
  }

  if (
    s.includes('avant') ||
    s.includes('touring') ||
    s.includes('estate') ||
    s.includes('shooting-brake') ||
    s.includes('allterrain') ||
    s.includes('variant') ||
    s.includes('combi') ||
    s.includes('cross-turismo') ||
    s.includes('sport-turismo') ||
    /\b(?:v60|v90)\b/.test(s)
  ) {
    return { bodyType: 'StationWagon', trunkVolumeL: 560 };
  }

  if (
    s.includes('mpv') ||
    s.includes('v-serisi') ||
    s.includes('eqv') ||
    s.includes('mifa') ||
    s.includes('staria') ||
    s.includes('jogger') ||
    s.includes('tourer')
  ) {
    return { bodyType: 'MPV', trunkVolumeL: 720 };
  }

  // Brand-specific SUV / Sedan / Hatchback naming systems (BMW, Mercedes, Audi, Lexus, Land Rover, Jeep, Porsche, etc.)
  if (
    brandSlug === 'land-rover' ||
    brandSlug === 'jeep' ||
    brandSlug === 'jaecoo' ||
    brandSlug === 'swm' ||
    brandSlug === 'subaru' ||
    brandSlug === 'kgm'
  ) {
    return { bodyType: 'SUV', trunkVolumeL: 520 };
  }

  if (brandSlug === 'bmw') {
    if (/^(?:ix|x[1-7]|xm)\b/.test(modelSlug)) return { bodyType: 'SUV', trunkVolumeL: 530 };
    if (/^(?:1-serisi|i3)\b/.test(modelSlug)) return { bodyType: 'Hatchback', trunkVolumeL: 380 };
    if (/^(?:2-serisi-active)/.test(modelSlug)) return { bodyType: 'MPV', trunkVolumeL: 470 };
    if (/^(?:z4)/.test(modelSlug)) return { bodyType: 'Cabrio', trunkVolumeL: 281 };
    if (modelSlug.includes('coupe') && !modelSlug.includes('gran-coupe')) {
      return { bodyType: 'Coupe', trunkVolumeL: 390 };
    }
    return { bodyType: 'Sedan', trunkVolumeL: 480 };
  }

  if (brandSlug === 'mercedes-benz') {
    if (/^(?:gla|glb|glc|gle|gls|g-serisi|eqa|eqb|eqe-suv|eqs-suv|maybach-gls)/.test(modelSlug)) {
      return { bodyType: 'SUV', trunkVolumeL: 540 };
    }
    if (/^(?:a-serisi)$/.test(modelSlug) || modelSlug.includes('hatchback')) {
      return { bodyType: 'Hatchback', trunkVolumeL: 370 };
    }
    if (/^(?:b-serisi)/.test(modelSlug)) return { bodyType: 'MPV', trunkVolumeL: 455 };
    return { bodyType: 'Sedan', trunkVolumeL: 490 };
  }

  if (brandSlug === 'audi') {
    if (/^(?:q[2-8]|sq[2-8]|rs-q)/.test(modelSlug)) return { bodyType: 'SUV', trunkVolumeL: 530 };
    if (modelSlug.includes('allstreet')) return { bodyType: 'Crossover', trunkVolumeL: 380 };
    if (modelSlug.includes('sportback') && /^(?:a1|a3|s3|rs3)/.test(modelSlug)) {
      return { bodyType: 'Hatchback', trunkVolumeL: 380 };
    }
    return { bodyType: 'Sedan', trunkVolumeL: 480 };
  }

  if (brandSlug === 'porsche') {
    if (/^(?:macan|cayenne)/.test(modelSlug)) return { bodyType: 'SUV', trunkVolumeL: 540 };
    if (/^(?:taycan|panamera)/.test(modelSlug)) return { bodyType: 'Sedan', trunkVolumeL: 446 };
    return { bodyType: 'Coupe', trunkVolumeL: 320 };
  }

  if (brandSlug === 'lexus') {
    if (/^(?:lbx|ux|nx|rx|rz)/.test(modelSlug)) return { bodyType: 'SUV', trunkVolumeL: 480 };
    if (/^(?:lm)/.test(modelSlug)) return { bodyType: 'MPV', trunkVolumeL: 750 };
    return { bodyType: 'Sedan', trunkVolumeL: 454 };
  }

  if (brandSlug === 'alfa-romeo') {
    if (/^(?:junior|tonale|stelvio)/.test(modelSlug)) return { bodyType: 'SUV', trunkVolumeL: 480 };
    return { bodyType: 'Sedan', trunkVolumeL: 480 };
  }

  if (brandSlug === 'mini') {
    if (modelSlug.includes('countryman') || modelSlug.includes('aceman')) {
      return { bodyType: 'Crossover', trunkVolumeL: 450 };
    }
    return { bodyType: 'Hatchback', trunkVolumeL: 275 };
  }

  if (brandSlug === 'ds-automobiles') {
    if (modelSlug.includes('ds-7') || modelSlug.includes('ds7') || modelSlug.includes('ds-3')) {
      return { bodyType: 'SUV', trunkVolumeL: 520 };
    }
    if (modelSlug.includes('ds-4') || modelSlug.includes('ds4')) {
      return { bodyType: 'Crossover', trunkVolumeL: 430 };
    }
    return { bodyType: 'Sedan', trunkVolumeL: 485 };
  }

  if (
    s.includes('suv') ||
    s.includes('cross') ||
    s.includes('tiggo') ||
    s.includes('aircross')
  ) {
    return { bodyType: 'SUV', trunkVolumeL: 470 };
  }

  if (s.includes('sedan') || s.includes('saloon')) {
    return { bodyType: 'Sedan', trunkVolumeL: 500 };
  }

  if (brandSlug === 'microlino') {
    return { bodyType: 'Hatchback', trunkVolumeL: 230 };
  }

  return { bodyType: 'Crossover', trunkVolumeL: 430 };
}

function defaultTrunkForBody(bodyType: BodyType): number {
  switch (bodyType) {
    case 'SUV':
      return 510;
    case 'Sedan':
      return 495;
    case 'Hatchback':
      return 355;
    case 'Crossover':
      return 430;
    case 'StationWagon':
      return 580;
    case 'Coupe':
      return 340;
    case 'Cabrio':
      return 260;
    case 'MPV':
      return 780;
    case 'Pickup':
      return 1050;
    case 'Panelvan':
      return 3800;
    case 'Combi':
      return 775;
    default:
      return 0;
  }
}

export function extractPowerHpFromText(
  engine?: string | null,
  trimName?: string | null,
  rawName?: string | null
): number | null {
  const text = `${engine ?? ''} ${trimName ?? ''} ${rawName ?? ''}`;

  // 1. Explicit HP / BG / PS (e.g., "136 BG", "150 PS", "204 HP")
  const hpMatch = text.match(/\b(\d{2,4})\s*(?:bg|hp|ps|beygir)\b/i);
  if (hpMatch) {
    const hp = Number(hpMatch[1]);
    if (hp >= 15 && hp <= 1500) return hp;
  }

  // 2. Explicit kW (e.g., "160 kW", "83 kW") -> 1 kW = 1.35962 PS/BG
  const kwMatch = text.match(/\b(\d{2,3}(?:[.,]\d+)?)\s*kw\b/i);
  if (kwMatch) {
    const kw = Number(kwMatch[1].replace(',', '.'));
    if (kw >= 10 && kw <= 1100) {
      return Math.round(kw * 1.35962);
    }
  }

  // 3. Common engine naming conventions like "Hybrid 136", "PureTech 130", "BlueHDi 130", "TCe 90", "Mild Hybrid 140"
  const namedHpMatch = text.match(
    /\b(?:PureTech|BlueHDi|Hybrid|Hibrit|Mild\s*Hybrid|TCe|dCi|EcoBoost|EcoBlue|TSI|TDI|TFSI|Multijet)\s+(\d{2,3})\b/i
  );
  if (namedHpMatch) {
    const hp = Number(namedHpMatch[1]);
    if (hp >= 65 && hp <= 650) return hp;
  }

  return null;
}

export function inferOptionCategory(optionName: string): string {
  const t = optionName.toLowerCase();
  if (t.includes('renk') || t.includes('metalik') || t.includes('sedef') || t.includes('boya') || t.includes('çift renk')) {
    return 'Renk & Gövde';
  }
  if (t.includes('tavan') || t.includes('sunroof') || t.includes('cam tavan') || t.includes('jant')) {
    return 'Tavan & Dış Tasarım';
  }
  if (t.includes('ses') || t.includes('meridyen') || t.includes('harman') || t.includes('bose') || t.includes('jbl') || t.includes('ekran') || t.includes('navigasyon') || t.includes('teknoloji')) {
    return 'Teknoloji & Ses';
  }
  if (t.includes('kış') || t.includes('ısıtma') || t.includes('deri') || t.includes('koltuk') || t.includes('konfor')) {
    return 'Konfor & Kış';
  }
  if (t.includes('şarj') || t.includes('kw') || t.includes('ısı pompası') || t.includes('batarya')) {
    return 'Şarj & Enerji';
  }
  if (t.includes('sürüş') || t.includes('otopilot') || t.includes('autopilot') || t.includes('adas') || t.includes('güvenlik') || t.includes('park')) {
    return 'Sürüş & Güvenlik';
  }
  return 'Donanım Paketi';
}

export function estimateTrimEngineeringSpecs(params: {
  brandSlug: string;
  modelSlug: string;
  trimName: string;
  rawName?: string | null;
  engine?: string | null;
  fuel?: FuelType | string | null;
  bodyType: BodyType;
  vehicleCategory: VehicleCategory;
  existingPowerHp?: number | null;
}): {
  powerHp: number;
  wltpRangeKm: number | null;
  batteryKwh: number | null;
  dcChargeKw: number | null;
  fuelConsumption: number;
  acceleration0to100: number;
} {
  const key = `${params.brandSlug}/${params.modelSlug}`.toLowerCase();
  const text = `${params.trimName} ${params.rawName ?? ''} ${params.engine ?? ''}`.toLowerCase();
  const fuel = (params.fuel ?? 'Benzin').toString();

  // Exact well-known EV specs in Turkey
  if (fuel === 'Elektrik') {
    if (key === 'togg/t10x') {
      const isAwd = text.includes('4more') || text.includes('awd');
      const isLong = isAwd || text.includes('uzun menzil');
      return {
        powerHp: isAwd ? 435 : 218,
        wltpRangeKm: isAwd ? 468 : isLong ? 523 : 314,
        batteryKwh: isLong ? 88.5 : 52.4,
        dcChargeKw: 180,
        fuelConsumption: isAwd ? 19.1 : 16.9,
        acceleration0to100: isAwd ? 4.8 : isLong ? 7.8 : 7.4,
      };
    }
    if (key === 'togg/t10f') {
      const isAwd = text.includes('4more') || text.includes('awd');
      const isLong = isAwd || text.includes('uzun menzil');
      return {
        powerHp: isAwd ? 435 : 218,
        wltpRangeKm: isAwd ? 530 : isLong ? 600 : 350,
        batteryKwh: isLong ? 88.5 : 52.4,
        dcChargeKw: 180,
        fuelConsumption: isAwd ? 17.4 : 15.3,
        acceleration0to100: isAwd ? 4.6 : 7.2,
      };
    }
    if (key === 'tesla/model-y') {
      const isPerf = text.includes('performance');
      const isLrAwd = text.includes('long range') && (text.includes('awd') || text.includes('dört') || text.includes('all-wheel'));
      const isLrRwd = text.includes('long range') && !isLrAwd;
      return {
        powerHp: isPerf ? 534 : isLrAwd ? 514 : 299,
        wltpRangeKm: isPerf ? 514 : isLrAwd ? 568 : isLrRwd ? 600 : 455,
        batteryKwh: isPerf || isLrAwd || isLrRwd ? 75 : 60,
        dcChargeKw: isPerf || isLrAwd || isLrRwd ? 250 : 170,
        fuelConsumption: isPerf ? 17.3 : isLrAwd ? 16.9 : 15.5,
        acceleration0to100: isPerf ? 3.7 : isLrAwd ? 4.8 : 5.9,
      };
    }
    if (key.startsWith('byd/')) {
      if (key.includes('atto-3')) {
        return { powerHp: 204, wltpRangeKm: 420, batteryKwh: 60.4, dcChargeKw: 88, fuelConsumption: 15.6, acceleration0to100: 7.3 };
      }
      if (key.includes('dolphin')) {
        return { powerHp: 204, wltpRangeKm: 427, batteryKwh: 60.4, dcChargeKw: 88, fuelConsumption: 15.9, acceleration0to100: 7.0 };
      }
      if (key === 'byd/seal') {
        const isAwd = text.includes('awd') || text.includes('excellence');
        return {
          powerHp: isAwd ? 530 : 218,
          wltpRangeKm: isAwd ? 520 : 460,
          batteryKwh: isAwd ? 82.5 : 61.4,
          dcChargeKw: isAwd ? 150 : 110,
          fuelConsumption: isAwd ? 18.2 : 15.4,
          acceleration0to100: isAwd ? 3.8 : 7.5,
        };
      }
      if (key.includes('seal-u')) {
        return { powerHp: 218, wltpRangeKm: 500, batteryKwh: 87.0, dcChargeKw: 140, fuelConsumption: 20.5, acceleration0to100: 9.6 };
      }
      if (key.includes('han')) {
        return { powerHp: 517, wltpRangeKm: 521, batteryKwh: 85.4, dcChargeKw: 120, fuelConsumption: 18.5, acceleration0to100: 3.9 };
      }
      if (key.includes('tang')) {
        return { powerHp: 517, wltpRangeKm: 530, batteryKwh: 108.8, dcChargeKw: 170, fuelConsumption: 23.8, acceleration0to100: 4.9 };
      }
    }
    if (key === 'kia/ev3') {
      const isLong = text.includes('long') || text.includes('uzun') || text.includes('gt-line');
      return {
        powerHp: 204,
        wltpRangeKm: isLong ? 605 : 436,
        batteryKwh: isLong ? 81.4 : 58.3,
        dcChargeKw: 128,
        fuelConsumption: 14.9,
        acceleration0to100: 7.5,
      };
    }

    const parsedHp = params.existingPowerHp ?? extractPowerHpFromText(params.engine, params.trimName, params.rawName);
    const isMicro = key === 'citroen/ami' || key === 'fiat/topolino' || params.brandSlug === 'microlino';
    if (isMicro) {
      return {
        powerHp: parsedHp ?? 17,
        wltpRangeKm: params.brandSlug === 'microlino' ? 177 : 75,
        batteryKwh: params.brandSlug === 'microlino' ? 10.5 : 5.5,
        dcChargeKw: null,
        fuelConsumption: 7.4,
        acceleration0to100: 14.5,
      };
    }

    const hp = parsedHp ?? (params.vehicleCategory === 'Ticari' ? 136 : 204);
    const batteryKwh =
      params.vehicleCategory === 'Ticari'
        ? params.bodyType === 'Panelvan'
          ? 75
          : 52
        : hp >= 320
          ? 84
          : hp >= 200
            ? 68
            : 54;
    const consumption =
      params.bodyType === 'Panelvan'
        ? 23.5
        : params.bodyType === 'SUV' || params.bodyType === 'Pickup'
          ? 17.2
          : 15.4;
    const wltpRangeKm = Math.round((batteryKwh / consumption) * 100 * 1.06);
    const dcChargeKw = batteryKwh >= 80 ? 175 : batteryKwh >= 60 ? 135 : 100;
    const accel = Math.max(3.4, Math.min(13.5, Number((14.2 - Math.min(hp, 550) * 0.019).toFixed(1))));
    return {
      powerHp: hp,
      wltpRangeKm,
      batteryKwh,
      dcChargeKw,
      fuelConsumption: consumption,
      acceleration0to100: accel,
    };
  }

  // ICE / Hybrid
  const parsedHp = params.existingPowerHp ?? extractPowerHpFromText(params.engine, params.trimName, params.rawName);
  const defaultHp =
    fuel === 'Hybrid'
      ? 145
      : fuel === 'Dizel'
        ? params.vehicleCategory === 'Ticari'
          ? 130
          : 150
        : 130;
  const hp = parsedHp ?? defaultHp;

  const isPhev = /phev|plug-in|dm-i|e-hybrid|ehybrid/i.test(text);
  const consumption =
    isPhev
      ? 1.8
      : fuel === 'Hybrid'
        ? params.bodyType === 'SUV'
          ? 5.1
          : 4.5
        : fuel === 'Dizel'
          ? params.bodyType === 'Panelvan'
            ? 7.6
            : 5.5
          : params.bodyType === 'SUV'
            ? 6.8
            : 6.1;

  const accel = Math.max(
    3.6,
    Math.min(
      14.8,
      Number(
        (
          (params.vehicleCategory === 'Ticari' ? 14.8 : 13.4) -
          Math.min(hp, 520) * 0.021
        ).toFixed(1)
      )
    )
  );

  return {
    powerHp: hp,
    wltpRangeKm: isPhev ? (key.includes('seal-u-dm-i') ? 80 : 65) : null,
    batteryKwh: isPhev ? 18.3 : null,
    dcChargeKw: isPhev && key.includes('seal-u-dm-i') ? 18 : null,
    fuelConsumption: consumption,
    acceleration0to100: accel,
  };
}

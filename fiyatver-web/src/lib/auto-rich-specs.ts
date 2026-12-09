import type { BodyType, FuelType, GearType, VehicleCategory } from '@prisma/client';

export interface RichModelMetadata {
  segment: string;
  seats: number;
  warrantyYears: number;
  warrantyKm: number | null;
  batteryWarrantyYears: number | null;
  batteryWarrantyKm: number | null;
  euroNcapStars: number | null;
  lengthMm: number | null;
  widthMm: number | null;
  wheelbaseMm: number | null;
  groundClearanceMm: number | null;
}

export interface RichTrimMetadata {
  torqueNm: number;
  topSpeedKmh: number;
  drivetrain: string;
  gearboxLabel: string;
  dcChargeTimeMin: number | null;
  acChargeKw: number | null;
  highlights: string[];
}

interface BrandWarrantyRule {
  years: number;
  km: number | null;
  batteryYears?: number;
  batteryKm?: number | null;
}

const BRAND_WARRANTIES: Record<string, BrandWarrantyRule> = {
  togg: { years: 3, km: null, batteryYears: 8, batteryKm: 160_000 },
  byd: { years: 6, km: 150_000, batteryYears: 8, batteryKm: 200_000 },
  mg: { years: 7, km: 150_000, batteryYears: 7, batteryKm: 150_000 },
  kia: { years: 5, km: 150_000, batteryYears: 7, batteryKm: 150_000 },
  hyundai: { years: 5, km: 100_000, batteryYears: 8, batteryKm: 160_000 },
  chery: { years: 5, km: 150_000 },
  jaecoo: { years: 5, km: 150_000 },
  omoda: { years: 5, km: 150_000 },
  swm: { years: 5, km: 150_000 },
  kgm: { years: 5, km: 100_000, batteryYears: 8, batteryKm: 160_000 },
  tesla: { years: 4, km: 80_000, batteryYears: 8, batteryKm: 160_000 },
  toyota: { years: 3, km: 100_000, batteryYears: 5, batteryKm: 100_000 },
  lexus: { years: 3, km: 100_000, batteryYears: 5, batteryKm: 100_000 },
  honda: { years: 6, km: 150_000, batteryYears: 5, batteryKm: 100_000 },
  suzuki: { years: 3, km: 100_000, batteryYears: 5, batteryKm: 100_000 },
  subaru: { years: 3, km: 100_000 },
  nissan: { years: 3, km: 100_000, batteryYears: 8, batteryKm: 160_000 },
  renault: { years: 3, km: 100_000, batteryYears: 8, batteryKm: 160_000 },
  dacia: { years: 3, km: 100_000, batteryYears: 8, batteryKm: 120_000 },
  ford: { years: 4, km: 100_000, batteryYears: 8, batteryKm: 160_000 },
  fiat: { years: 2, km: null, batteryYears: 8, batteryKm: 160_000 },
  opel: { years: 2, km: null, batteryYears: 8, batteryKm: 160_000 },
  peugeot: { years: 2, km: null, batteryYears: 8, batteryKm: 160_000 },
  citroen: { years: 2, km: null, batteryYears: 8, batteryKm: 160_000 },
  'ds-automobiles': { years: 2, km: null, batteryYears: 8, batteryKm: 160_000 },
  'alfa-romeo': { years: 2, km: null, batteryYears: 8, batteryKm: 160_000 },
  jeep: { years: 2, km: null, batteryYears: 8, batteryKm: 160_000 },
  volkswagen: { years: 2, km: null, batteryYears: 8, batteryKm: 160_000 },
  skoda: { years: 2, km: null, batteryYears: 8, batteryKm: 160_000 },
  seat: { years: 2, km: null },
  cupra: { years: 2, km: null, batteryYears: 8, batteryKm: 160_000 },
  audi: { years: 2, km: null, batteryYears: 8, batteryKm: 160_000 },
  bmw: { years: 2, km: null, batteryYears: 8, batteryKm: 160_000 },
  mini: { years: 2, km: null, batteryYears: 8, batteryKm: 160_000 },
  'mercedes-benz': { years: 2, km: null, batteryYears: 8, batteryKm: 160_000 },
  porsche: { years: 2, km: null, batteryYears: 8, batteryKm: 160_000 },
  volvo: { years: 2, km: null, batteryYears: 8, batteryKm: 160_000 },
  isuzu: { years: 3, km: 100_000, batteryYears: 5, batteryKm: 100_000 },
  maxus: { years: 5, km: 100_000, batteryYears: 8, batteryKm: 160_000 },
};

export function getBrandWarranty(
  brandSlug: string,
  hasElectric = false
): { years: number; km: number; batteryYears: number | null; batteryKm: number | null } {
  const rule = BRAND_WARRANTIES[brandSlug.toLowerCase().trim()] ?? { years: 2, km: null };
  return {
    years: rule.years,
    km: rule.km ?? 0,
    batteryYears: hasElectric ? rule.batteryYears ?? 8 : null,
    batteryKm: hasElectric ? rule.batteryKm ?? 160_000 : null,
  };
}

interface ExactCatalogSpec {
  segment?: string;
  seats?: number;
  euroNcapStars?: number | null;
  lengthMm?: number | null;
  widthMm?: number | null;
  wheelbaseMm?: number | null;
  groundClearanceMm?: number | null;
}

const EXACT_CATALOG_SPECS: Record<string, ExactCatalogSpec> = {
  // Togg
  'togg/t10x': { segment: 'C-SUV', seats: 5, lengthMm: 4599, widthMm: 1881, wheelbaseMm: 2890, groundClearanceMm: 192 },
  'togg/t10f': { segment: 'C-Fastback Sedan', seats: 5, lengthMm: 4830, widthMm: 1881, wheelbaseMm: 2890 },
  // Tesla
  'tesla/model-y': { segment: 'D-SUV', seats: 5, euroNcapStars: 5, lengthMm: 4790, widthMm: 1921, wheelbaseMm: 2890, groundClearanceMm: 167 },
  'tesla/model-3': { segment: 'D-Sedan', seats: 5, euroNcapStars: 5, lengthMm: 4720, widthMm: 1850, wheelbaseMm: 2875, groundClearanceMm: 138 },
  // Dacia
  'dacia/striker': { segment: 'C-Crossover', seats: 5 },
  'dacia/bigster': { segment: 'C-SUV', seats: 5, euroNcapStars: 3, lengthMm: 4570, widthMm: 1813, wheelbaseMm: 2702, groundClearanceMm: 220 },
  'dacia/duster': { segment: 'B/C-SUV', seats: 5, euroNcapStars: 3, lengthMm: 4343, widthMm: 1813, wheelbaseMm: 2657, groundClearanceMm: 209 },
  'dacia/sandero': { segment: 'B-Hatchback', seats: 5, lengthMm: 4088, widthMm: 1848, wheelbaseMm: 2604 },
  'dacia/sandero-stepway': { segment: 'B-Crossover', seats: 5, lengthMm: 4099, widthMm: 1848, wheelbaseMm: 2604, groundClearanceMm: 174 },
  'dacia/jogger': { segment: 'C-MPV', seats: 7, lengthMm: 4547, widthMm: 1784, wheelbaseMm: 2897, groundClearanceMm: 200 },
  'dacia/spring': { segment: 'A-Hatchback EV', seats: 4, lengthMm: 3701, widthMm: 1583, wheelbaseMm: 2423, groundClearanceMm: 155 },
  // Fiat
  'fiat/egea-sedan': { segment: 'C-Sedan', seats: 5, lengthMm: 4532, widthMm: 1792, wheelbaseMm: 2636, groundClearanceMm: 150 },
  'fiat/egea-cross': { segment: 'C-Crossover', seats: 5, lengthMm: 4386, widthMm: 1802, wheelbaseMm: 2638, groundClearanceMm: 190 },
  'fiat/600': { segment: 'B-SUV', seats: 5, lengthMm: 4171, widthMm: 1781, wheelbaseMm: 2562 },
  'fiat/600e': { segment: 'B-SUV EV', seats: 5, lengthMm: 4171, widthMm: 1781, wheelbaseMm: 2562 },
  'fiat/500e': { segment: 'A-Hatchback EV', seats: 4, euroNcapStars: 4, lengthMm: 3632, widthMm: 1683, wheelbaseMm: 2322 },
  'fiat/grande-panda': { segment: 'B-Crossover', seats: 5, lengthMm: 3999, widthMm: 1763, wheelbaseMm: 2540 },
  'fiat/topolino': { segment: 'Mikro Mobilite', seats: 2, lengthMm: 2535, widthMm: 1400 },
  // Renault
  'renault/clio': { segment: 'B-Hatchback', seats: 5, euroNcapStars: 5, lengthMm: 4053, widthMm: 1798, wheelbaseMm: 2583 },
  'renault/megane-sedan': { segment: 'C-Sedan', seats: 5, lengthMm: 4632, widthMm: 1814, wheelbaseMm: 2711 },
  'renault/megane-e-tech': { segment: 'C-Crossover EV', seats: 5, euroNcapStars: 5, lengthMm: 4200, widthMm: 1768, wheelbaseMm: 2685 },
  'renault/captur': { segment: 'B-SUV', seats: 5, euroNcapStars: 4, lengthMm: 4239, widthMm: 1797, wheelbaseMm: 2639, groundClearanceMm: 169 },
  'renault/duster': { segment: 'B/C-SUV', seats: 5, euroNcapStars: 3, lengthMm: 4343, widthMm: 1813, wheelbaseMm: 2657, groundClearanceMm: 209 },
  'renault/austral': { segment: 'C-SUV', seats: 5, euroNcapStars: 5, lengthMm: 4510, widthMm: 1825, wheelbaseMm: 2667, groundClearanceMm: 180 },
  'renault/rafale': { segment: 'D-SUV Coupé', seats: 5, euroNcapStars: 5, lengthMm: 4710, widthMm: 1866, wheelbaseMm: 2738, groundClearanceMm: 180 },
  // Toyota
  'toyota/corolla': { segment: 'C-Sedan', seats: 5, euroNcapStars: 5, lengthMm: 4630, widthMm: 1780, wheelbaseMm: 2700 },
  'toyota/corolla-hatchback': { segment: 'C-Hatchback', seats: 5, euroNcapStars: 5, lengthMm: 4370, widthMm: 1790, wheelbaseMm: 2640 },
  'toyota/corolla-cross': { segment: 'C-SUV', seats: 5, euroNcapStars: 5, lengthMm: 4460, widthMm: 1825, wheelbaseMm: 2640, groundClearanceMm: 160 },
  'toyota/c-hr': { segment: 'C-Crossover', seats: 5, euroNcapStars: 5, lengthMm: 4362, widthMm: 1832, wheelbaseMm: 2640, groundClearanceMm: 154 },
  'toyota/yaris': { segment: 'B-Hatchback', seats: 5, euroNcapStars: 5, lengthMm: 3940, widthMm: 1745, wheelbaseMm: 2560 },
  'toyota/yaris-cross': { segment: 'B-SUV', seats: 5, euroNcapStars: 5, lengthMm: 4180, widthMm: 1765, wheelbaseMm: 2560, groundClearanceMm: 170 },
  'toyota/rav4': { segment: 'D-SUV', seats: 5, euroNcapStars: 5, lengthMm: 4600, widthMm: 1855, wheelbaseMm: 2690, groundClearanceMm: 190 },
  // Volkswagen
  'volkswagen/polo': { segment: 'B-Hatchback', seats: 5, euroNcapStars: 5, lengthMm: 4074, widthMm: 1751, wheelbaseMm: 2552 },
  'volkswagen/golf': { segment: 'C-Hatchback', seats: 5, euroNcapStars: 5, lengthMm: 4284, widthMm: 1789, wheelbaseMm: 2619 },
  'volkswagen/t-cross': { segment: 'B-SUV', seats: 5, euroNcapStars: 5, lengthMm: 4127, widthMm: 1760, wheelbaseMm: 2551, groundClearanceMm: 180 },
  'volkswagen/taigo': { segment: 'B-SUV Coupé', seats: 5, euroNcapStars: 5, lengthMm: 4266, widthMm: 1757, wheelbaseMm: 2554, groundClearanceMm: 184 },
  'volkswagen/t-roc': { segment: 'B/C-SUV', seats: 5, euroNcapStars: 5, lengthMm: 4236, widthMm: 1819, wheelbaseMm: 2590, groundClearanceMm: 161 },
  'volkswagen/tiguan': { segment: 'C-SUV', seats: 5, euroNcapStars: 5, lengthMm: 4539, widthMm: 1842, wheelbaseMm: 2677, groundClearanceMm: 189 },
  'volkswagen/tayron': { segment: 'D-SUV', seats: 7, euroNcapStars: 5, lengthMm: 4792, widthMm: 1852, wheelbaseMm: 2791 },
  'volkswagen/passat': { segment: 'D-Station Wagon', seats: 5, euroNcapStars: 5, lengthMm: 4917, widthMm: 1849, wheelbaseMm: 2841 },
  'volkswagen/id-4': { segment: 'C-SUV EV', seats: 5, euroNcapStars: 5, lengthMm: 4584, widthMm: 1852, wheelbaseMm: 2771 },
  'volkswagen/id-7': { segment: 'D-Sedan EV', seats: 5, euroNcapStars: 5, lengthMm: 4961, widthMm: 1862, wheelbaseMm: 2971 },
  // Hyundai
  'hyundai/i10': { segment: 'A-Hatchback', seats: 5, lengthMm: 3670, widthMm: 1680, wheelbaseMm: 2425 },
  'hyundai/i20': { segment: 'B-Hatchback', seats: 5, euroNcapStars: 4, lengthMm: 4065, widthMm: 1775, wheelbaseMm: 2580 },
  'hyundai/bayon': { segment: 'B-Crossover', seats: 5, euroNcapStars: 4, lengthMm: 4180, widthMm: 1775, wheelbaseMm: 2580, groundClearanceMm: 165 },
  'hyundai/kona': { segment: 'B/C-SUV', seats: 5, euroNcapStars: 4, lengthMm: 4350, widthMm: 1825, wheelbaseMm: 2660, groundClearanceMm: 170 },
  'hyundai/tucson': { segment: 'C-SUV', seats: 5, euroNcapStars: 5, lengthMm: 4510, widthMm: 1865, wheelbaseMm: 2680, groundClearanceMm: 170 },
  'hyundai/santa-fe': { segment: 'D-SUV', seats: 7, euroNcapStars: 5, lengthMm: 4830, widthMm: 1900, wheelbaseMm: 2815 },
  'hyundai/ioniq-5': { segment: 'C-SUV EV', seats: 5, euroNcapStars: 5, lengthMm: 4655, widthMm: 1890, wheelbaseMm: 3000 },
  'hyundai/ioniq-6': { segment: 'D-Sedan EV', seats: 5, euroNcapStars: 5, lengthMm: 4855, widthMm: 1880, wheelbaseMm: 2950 },
  // Kia
  'kia/picanto': { segment: 'A-Hatchback', seats: 5, lengthMm: 3605, widthMm: 1595, wheelbaseMm: 2400 },
  'kia/stonic': { segment: 'B-Crossover', seats: 5, lengthMm: 4140, widthMm: 1760, wheelbaseMm: 2580, groundClearanceMm: 165 },
  'kia/sportage': { segment: 'C-SUV', seats: 5, euroNcapStars: 5, lengthMm: 4515, widthMm: 1865, wheelbaseMm: 2680, groundClearanceMm: 170 },
  'kia/sorento': { segment: 'D-SUV', seats: 7, euroNcapStars: 5, lengthMm: 4815, widthMm: 1900, wheelbaseMm: 2815 },
  'kia/ev3': { segment: 'B/C-SUV EV', seats: 5, lengthMm: 4300, widthMm: 1850, wheelbaseMm: 2680 },
  'kia/ev6': { segment: 'D-Crossover EV', seats: 5, euroNcapStars: 5, lengthMm: 4695, widthMm: 1890, wheelbaseMm: 2900 },
  'kia/ev9': { segment: 'E-SUV EV', seats: 7, euroNcapStars: 5, lengthMm: 5010, widthMm: 1980, wheelbaseMm: 3100 },
  // Peugeot
  'peugeot/208': { segment: 'B-Hatchback', seats: 5, euroNcapStars: 4, lengthMm: 4055, widthMm: 1745, wheelbaseMm: 2540 },
  'peugeot/308': { segment: 'C-Hatchback', seats: 5, euroNcapStars: 4, lengthMm: 4367, widthMm: 1852, wheelbaseMm: 2675 },
  'peugeot/408': { segment: 'C-Fastback', seats: 5, euroNcapStars: 4, lengthMm: 4687, widthMm: 1848, wheelbaseMm: 2787, groundClearanceMm: 189 },
  'peugeot/2008': { segment: 'B-SUV', seats: 5, euroNcapStars: 4, lengthMm: 4304, widthMm: 1775, wheelbaseMm: 2605, groundClearanceMm: 170 },
  'peugeot/3008': { segment: 'C-SUV', seats: 5, lengthMm: 4542, widthMm: 1895, wheelbaseMm: 2739, groundClearanceMm: 198 },
  'peugeot/5008': { segment: 'D-SUV', seats: 7, lengthMm: 4791, widthMm: 1895, wheelbaseMm: 2901 },
  // Citroen
  'citroen/c3': { segment: 'B-Hatchback', seats: 5, lengthMm: 4015, widthMm: 1755, wheelbaseMm: 2540 },
  'citroen/c3-aircross': { segment: 'B/C-SUV', seats: 5, lengthMm: 4395, widthMm: 1795, wheelbaseMm: 2670, groundClearanceMm: 200 },
  'citroen/c4': { segment: 'C-Crossover', seats: 5, euroNcapStars: 4, lengthMm: 4350, widthMm: 1800, wheelbaseMm: 2670 },
  'citroen/c4-x': { segment: 'C-Fastback', seats: 5, lengthMm: 4580, widthMm: 1800, wheelbaseMm: 2670 },
  'citroen/c5-aircross': { segment: 'C-SUV', seats: 5, euroNcapStars: 4, lengthMm: 4500, widthMm: 1840, wheelbaseMm: 2730, groundClearanceMm: 230 },
  'citroen/ami': { segment: 'Mikro Mobilite', seats: 2, lengthMm: 2410, widthMm: 1390 },
  // Opel
  'opel/corsa': { segment: 'B-Hatchback', seats: 5, euroNcapStars: 4, lengthMm: 4061, widthMm: 1765, wheelbaseMm: 2538 },
  'opel/astra': { segment: 'C-Hatchback', seats: 5, euroNcapStars: 4, lengthMm: 4374, widthMm: 1860, wheelbaseMm: 2675 },
  'opel/mokka': { segment: 'B-Crossover', seats: 5, euroNcapStars: 4, lengthMm: 4150, widthMm: 1787, wheelbaseMm: 2557 },
  'opel/frontera': { segment: 'B/C-SUV', seats: 5, lengthMm: 4385, widthMm: 1795, wheelbaseMm: 2670 },
  'opel/grandland': { segment: 'C-SUV', seats: 5, lengthMm: 4650, widthMm: 1905, wheelbaseMm: 2784 },
  // Skoda
  'skoda/fabia': { segment: 'B-Hatchback', seats: 5, euroNcapStars: 5, lengthMm: 4108, widthMm: 1780, wheelbaseMm: 2564 },
  'skoda/scala': { segment: 'C-Hatchback', seats: 5, euroNcapStars: 5, lengthMm: 4362, widthMm: 1793, wheelbaseMm: 2649 },
  'skoda/octavia': { segment: 'C-Liftback', seats: 5, euroNcapStars: 5, lengthMm: 4698, widthMm: 1829, wheelbaseMm: 2686 },
  'skoda/superb': { segment: 'D-Liftback', seats: 5, euroNcapStars: 5, lengthMm: 4912, widthMm: 1849, wheelbaseMm: 2841 },
  'skoda/kamiq': { segment: 'B-Crossover', seats: 5, euroNcapStars: 5, lengthMm: 4241, widthMm: 1793, wheelbaseMm: 2651, groundClearanceMm: 188 },
  'skoda/karoq': { segment: 'C-SUV', seats: 5, euroNcapStars: 5, lengthMm: 4390, widthMm: 1841, wheelbaseMm: 2638, groundClearanceMm: 164 },
  'skoda/kodiaq': { segment: 'D-SUV', seats: 7, euroNcapStars: 5, lengthMm: 4758, widthMm: 1864, wheelbaseMm: 2791, groundClearanceMm: 189 },
  'skoda/elroq': { segment: 'C-SUV EV', seats: 5, lengthMm: 4488, widthMm: 1884, wheelbaseMm: 2765 },
  'skoda/enyaq': { segment: 'D-SUV EV', seats: 5, euroNcapStars: 5, lengthMm: 4658, widthMm: 1879, wheelbaseMm: 2766 },
  // BYD & Chery / Jaecoo
  'byd/dolphin': { segment: 'C-Hatchback EV', seats: 5, euroNcapStars: 5, lengthMm: 4290, widthMm: 1770, wheelbaseMm: 2700 },
  'byd/atto-3': { segment: 'C-SUV EV', seats: 5, euroNcapStars: 5, lengthMm: 4455, widthMm: 1875, wheelbaseMm: 2720, groundClearanceMm: 175 },
  'byd/seal': { segment: 'D-Sedan EV', seats: 5, euroNcapStars: 5, lengthMm: 4800, widthMm: 1875, wheelbaseMm: 2920 },
  'byd/seal-u': { segment: 'D-SUV EV', seats: 5, euroNcapStars: 5, lengthMm: 4785, widthMm: 1890, wheelbaseMm: 2765 },
  'byd/seal-u-dm-i': { segment: 'D-SUV PHEV', seats: 5, euroNcapStars: 5, lengthMm: 4775, widthMm: 1890, wheelbaseMm: 2765 },
  'chery/tiggo-7-pro-max': { segment: 'C-SUV', seats: 5, lengthMm: 4513, widthMm: 1862, wheelbaseMm: 2670, groundClearanceMm: 190 },
  'chery/tiggo-8-pro-max': { segment: 'D-SUV', seats: 7, lengthMm: 4722, widthMm: 1860, wheelbaseMm: 2710, groundClearanceMm: 190 },
  'chery/omoda-5-pro': { segment: 'C-Crossover', seats: 5, euroNcapStars: 5, lengthMm: 4400, widthMm: 1830, wheelbaseMm: 2630 },
  'jaecoo/j7': { segment: 'C-SUV', seats: 5, lengthMm: 4500, widthMm: 1865, wheelbaseMm: 2672, groundClearanceMm: 200 },
  // Ford / Honda / Nissan / Suzuki / Volvo / Audi / BMW / Mercedes
  'ford/puma': { segment: 'B-SUV', seats: 5, euroNcapStars: 5, lengthMm: 4186, widthMm: 1805, wheelbaseMm: 2588 },
  'ford/focus': { segment: 'C-Sedan', seats: 5, euroNcapStars: 5, lengthMm: 4647, widthMm: 1825, wheelbaseMm: 2700 },
  'ford/kuga': { segment: 'C-SUV', seats: 5, euroNcapStars: 5, lengthMm: 4604, widthMm: 1882, wheelbaseMm: 2711, groundClearanceMm: 190 },
  'honda/civic': { segment: 'C-Sedan', seats: 5, euroNcapStars: 5, lengthMm: 4674, widthMm: 1802, wheelbaseMm: 2735 },
  'honda/hr-v': { segment: 'B/C-SUV', seats: 5, euroNcapStars: 4, lengthMm: 4340, widthMm: 1790, wheelbaseMm: 2610, groundClearanceMm: 188 },
  'honda/zr-v': { segment: 'C-SUV', seats: 5, euroNcapStars: 4, lengthMm: 4568, widthMm: 1840, wheelbaseMm: 2657, groundClearanceMm: 180 },
  'honda/cr-v': { segment: 'D-SUV', seats: 5, euroNcapStars: 5, lengthMm: 4706, widthMm: 1866, wheelbaseMm: 2701, groundClearanceMm: 190 },
  'nissan/juke': { segment: 'B-Crossover', seats: 5, euroNcapStars: 5, lengthMm: 4210, widthMm: 1800, wheelbaseMm: 2636 },
  'nissan/qashqai': { segment: 'C-SUV', seats: 5, euroNcapStars: 5, lengthMm: 4425, widthMm: 1835, wheelbaseMm: 2665, groundClearanceMm: 180 },
  'nissan/x-trail': { segment: 'D-SUV', seats: 7, euroNcapStars: 5, lengthMm: 4680, widthMm: 1840, wheelbaseMm: 2705, groundClearanceMm: 205 },
  'suzuki/swift': { segment: 'B-Hatchback', seats: 5, lengthMm: 3860, widthMm: 1735, wheelbaseMm: 2450 },
  'suzuki/vitara': { segment: 'B-SUV', seats: 5, lengthMm: 4175, widthMm: 1775, wheelbaseMm: 2500, groundClearanceMm: 185 },
  'suzuki/s-cross': { segment: 'C-Crossover', seats: 5, lengthMm: 4300, widthMm: 1785, wheelbaseMm: 2600, groundClearanceMm: 175 },
  'volvo/ex30': { segment: 'B-SUV EV', seats: 5, euroNcapStars: 5, lengthMm: 4233, widthMm: 1837, wheelbaseMm: 2650, groundClearanceMm: 171 },
  'volvo/xc40': { segment: 'C-SUV', seats: 5, euroNcapStars: 5, lengthMm: 4440, widthMm: 1863, wheelbaseMm: 2702, groundClearanceMm: 205 },
  'volvo/xc60': { segment: 'D-SUV', seats: 5, euroNcapStars: 5, lengthMm: 4708, widthMm: 1902, wheelbaseMm: 2865, groundClearanceMm: 211 },
  'volvo/xc90': { segment: 'E-SUV', seats: 7, euroNcapStars: 5, lengthMm: 4953, widthMm: 1923, wheelbaseMm: 2984, groundClearanceMm: 227 },
  'audi/a3-sedan': { segment: 'C-Sedan Premium', seats: 5, euroNcapStars: 5, lengthMm: 4504, widthMm: 1816, wheelbaseMm: 2630 },
  'audi/a3-sportback': { segment: 'C-Hatchback Premium', seats: 5, euroNcapStars: 5, lengthMm: 4352, widthMm: 1816, wheelbaseMm: 2630 },
  'audi/q3': { segment: 'C-SUV Premium', seats: 5, euroNcapStars: 5, lengthMm: 4484, widthMm: 1849, wheelbaseMm: 2680 },
  'bmw/1-serisi': { segment: 'C-Hatchback Premium', seats: 5, lengthMm: 4361, widthMm: 1800, wheelbaseMm: 2670 },
  'bmw/3-serisi': { segment: 'D-Sedan Premium', seats: 5, euroNcapStars: 5, lengthMm: 4713, widthMm: 1827, wheelbaseMm: 2851 },
  'bmw/x1': { segment: 'C-SUV Premium', seats: 5, euroNcapStars: 5, lengthMm: 4500, widthMm: 1845, wheelbaseMm: 2692, groundClearanceMm: 205 },
  'mercedes-benz/c-serisi': { segment: 'D-Sedan Premium', seats: 5, euroNcapStars: 5, lengthMm: 4751, widthMm: 1820, wheelbaseMm: 2865 },
  'cupra/formentor': { segment: 'C-Crossover', seats: 5, euroNcapStars: 5, lengthMm: 4451, widthMm: 1839, wheelbaseMm: 2680 },
  'cupra/terramar': { segment: 'C-SUV', seats: 5, lengthMm: 4519, widthMm: 1869, wheelbaseMm: 2680 },
};

function inferSegment(
  bodyType: BodyType | null | undefined,
  vehicleCategory: VehicleCategory | string,
  hasElectricOnly: boolean
): string {
  if (vehicleCategory === 'Ticari') {
    if (bodyType === 'Pickup') return 'Pick-Up (Ticari)';
    if (bodyType === 'Panelvan') return 'Ticari Van';
    if (bodyType === 'MPV') return 'Yolcu Van';
    return 'Hafif Ticari';
  }
  const evSuffix = hasElectricOnly ? ' EV' : '';
  switch (bodyType) {
    case 'SUV':
      return `SUV${evSuffix}`;
    case 'Crossover':
      return `Crossover${evSuffix}`;
    case 'Sedan':
      return `Sedan${evSuffix}`;
    case 'Hatchback':
      return `Hatchback${evSuffix}`;
    case 'StationWagon':
      return `Station Wagon${evSuffix}`;
    case 'Coupe':
      return `Coupé${evSuffix}`;
    case 'Cabrio':
      return `Cabrio${evSuffix}`;
    case 'MPV':
      return `MPV${evSuffix}`;
    case 'Pickup':
      return 'Pick-Up';
    default:
      return `Otomobil${evSuffix}`;
  }
}

export function estimateRichModelSpecs(params: {
  brandSlug: string;
  modelSlug: string;
  bodyType: BodyType | null | undefined;
  vehicleCategory: VehicleCategory | string;
  fuels: Array<string | null | undefined>;
}): RichModelMetadata {
  const key = `${params.brandSlug}/${params.modelSlug}`.toLowerCase();
  const exact = EXACT_CATALOG_SPECS[key];
  const w = BRAND_WARRANTIES[params.brandSlug.toLowerCase()] ?? { years: 2, km: null };

  const validFuels = params.fuels.filter((f): f is string => Boolean(f));
  const hasElectricOnly = validFuels.length > 0 && validFuels.every((f) => f === 'Elektrik');
  const hasElectrified = validFuels.some((f) => f === 'Elektrik' || f === 'Hybrid');

  const segment = exact?.segment ?? inferSegment(params.bodyType, params.vehicleCategory, hasElectricOnly);
  const seats =
    exact?.seats ??
    (params.bodyType === 'Panelvan'
      ? 3
      : params.bodyType === 'MPV' && /minib[üu]s|8\+1|traveller|verso|caravelle|staria/i.test(params.modelSlug)
        ? 9
        : 5);

  return {
    segment,
    seats,
    warrantyYears: w.years,
    warrantyKm: w.km,
    batteryWarrantyYears: hasElectrified ? w.batteryYears ?? 8 : null,
    batteryWarrantyKm: hasElectrified ? (w.batteryKm === undefined ? 160_000 : w.batteryKm) : null,
    euroNcapStars: exact?.euroNcapStars ?? null,
    lengthMm: exact?.lengthMm ?? null,
    widthMm: exact?.widthMm ?? null,
    wheelbaseMm: exact?.wheelbaseMm ?? null,
    groundClearanceMm: exact?.groundClearanceMm ?? null,
  };
}

function inferDrivetrain(brandSlug: string, modelSlug: string, text: string, fuel: string): string {
  if (
    /\b(?:4x4|4wd|awd|xdrive|quattro|4matic|4motion|allgrip|e-four|4more|dual motor)\b/i.test(text) ||
    /dört çeker|4 çeker/i.test(text)
  ) {
    return '4x4 (AWD)';
  }
  if (/\b(?:rwd|arkadan)\b/i.test(text)) {
    return 'Arkadan İtiş';
  }
  if (fuel === 'Elektrik') {
    if (
      brandSlug === 'tesla' ||
      brandSlug === 'porsche' ||
      (brandSlug === 'togg' && !text.includes('4more')) ||
      (brandSlug === 'volkswagen' && /id\.?[3457]/i.test(modelSlug)) ||
      (brandSlug === 'volvo' && /ex30|ex40/i.test(modelSlug)) ||
      (brandSlug === 'hyundai' && /ioniq/i.test(modelSlug)) ||
      (brandSlug === 'kia' && /ev6|ev9/i.test(modelSlug))
    ) {
      return 'Arkadan İtiş';
    }
  }
  if (
    brandSlug === 'bmw' &&
    !/^(?:1-serisi|2-serisi-active|x1|x2)/i.test(modelSlug)
  ) {
    return 'Arkadan İtiş';
  }
  return 'Önden Çekiş';
}

function inferGearboxLabel(text: string, gear: GearType | string | null | undefined, fuel: string): string {
  if (fuel === 'Elektrik') return 'Tek Oranlı Otomatik';
  if (/e-?cvt|ecvt|multidrive|i-?mmd/i.test(text)) return 'e-CVT Otomatik';
  if (/xtronic|cvt/i.test(text)) return 'CVT Otomatik';
  if (/9g-?tronic/i.test(text)) return '9 İleri Otomatik';
  if (/eat8|tiptronic|steptronic|8g/i.test(text)) return '8 İleri Tam Otomatik';
  if (/dsg|s[\s-]?tronic/i.test(text)) return /phev|e-hybrid/i.test(text) ? '6 İleri Çift Kavrama' : '7 İleri Çift Kavrama';
  if (/dct|edc|edcs|powershift/i.test(text)) return 'Çift Kavrama Otomatik';
  if (gear === 'Manuel') {
    return /\b(?:65|70|75|80|85|90)\s*(?:hp|bg|ps)?\b/i.test(text) ? '5 İleri Manuel' : '6 İleri Manuel';
  }
  return gear === 'Otomatik' ? 'Otomatik Şanzıman' : 'Manuel Şanzıman';
}

interface TierHighlightRule {
  pattern: RegExp;
  highlights: string[];
}

const TRIM_TIER_RULES: TierHighlightRule[] = [
  // Dacia / Renault group
  {
    pattern: /\bexpression\b/i,
    highlights: ['Dijital gösterge & 10" multimedya ekranı', 'LED far grubu ve geri görüş sensörleri', 'Şerit takip, acil frenleme & hız sabitleyici'],
  },
  {
    pattern: /\bextreme\b/i,
    highlights: ['Bakır detaylar, modüler tavan barları & silinebilir döşeme', 'Arazi/yol sürüş modları ve 18" siyah jantlar', 'Anahtarsız giriş, otomatik klima & geri görüş kamerası'],
  },
  {
    pattern: /\bjourney\b/i,
    highlights: ['Expression üzerine 18" jant & elektrikli park freni', '360° çevre görüş kamerası & kör nokta uyarısı', 'Otomatik klima, kablosuz şarj & anahtarsız giriş'],
  },
  {
    pattern: /\bevolution\b/i,
    highlights: ['Dijital sürücü ekranı & kablosuz CarPlay', 'Full LED Pure Vision ön farlar', 'Gelişmiş sürüş destek ve arka park sensörleri'],
  },
  {
    pattern: /\btechno\b/i,
    highlights: ['OpenR Link multimedya & kablosuz şarj ünitesi', 'Multi-Sense sürüş modları & eller serbest kart', 'Çift bölgeli otomatik klima ve geri görüş kamerası'],
  },
  {
    pattern: /\besprit\s+alpine\b/i,
    highlights: ['Alpine spor gövde kiti, Alcantara detaylar & özel jantlar', 'Adaptif hız sabitleyici & şerit ortalama asistanı', 'Elektrikli/ısıtmalı ön koltuklar ve ambiyans aydınlatma'],
  },
  // Fiat
  {
    pattern: /\beasy\b/i,
    highlights: ['Klima, hız sabitleyici ve Bluetooth bağlantı', 'Acil fren destek sistemi ve şerit takip', 'Elektrikli ön/arka camlar ve gündüz LED’leri'],
  },
  {
    pattern: /\burban\b/i,
    highlights: ['7"/10" dokunmatik ekran & Apple CarPlay / Android Auto', 'Dijital otomatik klima ve deri direksiyon', 'Alaşım jantlar, sis farları ve arka park sensörü'],
  },
  {
    pattern: /\blounge\b/i,
    highlights: ['Urban üzerine anahtarsız giriş & çalıştırma', 'Geri görüş kamerası, kablosuz şarj & kör nokta uyarısı', '17" elmas kesim jantlar ve full LED farlar'],
  },
  {
    pattern: /\blimited\b/i,
    highlights: ['Isıtmalı ön koltuklar ve gelişmiş ADAS sürüş paketi', 'Adaptif hız sabitleyici ve krom dış trim detayları', 'Üst seviye iç döşeme ve tam dijital kokpit'],
  },
  // VW / Skoda / Audi / Seat
  {
    pattern: /\bimpression\b/i,
    highlights: ['Dijital gösterge paneli ve dokunmatik bilgi-eğlence', 'LED ön ve arka aydınlatma grubu', 'Şerit takip asistanı ve acil fren desteği'],
  },
  {
    pattern: /\blife\b/i,
    highlights: ['Kablosuz App-Connect & dijital otomatik klima', 'Park sensörleri, hız sabitleyici ve alaşım jantlar', 'Kararan iç dikiz aynası ve katlanır yan aynalar'],
  },
  {
    pattern: /\bstyle\b|\belegance\b/i,
    highlights: ['Life üzerine Matrix/IQ.Light LED ve ambiyans aydınlatma', 'Anahtarsız giriş, geri görüş kamerası ve 17"/18" jantlar', 'Adaptif hız sabitleyici & Travel Assist paketi'],
  },
  {
    pattern: /\br-line\b|\bmonte\s+carlo\b|\bs\s*line\b|\bgt-line\b|\bst-line\b|\bm\s+sport\b|\bamg\b/i,
    highlights: ['Sportif dış tasarım kiti, büyük alaşım jantlar & spor koltuklar', 'Progresif direksiyon & spor süspansiyon kalibrasyonu', 'Tam dijital kokpit, ambiyans aydınlatma & gelişmiş sürüş asistanı'],
  },
  {
    pattern: /\bprestige\b|\bultimate\b|\bexcellence\b|\bluxury\b|\bpassion\b/i,
    highlights: ['360° kamera, adaptif sürüş asistanı ve head-up ekran', 'Isıtmalı / elektrikli koltuklar ve premium ses sistemi', 'Elektrikli bagaj kapağı ve üst seviye iç malzeme kalitesi'],
  },
  // Peugeot / Opel / Citroen
  {
    pattern: /\ballure\b|\bgs\b|\bplus\b/i,
    highlights: ['Gelişmiş dijital i-Cockpit / Pure Panel çift ekran', 'Geri görüş kamerası, anahtarsız giriş ve 17"/18" jantlar', 'Çift bölgeli otomatik klima ve kablosuz akıllı telefon yansıtma'],
  },
  {
    pattern: /\bgt\b|\bmax\b/i,
    highlights: ['Allure/Plus üzerine Matrix LED farlar ve özel spor tasarım', '360° kamera, adaptif hız sabitleyici ve kör nokta uyarısı', 'Alcantara/deri spor koltuklar ve premium iç aydınlatma'],
  },
  // Toyota
  {
    pattern: /\bdream\b/i,
    highlights: ['Toyota Safety Sense 3 aktif güvenlik paketi', 'Çift bölgeli otomatik klima ve kablosuz Apple CarPlay', 'Geri görüş kamerası, dijital gösterge ve adaptif hız sabitleyici'],
  },
  {
    pattern: /\bflame\b/i,
    highlights: ['Dream üzerine 17"/18" alaşım jantlar ve akıllı giriş sistemi', 'Kablosuz şarj ünitesi, yağmur sensörü & karartılmış arka camlar', 'Otomatik katlanır yan aynalar ve ambiyans aydınlatma'],
  },
  // Hyundai / Kia
  {
    pattern: /\bprime\b/i,
    highlights: ['10.25" multimedya ekranı & dijital gösterge paneli', 'Şerit takip, ön çarpışma önleme ve geri görüş kamerası', 'Otomatik klima ve LED gündüz sürüş farları'],
  },
  {
    pattern: /\belite\b|\bprogressive\b/i,
    highlights: ['Sunroof/cam tavan seçenekli üst donanım ve 17"/18" jantlar', 'Isıtmalı ön koltuklar, anahtarsız çalıştırma & kablosuz şarj', 'Kör nokta çarpışma önleme ve akıllı hız sabitleyici'],
  },
  // Togg
  {
    pattern: /\bv1\b/i,
    highlights: ['Uçtan uca 41.2" dijital kokpit ekranı & Trumore akıllı sistem', 'Kablosuz güncellemeler (OTA) ve adaptif hız sabitleyici', 'Çift bölgeli iklimlendirme ve gelişmiş kamera/radar güvenliği'],
  },
  {
    pattern: /\bv2\b/i,
    highlights: ['V1 üzerine elektrikli hafızalı & ısıtmalı ön koltuklar', 'Elektrikli bagaj kapağı, çevre görüş kamerası ve 19" jantlar', 'Suni deri iç döşeme, kablosuz şarj ve kör nokta uyarısı'],
  },
];

function buildTrimHighlights(params: {
  trimName: string;
  rawName?: string | null;
  engine?: string | null;
  fuel: string;
  gearboxLabel: string;
  drivetrain: string;
  powerHp: number;
  dcChargeKw: number | null;
  dcChargeTimeMin: number | null;
  vehicleCategory: VehicleCategory | string;
}): string[] {
  const combined = `${params.trimName} ${params.rawName ?? ''} ${params.engine ?? ''}`;
  const out: string[] = [];

  for (const rule of TRIM_TIER_RULES) {
    if (rule.pattern.test(combined)) {
      out.push(...rule.highlights.slice(0, 2));
      break;
    }
  }

  // Fallback generic tier descriptions if no brand-specific tier keyword matched
  if (out.length === 0) {
    if (params.vehicleCategory === 'Ticari') {
      out.push('Yük / yolcu odaklı güçlendirilmiş şasi ve süspansiyon');
      out.push('Hız sabitleyici, klima ve arka park destek sensörleri');
    } else {
      out.push('Dokunmatik multimedya, Apple CarPlay / Android Auto uyumu');
      out.push('Şerit takip, acil fren desteği ve hız sabitleyici');
    }
  }

  // Add concrete powertrain differentiating bullet (always kept as item 3 when two trims share a name)
  if (params.fuel === 'Elektrik') {
    const chargeTxt =
      params.dcChargeKw && params.dcChargeTimeMin
        ? `${params.dcChargeKw} kW DC hızlı şarj (~${params.dcChargeTimeMin} dk %20–80)`
        : 'Sessiz tek oranlı elektrikli sürüş';
    out.push(`${params.powerHp} BG elektrik motor · ${params.drivetrain} · ${chargeTxt}`);
  } else if (params.fuel === 'Hybrid') {
    const isMild = /mild|mhev|48v/i.test(combined);
    const kind = /phev|plug-in|dm-i|e-hybrid/i.test(combined)
      ? 'Şarj edilebilir (PHEV)'
      : isMild
        ? '48V Mild Hybrid (MHEV)'
        : 'Kendi kendini şarj eden Tam Hibrit';
    out.push(`${kind} · ${params.powerHp} BG · ${params.gearboxLabel}`);
  } else {
    out.push(`${params.powerHp} BG motor · ${params.gearboxLabel} · ${params.drivetrain}`);
  }

  return out.slice(0, 3);
}

export function estimateRichTrimSpecs(params: {
  brandSlug: string;
  modelSlug: string;
  trimName: string;
  rawName?: string | null;
  engine?: string | null;
  fuel?: FuelType | string | null;
  gear?: GearType | string | null;
  powerHp: number;
  dcChargeKw: number | null;
  vehicleCategory: VehicleCategory | string;
}): RichTrimMetadata {
  const fuel = (params.fuel ?? 'Benzin').toString();
  const text = `${params.trimName} ${params.rawName ?? ''} ${params.engine ?? ''}`;

  const drivetrain = inferDrivetrain(params.brandSlug, params.modelSlug, text, fuel);
  const gearboxLabel = inferGearboxLabel(text, params.gear, fuel);

  let torqueNm: number;
  if (fuel === 'Elektrik') {
    torqueNm = Math.max(120, Math.round(params.powerHp * 1.48 / 5) * 5);
  } else if (fuel === 'Dizel') {
    torqueNm = Math.max(200, Math.round(params.powerHp * 2.25 / 5) * 5);
  } else if (fuel === 'Hybrid') {
    torqueNm = Math.max(190, Math.round(params.powerHp * 1.65 / 5) * 5);
  } else {
    torqueNm = Math.max(100, Math.round(params.powerHp * 1.58 / 5) * 5);
  }

  const topSpeedKmh =
    fuel === 'Elektrik'
      ? Math.min(240, Math.max(130, 145 + Math.round(params.powerHp * 0.14)))
      : params.vehicleCategory === 'Ticari'
        ? Math.min(185, Math.max(130, 138 + Math.round(params.powerHp * 0.22)))
        : Math.min(290, Math.max(160, 165 + Math.round(params.powerHp * 0.24)));

  const dcChargeTimeMin =
    fuel === 'Elektrik' && params.dcChargeKw
      ? params.dcChargeKw >= 200
        ? 24
        : params.dcChargeKw >= 150
          ? 28
          : params.dcChargeKw >= 120
            ? 32
            : 36
      : null;

  const acChargeKw =
    fuel === 'Elektrik'
      ? /22\s*kw/i.test(text) || ['renault', 'togg', 'mercedes-benz'].includes(params.brandSlug)
        ? 22
        : 11
      : /phev|plug-in|dm-i|e-hybrid/i.test(text)
        ? 7.4
        : null;

  const highlights = buildTrimHighlights({
    trimName: params.trimName,
    rawName: params.rawName,
    engine: params.engine,
    fuel,
    gearboxLabel,
    drivetrain,
    powerHp: params.powerHp,
    dcChargeKw: params.dcChargeKw,
    dcChargeTimeMin,
    vehicleCategory: params.vehicleCategory,
  });

  return {
    torqueNm,
    topSpeedKmh,
    drivetrain,
    gearboxLabel,
    dcChargeTimeMin,
    acChargeKw,
    highlights,
  };
}

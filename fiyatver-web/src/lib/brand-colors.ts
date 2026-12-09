export interface BrandVisualTheme {
  slug: string;
  /** Matches the actual visual color of the logo image pixels (silver-chrome for chrome/white emblems) */
  primary: string;
  isWide?: boolean;
  /** True ONLY for official monochrome brand marks (white on dark, black on light) */
  adaptiveMono?: boolean;
}

const NAME_ALIASES: Record<string, string> = {
  'citroën ticari': 'citroen',
  'citroen ticari': 'citroen',
  'fiat professional': 'fiat',
  'ford trucks': 'ford',
  'ford otosan': 'ford',
  'mercedes-benz ticari': 'mercedes-benz',
  'volkswagen ticari': 'volkswagen',
  'vw ticari': 'volkswagen',
  'renault trucks': 'renault',
  'peugeot ticari': 'peugeot',
  'hyundai ticari': 'hyundai',
  'toyota ticari': 'toyota',
  'opel ticari': 'opel',
  'ds automobiles': 'ds-automobiles',
  ds: 'ds-automobiles',
  vw: 'volkswagen',
};

const SLUG_ALIASES: Record<string, string> = {
  vw: 'volkswagen',
  ds: 'ds-automobiles',
  'citro-n': 'citroen',
  ssangyong: 'kgm',
};

export const BRAND_VISUAL_THEMES: Record<string, BrandVisualTheme> = {
  // Chromatic / Colored OEM emblems -> ambiance matches the logo's actual color
  'alfa-romeo': { slug: 'alfa-romeo', primary: '#C8102E' },
  alpine: { slug: 'alpine', primary: '#0072CE', isWide: true },
  bmw: { slug: 'bmw', primary: '#1C69D4' },
  byd: { slug: 'byd', primary: '#E60012', isWide: true },
  cupra: { slug: 'cupra', primary: '#D08A5E' },
  dacia: { slug: 'dacia', primary: '#7B8566', isWide: true },
  fiat: { slug: 'fiat', primary: '#FE142F' },
  ford: { slug: 'ford', primary: '#1D56B8', isWide: true },
  isuzu: { slug: 'isuzu', primary: '#FD0000', isWide: true },
  jeep: { slug: 'jeep', primary: '#65753C', isWide: true },
  'land-rover': { slug: 'land-rover', primary: '#15803D', isWide: true },
  mg: { slug: 'mg', primary: '#C8102E' },
  porsche: { slug: 'porsche', primary: '#D4A017' },
  skoda: { slug: 'skoda', primary: '#22C55E' },
  subaru: { slug: 'subaru', primary: '#1D56B8', isWide: true },
  suzuki: { slug: 'suzuki', primary: '#EE1B24' },
  swm: { slug: 'swm', primary: '#D81E2B', isWide: true },
  tesla: { slug: 'tesla', primary: '#E82127' },
  togg: { slug: 'togg', primary: '#01C1E6', isWide: true },
  volkswagen: { slug: 'volkswagen', primary: '#2563EB' },
  volvo: { slug: 'volvo', primary: '#60A5FA' },

  // Motorcycle OEM emblems (chromatic / colored)
  aprilia: { slug: 'aprilia', primary: '#DC141E', isWide: true },
  bajaj: { slug: 'bajaj', primary: '#0953A0', isWide: true },
  gasgas: { slug: 'gasgas', primary: '#CB0D25' },
  hero: { slug: 'hero', primary: '#EE2226', isWide: true },
  husqvarna: { slug: 'husqvarna', primary: '#2563EB', isWide: true },
  kanuni: { slug: 'kanuni', primary: '#E2211C', isWide: true },
  ktm: { slug: 'ktm', primary: '#F97316', isWide: true },
  kymco: { slug: 'kymco', primary: '#E50012', isWide: true },
  mondial: { slug: 'mondial', primary: '#005499', isWide: true },
  'moto-guzzi': { slug: 'moto-guzzi', primary: '#C08A4B', isWide: true },
  piaggio: { slug: 'piaggio', primary: '#007EBD' },
  rks: { slug: 'rks', primary: '#E71C23', isWide: true },
  sym: { slug: 'sym', primary: '#EB0029', isWide: true },
  vespa: { slug: 'vespa', primary: '#3B5BDB', isWide: true },
  yamaha: { slug: 'yamaha', primary: '#E60012', isWide: true },

  // Pure Chrome / Silver / Monochrome OEM emblems -> clean metallic silver-chrome ambiance
  audi: { slug: 'audi', primary: '#CBD5E1', isWide: true },
  chery: { slug: 'chery', primary: '#CBD5E1', isWide: true },
  citroen: { slug: 'citroen', primary: '#CBD5E1' },
  'ds-automobiles': { slug: 'ds-automobiles', primary: '#CBD5E1' },
  honda: { slug: 'honda', primary: '#CBD5E1' },
  hyundai: { slug: 'hyundai', primary: '#CBD5E1' },
  jaecoo: { slug: 'jaecoo', primary: '#CBD5E1', isWide: true, adaptiveMono: true },
  kgm: { slug: 'kgm', primary: '#CBD5E1', adaptiveMono: true },
  kia: { slug: 'kia', primary: '#CBD5E1', isWide: true, adaptiveMono: true },
  lexus: { slug: 'lexus', primary: '#CBD5E1' },
  maxus: { slug: 'maxus', primary: '#CBD5E1' },
  'mercedes-benz': { slug: 'mercedes-benz', primary: '#CBD5E1' },
  microlino: { slug: 'microlino', primary: '#CBD5E1', isWide: true, adaptiveMono: true },
  mini: { slug: 'mini', primary: '#CBD5E1', isWide: true },
  nissan: { slug: 'nissan', primary: '#CBD5E1' },
  omoda: { slug: 'omoda', primary: '#CBD5E1', isWide: true, adaptiveMono: true },
  opel: { slug: 'opel', primary: '#CBD5E1', adaptiveMono: true },
  peugeot: { slug: 'peugeot', primary: '#CBD5E1' },
  renault: { slug: 'renault', primary: '#CBD5E1' },
  seat: { slug: 'seat', primary: '#CBD5E1' },
  toyota: { slug: 'toyota', primary: '#CBD5E1' },

  // Motorcycle OEM emblems (official monochrome: white on dark, black on light)
  benelli: { slug: 'benelli', primary: '#CBD5E1', isWide: true, adaptiveMono: true },
  cfmoto: { slug: 'cfmoto', primary: '#CBD5E1', isWide: true, adaptiveMono: true },
  kuba: { slug: 'kuba', primary: '#CBD5E1', isWide: true, adaptiveMono: true },
  voge: { slug: 'voge', primary: '#CBD5E1', isWide: true, adaptiveMono: true },
};

export function resolveBrandLogoSlug(name: string, slug: string): string {
  const cleanSlug = (slug || '').toLowerCase().trim();
  if (BRAND_VISUAL_THEMES[cleanSlug]) return cleanSlug;
  if (SLUG_ALIASES[cleanSlug]) return SLUG_ALIASES[cleanSlug];

  const nameLower = (name || '').toLowerCase().trim();
  if (NAME_ALIASES[nameLower]) return NAME_ALIASES[nameLower];

  const firstWord = nameLower.split(/[\s-]/)[0];
  if (BRAND_VISUAL_THEMES[firstWord]) return firstWord;
  if (SLUG_ALIASES[firstWord]) return SLUG_ALIASES[firstWord];

  return cleanSlug;
}

export function getBrandTheme(name: string, slug: string): BrandVisualTheme {
  const resolved = resolveBrandLogoSlug(name, slug);
  return (
    BRAND_VISUAL_THEMES[resolved] ?? {
      slug: resolved,
      primary: '#CBD5E1',
    }
  );
}

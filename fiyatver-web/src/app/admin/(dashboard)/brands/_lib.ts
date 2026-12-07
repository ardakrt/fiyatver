/** Shared helpers for the brand and model admin pages (safe for server and client). */

export const SITE_HOST = 'fiyatver.ardakaratas.com.tr';

const TR_MAP: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };

/** Mirrors the server-side slug generation in `actions.ts` (used for live previews). */
export function slugify(input: string): string {
  return input
    .toLocaleLowerCase('tr-TR')
    .replace(/[çğıöşüâîû]/g, (c) => TR_MAP[c] ?? c)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/** Public catalog path of a brand. Motorcycle-only brands live under /motosiklet. */
export function brandPublicPath(slug: string, motorcycleOnly: boolean): string {
  return `/${motorcycleOnly ? 'motosiklet' : 'fiyatlar'}/${slug}`;
}

export function modelPublicPath(brandSlug: string, modelSlug: string, category: string): string {
  return `/${category === 'Motosiklet' ? 'motosiklet' : 'fiyatlar'}/${brandSlug}/${modelSlug}`;
}

export const CATEGORY_ORDER = ['Binek', 'Ticari', 'Motosiklet'] as const;
export type Category = (typeof CATEGORY_ORDER)[number];

/** Short lowercase labels for count badges ("28 binek"). */
export const CATEGORY_SHORT: Record<Category, string> = { Binek: 'binek', Ticari: 'ticari', Motosiklet: 'motosiklet' };

export const MOTO_BODIES = ['Scooter', 'Naked', 'Supersport', 'Touring', 'Enduro', 'Cruiser', 'Commuter', 'ATV', 'Cross', 'Moped'] as const;
export const CAR_BODIES = ['SUV', 'Sedan', 'Hatchback', 'Crossover', 'StationWagon', 'Coupe', 'Cabrio', 'MPV', 'Pickup', 'Panelvan', 'Combi'] as const;

export function bodiesFor(category: string): readonly string[] {
  return category === 'Motosiklet' ? MOTO_BODIES : CAR_BODIES;
}

export function isValidCampaign(amount: number, campaign: number | null | undefined): boolean {
  return Boolean(campaign && campaign > 0 && campaign < amount);
}

export function fmtRange(min: number | null, max: number | null, fmt: (v: number) => string): string {
  if (min === null || max === null) return '—';
  return min === max ? fmt(min) : `${fmt(min)} – ${fmt(max)}`;
}

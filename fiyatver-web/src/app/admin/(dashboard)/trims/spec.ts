import { FUEL_LABEL, fmtNum } from '../_lib/format';

export const GEAR_LABEL: Record<string, string> = { Manuel: 'Manuel', Otomatik: 'Otomatik' };

export const FUEL_OPTIONS = ['Benzin', 'Dizel', 'Hybrid', 'Elektrik'].map((v) => ({ value: v, label: FUEL_LABEL[v] ?? v }));
export const GEAR_OPTIONS = ['Manuel', 'Otomatik'].map((v) => ({ value: v, label: GEAR_LABEL[v] ?? v }));

export interface SpecInput {
  engine?: string | null;
  fuel?: string | null;
  gear?: string | null;
  powerHp?: number | null;
  wltpRangeKm?: number | null;
}

/** One compact line: "1.5 TSI · Benzin · Otomatik · 150 hp · 420 km menzil" or "—". */
export function specLine(t: SpecInput): string {
  const parts = [
    t.engine?.trim() || null,
    t.fuel ? FUEL_LABEL[t.fuel] ?? t.fuel : null,
    t.gear ? GEAR_LABEL[t.gear] ?? t.gear : null,
    t.powerHp ? `${fmtNum(t.powerHp)} hp` : null,
    t.fuel === 'Elektrik' && t.wltpRangeKm ? `${fmtNum(t.wltpRangeKm)} km menzil` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : '—';
}

/** Search text that finds a trim on /admin/trims (brand, model and trim words AND-matched). */
export function trimSearchHref(modelName: string, trimName: string): string {
  return `/admin/trims?q=${encodeURIComponent(`${modelName} ${trimName}`.trim())}`;
}

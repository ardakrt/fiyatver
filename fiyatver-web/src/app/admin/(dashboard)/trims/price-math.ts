/** Client-safe copies of the effective-price rules in `_lib/queries.ts` (which imports Prisma). */
export function effectivePriceOf(amount: number | null | undefined, campaign: number | null | undefined): number | null {
  if (!amount || amount <= 0) return null;
  return campaign && campaign > 0 && campaign < amount ? campaign : amount;
}

export function pctOf(prev: number | null | undefined, next: number | null | undefined): number | null {
  if (!prev || !next || prev <= 0) return null;
  return ((next - prev) / prev) * 100;
}

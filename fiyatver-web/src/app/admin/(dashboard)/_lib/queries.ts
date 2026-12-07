import { prisma } from '@/lib/prisma';

/** Effective price = valid campaign price if it undercuts list price, else list price. */
export function effectivePrice(amount: number | null | undefined, campaign: number | null | undefined): number | null {
  if (!amount || amount <= 0) return null;
  return campaign && campaign > 0 && campaign < amount ? campaign : amount;
}

export interface LatestPrice {
  trimId: string;
  amount: number;
  campaignAmount: number | null;
  date: Date;
  prevAmount: number | null;
  prevCampaignAmount: number | null;
  prevDate: Date | null;
}

/** Latest and previous price row for every trim that has prices (single query). */
export async function getLatestPrices(trimIds?: string[]): Promise<Map<string, LatestPrice>> {
  if (trimIds && trimIds.length === 0) return new Map();
  const rows = trimIds
    ? await prisma.$queryRaw<LatestPrice[]>`
        WITH ranked AS (
          SELECT "trimId", amount, "campaignAmount", date,
                 row_number() OVER (PARTITION BY "trimId" ORDER BY date DESC, "createdAt" DESC) AS rn
          FROM "Price" WHERE "trimId" = ANY(${trimIds}::text[])
        )
        SELECT "trimId",
               max(amount) FILTER (WHERE rn = 1) AS amount,
               max("campaignAmount") FILTER (WHERE rn = 1) AS "campaignAmount",
               max(date) FILTER (WHERE rn = 1) AS date,
               max(amount) FILTER (WHERE rn = 2) AS "prevAmount",
               max("campaignAmount") FILTER (WHERE rn = 2) AS "prevCampaignAmount",
               max(date) FILTER (WHERE rn = 2) AS "prevDate"
        FROM ranked WHERE rn <= 2 GROUP BY "trimId"`
    : await prisma.$queryRaw<LatestPrice[]>`
        WITH ranked AS (
          SELECT "trimId", amount, "campaignAmount", date,
                 row_number() OVER (PARTITION BY "trimId" ORDER BY date DESC, "createdAt" DESC) AS rn
          FROM "Price"
        )
        SELECT "trimId",
               max(amount) FILTER (WHERE rn = 1) AS amount,
               max("campaignAmount") FILTER (WHERE rn = 1) AS "campaignAmount",
               max(date) FILTER (WHERE rn = 1) AS date,
               max(amount) FILTER (WHERE rn = 2) AS "prevAmount",
               max("campaignAmount") FILTER (WHERE rn = 2) AS "prevCampaignAmount",
               max(date) FILTER (WHERE rn = 2) AS "prevDate"
        FROM ranked WHERE rn <= 2 GROUP BY "trimId"`;
  return new Map(rows.map((r) => [r.trimId, r]));
}

export interface PriceChange {
  priceId: string;
  trimId: string;
  date: Date;
  prev: number;
  next: number;
  pct: number;
  trimName: string;
  modelId: string;
  modelName: string;
  modelImage: string | null;
  brandName: string;
  brandSlug: string;
}

/** Price changes (effective price differs from the previous row of the same trim), newest first. */
export async function getPriceChanges(opts: { sinceDays?: number; limit?: number; minAbsPct?: number } = {}): Promise<PriceChange[]> {
  const since = new Date(Date.now() - (opts.sinceDays ?? 3650) * 86_400_000);
  const limit = opts.limit ?? 50;
  const minAbs = opts.minAbsPct ?? 0;
  const rows = await prisma.$queryRaw<
    Array<{ priceId: string; trimId: string; date: Date; prev: number; next: number }>
  >`
    WITH eff AS (
      SELECT id, "trimId", date, "createdAt",
             CASE WHEN "campaignAmount" > 0 AND "campaignAmount" < amount THEN "campaignAmount" ELSE amount END AS price
      FROM "Price"
    ), lagged AS (
      SELECT id, "trimId", date, price,
             lag(price) OVER (PARTITION BY "trimId" ORDER BY date, "createdAt") AS prev
      FROM eff
    )
    SELECT id AS "priceId", "trimId", date, prev, price AS next
    FROM lagged
    WHERE prev IS NOT NULL AND prev > 0 AND price <> prev AND date >= ${since}
      AND abs((price - prev) / prev) * 100 >= ${minAbs}
    ORDER BY date DESC
    LIMIT ${limit}`;
  if (rows.length === 0) return [];
  const trims = await prisma.trim.findMany({
    where: { id: { in: [...new Set(rows.map((r) => r.trimId))] } },
    select: {
      id: true,
      name: true,
      model: { select: { id: true, name: true, imageUrl: true, brand: { select: { name: true, slug: true } } } },
    },
  });
  const byId = new Map(trims.map((t) => [t.id, t]));
  return rows.flatMap((r) => {
    const t = byId.get(r.trimId);
    if (!t) return [];
    return [
      {
        priceId: r.priceId,
        trimId: r.trimId,
        date: r.date,
        prev: Number(r.prev),
        next: Number(r.next),
        pct: ((Number(r.next) - Number(r.prev)) / Number(r.prev)) * 100,
        trimName: t.name,
        modelId: t.model.id,
        modelName: t.model.name,
        modelImage: t.model.imageUrl,
        brandName: t.model.brand.name,
        brandSlug: t.model.brand.slug,
      },
    ];
  });
}

/** Daily counts of price increases / decreases for the last `days` days (Europe/Istanbul days). */
export async function getChangeActivity(days = 14): Promise<Array<{ day: string; up: number; down: number }>> {
  const since = new Date(Date.now() - days * 86_400_000);
  const rows = await prisma.$queryRaw<Array<{ day: string; up: bigint; down: bigint }>>`
    WITH eff AS (
      SELECT "trimId", date, "createdAt",
             CASE WHEN "campaignAmount" > 0 AND "campaignAmount" < amount THEN "campaignAmount" ELSE amount END AS price
      FROM "Price"
    ), lagged AS (
      SELECT date, price, lag(price) OVER (PARTITION BY "trimId" ORDER BY date, "createdAt") AS prev FROM eff
    )
    SELECT to_char(date AT TIME ZONE 'Europe/Istanbul', 'YYYY-MM-DD') AS day,
           count(*) FILTER (WHERE price > prev) AS up,
           count(*) FILTER (WHERE price < prev) AS down
    FROM lagged
    WHERE prev IS NOT NULL AND date >= ${since}
    GROUP BY 1`;
  const map = new Map(rows.map((r) => [r.day, { up: Number(r.up), down: Number(r.down) }]));
  const out: Array<{ day: string; up: number; down: number }> = [];
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' });
  for (let i = days - 1; i >= 0; i--) {
    const key = fmt.format(new Date(Date.now() - i * 86_400_000));
    out.push({ day: key, ...(map.get(key) ?? { up: 0, down: 0 }) });
  }
  return out;
}

export type IssueKind = 'missing_image' | 'no_price' | 'no_trims' | 'suspicious_change' | 'missing_specs';

export const ISSUE_META: Record<IssueKind, { label: string; severity: 'high' | 'low'; help: string }> = {
  no_price: { label: 'Fiyatsız paket', severity: 'high', help: 'Satışta görünen ama hiç fiyat kaydı olmayan paketler.' },
  no_trims: { label: 'Paketi olmayan model', severity: 'high', help: 'Sitede listelenen ama aktif paketi bulunmayan modeller.' },
  suspicious_change: { label: 'Şüpheli fiyat değişimi', severity: 'high', help: 'Son 30 günde tek seferde %20 veya daha fazla değişen fiyatlar.' },
  missing_image: { label: 'Eksik görsel', severity: 'high', help: 'Stüdyo fotoğrafı tanımlanmamış aktif modeller.' },
  missing_specs: { label: 'Eksik teknik bilgi', severity: 'low', help: 'Yakıt, vites veya motor gücü bilgisi girilmemiş otomobil paketleri.' },
};

export async function getQualityCounts(): Promise<Record<IssueKind, number>> {
  const activeModel = { isActive: true, brand: { isActive: true } } as const;
  const [missingImage, noPrice, noTrims, missingSpecs, suspicious] = await Promise.all([
    prisma.model.count({ where: { ...activeModel, OR: [{ imageUrl: null }, { imageUrl: '' }] } }),
    prisma.trim.count({ where: { isActive: true, model: activeModel, prices: { none: {} } } }),
    prisma.model.count({ where: { ...activeModel, trims: { none: { isActive: true } } } }),
    prisma.trim.count({
      where: {
        isActive: true,
        model: { ...activeModel, vehicleCategory: { not: 'Motosiklet' } },
        OR: [{ fuel: null }, { gear: null }, { powerHp: null }],
      },
    }),
    getPriceChanges({ sinceDays: 30, limit: 500, minAbsPct: 20 }).then((r) => r.length),
  ]);
  return {
    missing_image: missingImage,
    no_price: noPrice,
    no_trims: noTrims,
    suspicious_change: suspicious,
    missing_specs: missingSpecs,
  };
}

export function highSeverityTotal(c: Record<IssueKind, number>): number {
  return (Object.keys(c) as IssueKind[]).filter((k) => ISSUE_META[k].severity === 'high').reduce((s, k) => s + c[k], 0);
}

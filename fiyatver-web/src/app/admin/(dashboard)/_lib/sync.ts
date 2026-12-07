import fs from 'node:fs/promises';
import path from 'node:path';

/** python_scrapers lives next to the web app both locally and on the server (/opt/fiyatver). */
const SCRAPER_DIR = path.join(process.cwd(), '../python_scrapers');
const DATA_DIR = path.join(SCRAPER_DIR, 'data');
const STATUS_DIR = path.join(SCRAPER_DIR, '_status');
const EXCLUDED = ['image_scraper', 'studio_image'];

/** Twice daily at 05:30 and 11:30 UTC (08:30 / 14:30 Türkiye) — mirrors fiyatver-sync.timer */
const SCHEDULE_UTC: Array<[number, number]> = [
  [5, 30],
  [11, 30],
];
export const SCHEDULE_LABEL = 'Her gün 08:30 ve 14:30';
/** A brand file older than this missed at least two scheduled runs. */
export const STALE_HOURS = 30;

export type ScraperState = 'ok' | 'err' | 'stale' | 'never';

export interface ScraperRow {
  file: string;
  key: string; // normalised brand key, e.g. "alfaromeo"
  label: string;
  state: ScraperState;
  dataUpdatedAt: string | null;
  rows: number | null;
  lastRunAt: string | null;
  lastSuccessAt: string | null;
  durationSec: number | null;
  error: string | null;
  retried: boolean;
}

export interface SyncRun {
  startedAt: string;
  finishedAt: string;
  source: 'timer' | 'panel' | 'manual' | string;
  scope: string;
  total: number;
  succeeded: number;
  failed: Array<{ name: string; error: string }>;
}

export interface SyncOverview {
  scrapers: ScraperRow[];
  history: SyncRun[];
  lastRun: SyncRun | null;
  lastDataAt: string | null;
  nextRunAt: string;
  counts: { total: number; ok: number; err: number; stale: number; never: number };
}

export function brandKey(s: string): string {
  return s
    .toLocaleLowerCase('tr-TR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i')
    .replace(/[^a-z0-9]/g, '');
}

function labelFromFile(file: string): string {
  const base = file.replace(/_scraper\.py$/, '');
  return base
    .split('_')
    .map((p) => (/^(bmw|byd|kgm|mg|swm|ds)$/i.test(p) ? p.toUpperCase() : p.charAt(0).toUpperCase() + p.slice(1)))
    .join(' ');
}

async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await fs.readFile(file, 'utf-8')) as T;
  } catch {
    return fallback;
  }
}

export function nextScheduledRun(from: Date = new Date()): Date {
  for (let dayOffset = 0; dayOffset < 2; dayOffset++) {
    for (const [h, m] of SCHEDULE_UTC) {
      const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate() + dayOffset, h, m));
      if (d.getTime() > from.getTime()) return d;
    }
  }
  return new Date(from.getTime() + 12 * 3_600_000);
}

export async function getSyncOverview(): Promise<SyncOverview> {
  const [entries, status, history] = await Promise.all([
    fs.readdir(SCRAPER_DIR).catch(() => [] as string[]),
    readJson<{ scrapers?: Record<string, { ok: boolean; error?: string; durationSec?: number; finishedAt?: string; lastSuccessAt?: string | null; retried?: boolean }> }>(
      path.join(STATUS_DIR, 'run_status.json'),
      {}
    ),
    readJson<SyncRun[]>(path.join(STATUS_DIR, 'history.json'), []),
  ]);

  const files = entries
    .filter((f) => /^[a-z0-9_]+_scraper\.py$/.test(f) && !EXCLUDED.some((p) => f.startsWith(p)))
    .sort();

  const now = Date.now();
  const scrapers: ScraperRow[] = await Promise.all(
    files.map(async (file) => {
      const dataFile = path.join(DATA_DIR, file.replace(/_scraper\.py$/, '_data.json'));
      let dataUpdatedAt: string | null = null;
      let rows: number | null = null;
      try {
        const st = await fs.stat(dataFile);
        dataUpdatedAt = st.mtime.toISOString();
        const parsed = JSON.parse(await fs.readFile(dataFile, 'utf-8')) as unknown;
        rows = Array.isArray(parsed) ? parsed.length : null;
      } catch {
        /* no data yet */
      }
      const s = status.scrapers?.[file];
      const lastSuccessAt = s?.lastSuccessAt ?? (s?.ok ? s.finishedAt ?? null : null) ?? null;
      const freshest = lastSuccessAt ?? dataUpdatedAt;
      const ageH = freshest ? (now - new Date(freshest).getTime()) / 3_600_000 : null;

      let state: ScraperState;
      if (s && !s.ok) state = 'err';
      else if (!freshest) state = 'never';
      else if (ageH !== null && ageH > STALE_HOURS) state = 'stale';
      else state = 'ok';

      return {
        file,
        key: brandKey(file.replace(/_scraper\.py$/, '')),
        label: labelFromFile(file),
        state,
        dataUpdatedAt,
        rows,
        lastRunAt: s?.finishedAt ?? null,
        lastSuccessAt,
        durationSec: s?.durationSec ?? null,
        error: s && !s.ok ? s.error || 'Bilinmeyen hata' : null,
        retried: Boolean(s?.retried),
      };
    })
  );

  const counts = { total: scrapers.length, ok: 0, err: 0, stale: 0, never: 0 };
  for (const r of scrapers) counts[r.state] += 1;

  const lastDataAt = scrapers.reduce<string | null>((acc, r) => {
    const t = r.lastSuccessAt ?? r.dataUpdatedAt;
    return t && (!acc || t > acc) ? t : acc;
  }, null);

  const safeHistory = Array.isArray(history) ? history : [];
  return {
    scrapers,
    history: safeHistory,
    lastRun: safeHistory[0] ?? null,
    lastDataAt,
    nextRunAt: nextScheduledRun().toISOString(),
    counts,
  };
}

const TRY = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 });
const NUM = new Intl.NumberFormat('tr-TR');
const PCT = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1, minimumFractionDigits: 0 });

export function fmtTRY(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return TRY.format(Math.round(value));
}

/** ₺1,2 Mn / ₺845 B style for tight spots */
export function fmtTRYShort(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  if (Math.abs(value) >= 1_000_000) return `₺${PCT.format(value / 1_000_000)} Mn`;
  if (Math.abs(value) >= 1_000) return `₺${NUM.format(Math.round(value / 1_000))} B`;
  return fmtTRY(value);
}

export function fmtNum(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return NUM.format(value);
}

export function fmtPct(value: number | null | undefined, withSign = true): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const sign = withSign && value > 0 ? '+' : '';
  return `${sign}%${PCT.format(value)}`.replace('+%-', '-%').replace('%-', '-%');
}

export function pctChange(prev: number | null | undefined, next: number | null | undefined): number | null {
  if (!prev || !next || prev <= 0) return null;
  return ((next - prev) / prev) * 100;
}

const DATE = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Istanbul' });
const DATE_SHORT = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', timeZone: 'Europe/Istanbul' });
const DATETIME = new Intl.DateTimeFormat('tr-TR', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Istanbul',
});
const TIME = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' });

type DateLike = Date | string | number | null | undefined;
function toDate(v: DateLike): Date | null {
  if (v === null || v === undefined) return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function fmtDate(v: DateLike): string {
  const d = toDate(v);
  return d ? DATE.format(d) : '—';
}
export function fmtDateShort(v: DateLike): string {
  const d = toDate(v);
  return d ? DATE_SHORT.format(d) : '—';
}
export function fmtDateTime(v: DateLike): string {
  const d = toDate(v);
  return d ? DATETIME.format(d) : '—';
}
export function fmtTime(v: DateLike): string {
  const d = toDate(v);
  return d ? TIME.format(d) : '—';
}

/** "3 dk önce", "2 sa önce", "dün", "5 gün önce" */
export function fmtAgo(v: DateLike, now: number = Date.now()): string {
  const d = toDate(v);
  if (!d) return '—';
  const diff = Math.round((now - d.getTime()) / 1000);
  if (diff < 0) {
    const ahead = -diff;
    if (ahead < 3600) return `${Math.max(1, Math.round(ahead / 60))} dk sonra`;
    if (ahead < 86400) return `${Math.round(ahead / 3600)} sa sonra`;
    return `${Math.round(ahead / 86400)} gün sonra`;
  }
  if (diff < 60) return 'az önce';
  if (diff < 3600) return `${Math.round(diff / 60)} dk önce`;
  if (diff < 86400) return `${Math.round(diff / 3600)} sa önce`;
  const days = Math.round(diff / 86400);
  if (days === 1) return 'dün';
  if (days < 30) return `${days} gün önce`;
  return fmtDate(d);
}

export function ageHours(v: DateLike, now: number = Date.now()): number | null {
  const d = toDate(v);
  return d ? (now - d.getTime()) / 3_600_000 : null;
}

export const FUEL_LABEL: Record<string, string> = {
  Benzin: 'Benzin',
  Dizel: 'Dizel',
  Hybrid: 'Hibrit',
  Elektrik: 'Elektrik',
};

export const CATEGORY_LABEL: Record<string, string> = {
  Binek: 'Binek',
  Ticari: 'Hafif ticari',
  Motosiklet: 'Motosiklet',
};

export const BODY_LABEL: Record<string, string> = {
  SUV: 'SUV',
  Sedan: 'Sedan',
  Hatchback: 'Hatchback',
  Crossover: 'Crossover',
  StationWagon: 'Station wagon',
  Coupe: 'Coupé',
  Cabrio: 'Cabrio',
  MPV: 'MPV',
  Pickup: 'Pick-up',
  Panelvan: 'Panelvan',
  Combi: 'Kombi',
  Scooter: 'Scooter',
  Naked: 'Naked',
  Supersport: 'Supersport',
  Touring: 'Touring',
  Enduro: 'Enduro',
  Cruiser: 'Cruiser',
  Commuter: 'Commuter',
  ATV: 'ATV',
  Cross: 'Cross',
  Moped: 'Moped',
};

export function initials(name: string | null | undefined, fallback = '?'): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return fallback;
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toLocaleUpperCase('tr-TR');
}

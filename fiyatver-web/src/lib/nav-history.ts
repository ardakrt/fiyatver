'use client';

const STORAGE_KEY = 'fv_nav_stack_v1';
const MAX_STACK = 50;

export interface NavHistorySnapshot {
  stack: string[];
  index: number;
}

const EMPTY_SNAPSHOT: NavHistorySnapshot = { stack: [], index: -1 };

let currentSnapshot: NavHistorySnapshot = EMPTY_SNAPSHOT;
let hydratedFromStorage = false;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

function loadFromStorage(): NavHistorySnapshot {
  if (typeof window === 'undefined') return EMPTY_SNAPSHOT;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_SNAPSHOT;
    const parsed = JSON.parse(raw) as Partial<NavHistorySnapshot>;
    if (
      Array.isArray(parsed.stack) &&
      typeof parsed.index === 'number' &&
      parsed.index >= 0 &&
      parsed.index < parsed.stack.length
    ) {
      return {
        stack: parsed.stack.filter((x): x is string => typeof x === 'string'),
        index: parsed.index,
      };
    }
  } catch {
    // ignore storage errors
  }
  return EMPTY_SNAPSHOT;
}

function saveToStorage(snapshot: NavHistorySnapshot) {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore quota/private mode errors
  }
}

function ensureHydrated() {
  if (hydratedFromStorage || typeof window === 'undefined') return;
  hydratedFromStorage = true;
  currentSnapshot = loadFromStorage();
}

export function normalizeRoutePath(pathname: string, search: string): string {
  const cleanSearch = search.replace(/^\?/, '');
  return cleanSearch ? `${pathname}?${cleanSearch}` : pathname;
}

export function recordNavRoute(routePath: string) {
  ensureHydrated();
  const { stack, index } = currentSnapshot;

  // Same entry as current cursor (initial hydration or refresh)
  if (index >= 0 && stack[index] === routePath) {
    return;
  }

  let nextStack = stack;
  let nextIndex = index;

  // Browser Back hit the immediate previous entry
  if (index > 0 && stack[index - 1] === routePath) {
    nextIndex = index - 1;
  }
  // Browser Forward hit the immediate next entry
  else if (index >= 0 && index < stack.length - 1 && stack[index + 1] === routePath) {
    nextIndex = index + 1;
  }
  // Browser jumped back multiple entries within our tracked stack
  else {
    let foundBackIdx = -1;
    for (let i = index - 2; i >= Math.max(0, index - 6); i--) {
      if (stack[i] === routePath) {
        foundBackIdx = i;
        break;
      }
    }
    if (foundBackIdx >= 0) {
      nextIndex = foundBackIdx;
    } else {
      // Standard forward navigation — truncate any stale forward branch
      nextStack = [...stack.slice(0, index + 1), routePath];
      if (nextStack.length > MAX_STACK) {
        nextStack = nextStack.slice(nextStack.length - MAX_STACK);
      }
      nextIndex = nextStack.length - 1;
    }
  }

  currentSnapshot = { stack: nextStack, index: nextIndex };
  saveToStorage(currentSnapshot);
  emit();
}

export function subscribeNavHistory(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getNavHistorySnapshot(): NavHistorySnapshot {
  ensureHydrated();
  return currentSnapshot;
}

export function getServerNavHistorySnapshot(): NavHistorySnapshot {
  return EMPTY_SNAPSHOT;
}

export function getPreviousAppPath(): string | null {
  ensureHydrated();
  if (currentSnapshot.index <= 0) return null;
  return currentSnapshot.stack[currentSnapshot.index - 1] ?? null;
}

export function canGoBackInApp(): boolean {
  return getPreviousAppPath() !== null;
}

function formatSlugTitle(slug: string): string {
  const upperMap: Record<string, string> = {
    bmw: 'BMW',
    byd: 'BYD',
    kgm: 'KGM',
    mg: 'MG',
    swm: 'SWM',
    ktm: 'KTM',
    sym: 'SYM',
    rks: 'RKS',
    cfmoto: 'CFMOTO',
    gasgas: 'GASGAS',
    'ds-automobiles': 'DS Automobiles',
    'alfa-romeo': 'Alfa Romeo',
    'land-rover': 'Land Rover',
    'mercedes-benz': 'Mercedes-Benz',
    'moto-guzzi': 'Moto Guzzi',
  };
  if (upperMap[slug]) return upperMap[slug];
  return slug
    .split('-')
    .map((p) => (p ? p.charAt(0).toLocaleUpperCase('tr-TR') + p.slice(1) : ''))
    .join(' ');
}

export function describeRouteLabel(routePath: string | null): string | null {
  if (!routePath) return null;
  const [pathname, queryStr = ''] = routePath.split('?');
  const params = new URLSearchParams(queryStr);

  if (pathname === '/') return 'Ana Sayfa';
  if (pathname === '/markalar') {
    const brand = params.get('brand');
    if (brand) return `${formatSlugTitle(brand)} Modelleri`;
    return 'Markalar';
  }
  if (pathname === '/motosiklet') {
    const brand = params.get('brand');
    if (brand) return `${formatSlugTitle(brand)} Modelleri`;
    return 'Motosiklet Markaları';
  }
  if (pathname === '/firsatlar') return 'Fırsatlar';
  if (pathname === '/fiyat-degisimleri') return 'Zam & İndirimler';
  if (pathname === '/arac-oner') return 'Araç Öner';
  if (pathname === '/karsilastir') return 'Karşılaştırma';
  if (pathname === '/favorilerim') return 'Favorilerim';
  if (pathname === '/piyasa') return 'Piyasa Endeksi';
  if (pathname === '/maliyet') return 'Maliyet Hesaplayıcı';
  if (pathname === '/profil') return 'Profilim';
  if (pathname.startsWith('/kategori/')) return 'Kategori Listesi';
  if (pathname.startsWith('/fiyatlar/')) {
    const segs = pathname.split('/').filter(Boolean);
    if (segs.length === 2) return `${formatSlugTitle(segs[1])} Fiyat Listesi`;
    if (segs.length >= 3) return `${formatSlugTitle(segs[1])} ${formatSlugTitle(segs[2])}`;
  }
  if (pathname.startsWith('/motosiklet/')) {
    const segs = pathname.split('/').filter(Boolean);
    if (segs.length === 2) return `${formatSlugTitle(segs[1])} Motosikletleri`;
    if (segs.length >= 3) return `${formatSlugTitle(segs[1])} ${formatSlugTitle(segs[2])}`;
  }
  if (pathname === '/admin') return 'Yönetim Genel Bakış';
  if (pathname === '/admin/brands') return 'Markalar';
  if (pathname === '/admin/models') return 'Modeller';
  if (pathname === '/admin/trims') return 'Paketler & Fiyatlar';
  if (pathname === '/admin/health') return 'Katalog Denetimi';
  return 'Önceki Sayfa';
}

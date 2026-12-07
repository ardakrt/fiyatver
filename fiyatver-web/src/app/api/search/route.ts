import { prisma } from '@/lib/prisma';
import { NextRequest, NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request-ip';
import { unstable_cache } from 'next/cache';
import { BODY_TYPE_LABELS } from '@/lib/vehicle-specs';

export interface SearchResultItem {
  type: 'compare' | 'smart' | 'page' | 'brand' | 'model';
  label: string;
  sub?: string;
  badge?: string;
  href: string;
  id?: string;
  modelName?: string;
  modelSlug?: string;
  brandName?: string;
  brandSlug?: string;
}

const PRICE_FMT = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  maximumFractionDigits: 0,
});

interface CatalogLiteModel {
  id: string;
  name: string;
  slug: string;
  vehicleCategory: string;
  bodyType: string | null;
  brandName: string;
  brandSlug: string;
  minPrice: number | null;
}

const getCatalogLite = unstable_cache(
  async (): Promise<CatalogLiteModel[]> => {
    const models = await prisma.model.findMany({
      where: { isActive: true, brand: { isActive: true } },
      select: {
        id: true,
        name: true,
        slug: true,
        vehicleCategory: true,
        bodyType: true,
        brand: { select: { name: true, slug: true } },
        trims: {
          where: { isActive: true },
          select: {
            prices: {
              orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
              take: 1,
              select: { amount: true, campaignAmount: true },
            },
          },
        },
      },
      orderBy: [{ brand: { name: 'asc' } }, { name: 'asc' }],
    });

    return models.map((m) => {
      const vals = m.trims
        .map((t) => {
          const p = t.prices[0];
          if (!p) return 0;
          return p.campaignAmount && p.campaignAmount > 0 && p.campaignAmount < p.amount
            ? p.campaignAmount
            : p.amount;
        })
        .filter((v) => v > 0);
      return {
        id: m.id,
        name: m.name,
        slug: m.slug,
        vehicleCategory: m.vehicleCategory,
        bodyType: m.bodyType,
        brandName: m.brand.name,
        brandSlug: m.brand.slug,
        minPrice: vals.length > 0 ? Math.min(...vals) : null,
      };
    });
  },
  ['search-catalog-lite-v3'],
  { revalidate: 600, tags: ['search', 'models', 'brands'] }
);

function normalizeTerm(s: string): string {
  return s
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/ë/g, 'e')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function resolveBestModel(term: string, catalog: CatalogLiteModel[]): CatalogLiteModel | null {
  const norm = normalizeTerm(term);
  if (!norm || norm.length < 2) return null;

  let best: { model: CatalogLiteModel; score: number } | null = null;
  for (const m of catalog) {
    const mName = normalizeTerm(m.name);
    const bName = normalizeTerm(m.brandName);
    const full = `${bName} ${mName}`;

    let score = 0;
    if (full === norm || mName === norm) score = 100;
    else if (full.startsWith(norm) || mName.startsWith(norm)) score = 84;
    else if (bName === norm) {
      // Brand-only query in "togg vs tesla" -> favor popular priced models
      score = m.minPrice ? 72 : 60;
    } else if (full.includes(norm)) {
      score = 65;
    } else {
      const tokens = norm.split(' ').filter((t) => t.length >= 2);
      if (tokens.length > 0 && tokens.every((tk) => full.includes(tk))) {
        score = 58;
      }
    }

    if (score > 0 && (!best || score > best.score)) {
      best = { model: m, score };
    }
  }
  return best?.model ?? null;
}

function parseSmartFilterIntent(query: string): SearchResultItem | null {
  const norm = normalizeTerm(query);

  // Detect budget expressions like "2m altı", "1.8m", "2.5 milyon altı", "1500 bin"
  let maxBudget: number | null = null;
  const budgetMatch = norm.match(/(\d+(?:[.,]\d+)?)\s*(m|milyon|bin|k)\b/);
  if (budgetMatch) {
    const num = Number(budgetMatch[1].replace(',', '.'));
    const unit = budgetMatch[2];
    if (Number.isFinite(num) && num > 0) {
      maxBudget = unit === 'm' || unit === 'milyon' ? Math.round(num * 1_000_000) : Math.round(num * 1_000);
    }
  }

  let gear: string | null = null;
  if (norm.includes('otomatik')) gear = 'Otomatik';
  else if (norm.includes('manuel')) gear = 'Manuel';

  let fuel: string | null = null;
  if (norm.includes('elektrik')) fuel = 'Elektrik';
  else if (norm.includes('hibrit') || norm.includes('hybrid')) fuel = 'Hybrid';
  else if (norm.includes('dizel')) fuel = 'Dizel';
  else if (norm.includes('benzin')) fuel = 'Benzin';

  let body: string | null = null;
  if (/\bsuv\b/.test(norm)) body = 'SUV';
  else if (/\bsedan\b/.test(norm)) body = 'Sedan';
  else if (/\bhatchback\b|\bhb\b/.test(norm)) body = 'Hatchback';
  else if (/\bpickup\b|\bpick up\b/.test(norm)) body = 'Pickup';
  else if (/\bpanelvan\b|\bvan\b/.test(norm)) body = 'Panelvan';

  const isCommercial = norm.includes('ticari') || norm.includes('panelvan') || norm.includes('kamyonet');

  let minRange: number | null = null;
  const rangeMatch = norm.match(/(\d{3})\s*km/);
  if (rangeMatch) {
    const km = Number(rangeMatch[1]);
    if (km >= 250 && km <= 900) minRange = km;
  }

  const signalCount = [maxBudget, gear, fuel, body, isCommercial ? 'Ticari' : null, minRange].filter(Boolean).length;
  if (signalCount === 0) return null;
  // Require either a budget/range OR at least 2 combined filter tokens so single brand searches aren't hijacked
  if (!maxBudget && !minRange && signalCount < 2) return null;

  const params = new URLSearchParams();
  const summaryParts: string[] = [];

  if (maxBudget && maxBudget >= 500_000) {
    params.set('max', String(Math.min(10_000_000, maxBudget)));
    summaryParts.push(`≤ ${PRICE_FMT.format(maxBudget)}`);
  }
  if (isCommercial) {
    params.set('category', 'Ticari');
    summaryParts.push('Hafif Ticari');
  }
  if (body) {
    params.set('body', body);
    summaryParts.push(body);
  }
  if (fuel) {
    params.set('fuel', fuel);
    summaryParts.push(fuel === 'Hybrid' ? 'Hibrit' : fuel);
  }
  if (gear) {
    params.set('gear', gear);
    summaryParts.push(gear);
  }
  if (minRange) {
    params.set('range', String(minRange));
    if (!fuel) params.set('fuel', 'Elektrik');
    summaryParts.push(`${minRange}+ km Menzil`);
  }

  return {
    type: 'smart',
    label: `Akıllı Filtre: ${summaryParts.join(' · ')}`,
    sub: 'Araç Öner Asistanında Uygun Paketleri Aç',
    badge: 'Filtrele',
    href: `/arac-oner?${params.toString()}`,
    id: `smart-${params.toString()}`,
  };
}

async function getSearchResults(query: string): Promise<SearchResultItem[]> {
  return unstable_cache(
    async () => {
      const results: SearchResultItem[] = [];
      const catalog = await getCatalogLite();
      const normQuery = normalizeTerm(query);

      // 1. Smart "A vs B" Comparison Command
      const vsMatch = query.match(/^(.+?)\s+(?:vs\.?|karşılaştır|karsilastir|kıyasla|kiyasla)\s*(.*)$/i);
      if (vsMatch) {
        const leftModel = resolveBestModel(vsMatch[1], catalog);
        const rightRaw = (vsMatch[2] ?? '').trim();
        const rightModel = rightRaw ? resolveBestModel(rightRaw, catalog) : null;

        if (leftModel && rightModel && leftModel.id !== rightModel.id) {
          results.push({
            type: 'compare',
            id: `cmp-${leftModel.id}-${rightModel.id}`,
            label: `${leftModel.brandName} ${leftModel.name} vs ${rightModel.brandName} ${rightModel.name}`,
            sub: 'Kafa kafaya teknik özellik, MTV ve TCO karşılaştırmasını aç',
            badge: 'Karşılaştır',
            href: `/karsilastir?models=${encodeURIComponent(
              `${leftModel.brandSlug}/${leftModel.slug},${rightModel.brandSlug}/${rightModel.slug}`
            )}`,
          });
        } else if (leftModel) {
          results.push({
            type: 'compare',
            id: `cmp-${leftModel.id}`,
            label: `${leftModel.brandName} ${leftModel.name} ile Karşılaştırma Başlat`,
            sub: 'İkinci aracı seçmek için karşılaştırma aracına git',
            badge: 'Karşılaştır',
            href: `/karsilastir?models=${encodeURIComponent(
              `${leftModel.brandSlug}/${leftModel.slug}`
            )}`,
          });
        }
      }

      // 2. Smart Natural Language Budget / Spec Filter Command
      const smartIntent = parseSmartFilterIntent(query);
      if (smartIntent) {
        results.push(smartIntent);
      }

      // 3. Static & Programmatic SEO Pages
      const pages = [
        {
          label: '2026 Sıfır Motosiklet Fiyatları',
          sub: 'Honda, Yamaha, KTM, Vespa, Bajaj, CFMOTO, RKS ve tüm markalar',
          href: '/motosiklet',
          keywords: ['motosiklet', 'motor', 'scooter', 'naked', 'supersport', 'enduro', 'a1', 'a2'],
        },
        {
          label: 'Canlı Zam ve İndirim Zaman Tüneli',
          sub: 'Günlük fiyat değişimleri bülteni',
          href: '/fiyat-degisimleri',
          keywords: ['zam', 'indirim', 'fiyat degisim', 'degisim', 'bulten', 'ucuzlayan'],
        },
        {
          label: '2026 Engelli ÖTV Muafiyetli Araçlar',
          sub: '%40 yerli katkı & üst limit uygun modeller',
          href: '/kategori/otv-muafiyetli-araclar',
          keywords: ['otv', 'muafiyet', 'engelli', 'yerli'],
        },
        {
          label: 'Hafif Ticari Araç Fiyatları',
          sub: 'Doblo, Rifter, Kangoo, Courier, Hilux',
          href: '/kategori/hafif-ticari-arac-fiyatlari',
          keywords: ['hafif ticari', 'ticari', 'panelvan', 'combi', 'kamyonet'],
        },
        {
          label: '2026 SUV Araç Fiyatları',
          sub: 'Sıfır B-SUV, C-SUV ve D-SUV listesi',
          href: '/kategori/suv-arac-fiyatlari',
          keywords: ['suv', 'crossover', 'arazi'],
        },
        {
          label: 'Elektrikli Araç Fiyatları',
          sub: '%100 elektrikli (BEV) modeller',
          href: '/kategori/elektrikli-arac-fiyatlari',
          keywords: ['elektrikli', 'ev', 'bev', 'sarj'],
        },
        {
          label: 'En Ucuz Otomatik Araçlar',
          sub: 'Ucuzdan pahalıya otomatik vites listesi',
          href: '/kategori/en-ucuz-otomatik-araclar',
          keywords: ['ucuz otomatik', 'en ucuz', 'otomatik'],
        },
        {
          label: 'Resmi Kampanyalar ve Fırsatlar',
          sub: 'Nakit indirimli sıfır araçlar',
          href: '/firsatlar',
          keywords: ['kampanya', 'firsat', 'nakit indirim'],
        },
        {
          label: '2026 MTV & 3 Yıllık Maliyet Hesaplayıcı',
          sub: 'Yakıt, bakım, kasko ve MTV analizi',
          href: '/maliyet',
          keywords: ['maliyet', 'mtv', 'tco', 'vergi', 'yakit'],
        },
        {
          label: 'Araç Karşılaştır',
          sub: '3 araca kadar yan yana kıyasla',
          href: '/karsilastir',
          keywords: ['karsilastir', 'kiyasla', 'compare'],
        },
      ];

      for (const page of pages) {
        if (
          normalizeTerm(page.label).includes(normQuery) ||
          page.keywords.some((kw) => kw.includes(normQuery) || normQuery.includes(kw))
        ) {
          results.push({
            type: 'page',
            id: page.href,
            label: page.label,
            sub: page.sub,
            href: page.href,
          });
        }
      }

      // 4. Brands (split cleanly between car brands & motorcycle brands)
      const seenBrands = new Map<string, { name: string; slug: string; carCount: number; motoCount: number }>();
      for (const m of catalog) {
        let cur = seenBrands.get(m.brandSlug);
        if (!cur) {
          cur = { name: m.brandName, slug: m.brandSlug, carCount: 0, motoCount: 0 };
          seenBrands.set(m.brandSlug, cur);
        }
        if (m.vehicleCategory === 'Motosiklet') cur.motoCount++;
        else cur.carCount++;
      }

      for (const b of seenBrands.values()) {
        if (normalizeTerm(b.name).includes(normQuery)) {
          if (b.carCount > 0) {
            results.push({
              id: `brand-${b.slug}`,
              type: 'brand',
              label: `${b.name} Fiyat Listesi`,
              sub: `Otomobil · ${b.carCount} aktif model`,
              badge: 'Marka',
              href: `/fiyatlar/${b.slug}`,
            });
          }
          if (b.motoCount > 0) {
            results.push({
              id: `moto-brand-${b.slug}`,
              type: 'brand',
              label: `${b.name} Motosiklet Fiyat Listesi`,
              sub: `Motosiklet · ${b.motoCount} aktif model`,
              badge: 'Motosiklet',
              href: `/motosiklet/${b.slug}`,
            });
          }
        }
      }

      // 5. Models with starting price and bodyType / category badge
      const matchedModels = catalog
        .filter((m) => {
          const full = normalizeTerm(`${m.brandName} ${m.name}`);
          return full.includes(normQuery) || m.slug.includes(normQuery);
        })
        .slice(0, 8);

      for (const m of matchedModels) {
        const bodyLabel = m.bodyType
          ? BODY_TYPE_LABELS[m.bodyType as keyof typeof BODY_TYPE_LABELS] ?? m.bodyType
          : 'Model';
        const isMoto = m.vehicleCategory === 'Motosiklet';
        const catPrefix = isMoto
          ? 'Motosiklet · '
          : m.vehicleCategory === 'Ticari'
            ? 'Hafif Ticari · '
            : '';
        results.push({
          id: m.id,
          type: 'model',
          label: `${m.brandName} ${m.name}`,
          sub: `${catPrefix}${bodyLabel}`,
          badge: m.minPrice ? `${PRICE_FMT.format(m.minPrice)}'den` : undefined,
          href: isMoto
            ? `/motosiklet/${m.brandSlug}/${m.slug}`
            : `/fiyatlar/${m.brandSlug}/${m.slug}`,
          modelName: m.name,
          modelSlug: m.slug,
          brandName: m.brandName,
          brandSlug: m.brandSlug,
        });
      }

      return results.slice(0, 14);
    },
    ['search-v3', query],
    {
      revalidate: 300,
      tags: ['search', 'models', 'brands'],
    }
  )();
}

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  if (!rateLimit.check(ip, 45, 'api:search')) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const q = req.nextUrl.searchParams.get('q')?.trim().toLowerCase();

  if (!q || q.length < 2) {
    return NextResponse.json([]);
  }

  if (q.length > 60) {
    return NextResponse.json({ error: 'Query too long' }, { status: 400 });
  }

  try {
    const results = await getSearchResults(q);
    return NextResponse.json(results, {
      headers: {
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
      },
    });
  } catch (error) {
    console.error('Search API Error:', error);
    return NextResponse.json({ error: 'Arama sırasında bir hata oluştu.' }, { status: 500 });
  }
}

'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  Car,
  GitCompareArrows,
  Search,
  Share2,
  Tag,
  TrendingDown,
  TrendingUp,
  Truck,
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { useToast } from '@/components/Toast';
import { BODY_TYPE_LABELS } from '@/lib/vehicle-specs';

export interface PriceMovementItem {
  id: string;
  trimId: string;
  trimName: string;
  engine: string | null;
  fuel: string | null;
  gear: string | null;
  powerHp: number | null;
  modelId: string;
  modelName: string;
  modelSlug: string;
  imageUrl: string | null;
  vehicleCategory: string;
  bodyType: string | null;
  brandName: string;
  brandSlug: string;
  kind: 'list_drop' | 'list_hike' | 'campaign';
  previousPrice: number;
  currentPrice: number;
  deltaTl: number;
  deltaPct: number;
  dateIso: string;
}

type KindFilter = 'ALL' | 'DROPS' | 'LIST_DROPS' | 'HIKES' | 'CAMPAIGNS';
type SortMode = 'recent' | 'biggest_drop' | 'biggest_pct' | 'biggest_hike';

const FMT = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  maximumFractionDigits: 0,
});

function formatDayLabel(isoDay: string): string {
  const dt = new Date(`${isoDay}T12:00:00Z`);
  return dt.toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export default function PriceChangesClient({
  initialMovements,
}: {
  initialMovements: PriceMovementItem[];
}) {
  const searchParams = useSearchParams();
  const { showToast } = useToast();

  const initialKindParam = searchParams.get('type');
  const [kindFilter, setKindFilter] = useState<KindFilter>(() => {
    if (initialKindParam === 'zam' || initialKindParam === 'hike') return 'HIKES';
    if (initialKindParam === 'indirim' || initialKindParam === 'drop') return 'DROPS';
    if (initialKindParam === 'kampanya') return 'CAMPAIGNS';
    return 'ALL';
  });
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'Binek' | 'Ticari'>(() => {
    const c = searchParams.get('category');
    return c === 'Ticari' ? 'Ticari' : c === 'Binek' ? 'Binek' : 'ALL';
  });
  const [brandFilter, setBrandFilter] = useState<string>(() => searchParams.get('brand') ?? 'ALL');
  const [query, setQuery] = useState<string>(() => searchParams.get('q') ?? '');
  const [sortMode, setSortMode] = useState<SortMode>('recent');
  const [visibleCount, setVisibleCount] = useState(40);
  const [brokenImgs, setBrokenImgs] = useState<Record<string, boolean>>({});

  const summary = useMemo(() => {
    let dropCount = 0;
    let hikeCount = 0;
    let maxDropTl = 0;
    const brandsSet = new Set<string>();

    for (const m of initialMovements) {
      brandsSet.add(m.brandSlug);
      if (m.deltaTl < 0) {
        dropCount++;
        const abs = Math.abs(m.deltaTl);
        if (abs > maxDropTl) maxDropTl = abs;
      } else if (m.deltaTl > 0) {
        hikeCount++;
      }
    }

    return {
      total: initialMovements.length,
      dropCount,
      hikeCount,
      maxDropTl,
      brandCount: brandsSet.size,
    };
  }, [initialMovements]);

  const brandOptions = useMemo(() => {
    const map = new Map<string, { slug: string; name: string; count: number }>();
    for (const m of initialMovements) {
      const existing = map.get(m.brandSlug);
      if (existing) existing.count++;
      else map.set(m.brandSlug, { slug: m.brandSlug, name: m.brandName, count: 1 });
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  }, [initialMovements]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = initialMovements.filter((m) => {
      if (kindFilter === 'DROPS' && m.deltaTl >= 0) return false;
      if (kindFilter === 'LIST_DROPS' && m.kind !== 'list_drop') return false;
      if (kindFilter === 'HIKES' && m.kind !== 'list_hike') return false;
      if (kindFilter === 'CAMPAIGNS' && m.kind !== 'campaign') return false;
      if (categoryFilter !== 'ALL' && m.vehicleCategory !== categoryFilter) return false;
      if (brandFilter !== 'ALL' && m.brandSlug !== brandFilter) return false;
      if (q) {
        const hay = `${m.brandName} ${m.modelName} ${m.trimName} ${m.engine ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortMode === 'biggest_drop') {
      return [...list].sort((a, b) => a.deltaTl - b.deltaTl);
    }
    if (sortMode === 'biggest_hike') {
      return [...list].sort((a, b) => b.deltaTl - a.deltaTl);
    }
    if (sortMode === 'biggest_pct') {
      return [...list].sort((a, b) => Math.abs(b.deltaPct) - Math.abs(a.deltaPct));
    }
    return list;
  }, [initialMovements, kindFilter, categoryFilter, brandFilter, query, sortMode]);

  const groupedByDay = useMemo(() => {
    const slice = filtered.slice(0, visibleCount);
    const groups: Array<{ day: string; label: string; items: PriceMovementItem[] }> = [];
    const map = new Map<string, PriceMovementItem[]>();
    for (const item of slice) {
      const day = item.dateIso.slice(0, 10);
      let arr = map.get(day);
      if (!arr) {
        arr = [];
        map.set(day, arr);
        groups.push({ day, label: formatDayLabel(day), items: arr });
      }
      arr.push(item);
    }
    return groups;
  }, [filtered, visibleCount]);

  const handleShare = async () => {
    const params = new URLSearchParams();
    if (kindFilter === 'HIKES') params.set('type', 'zam');
    else if (kindFilter === 'DROPS') params.set('type', 'indirim');
    else if (kindFilter === 'CAMPAIGNS') params.set('type', 'kampanya');
    if (categoryFilter !== 'ALL') params.set('category', categoryFilter);
    if (brandFilter !== 'ALL') params.set('brand', brandFilter);
    if (query.trim()) params.set('q', query.trim());
    const qs = params.toString();
    const url = `${window.location.origin}/fiyat-degisimleri${qs ? `?${qs}` : ''}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast('Fiyat değişim bülteni bağlantısı kopyalandı.', 'success');
    } catch {
      window.prompt('Bağlantıyı kopyalayın:', url);
    }
  };

  return (
    <main className="pc-page">
      <div className="pc-wrap">
        <header className="pc-hero">
          <div className="pc-hero__top">
            <div>
              <h1 className="pc-title">Canlı Zam ve İndirim Zaman Tüneli</h1>
              <p className="pc-lead">
                Resmi distribütör fiyat listelerinde tespit edilen günlük liste zamları, liste indirimleri ve aktif nakit kampanya farklarının kronolojik akışı.
              </p>
            </div>
            <button type="button" className="pc-share-btn" onClick={handleShare}>
              <Share2 size={15} />
              <span>Bülteni Paylaş</span>
            </button>
          </div>

          <dl className="pc-stats">
            <div className="pc-stat">
              <dt>Toplam Hareket</dt>
              <dd>{summary.total} paket</dd>
            </div>
            <div className="pc-stat">
              <dt>İndirim &amp; Kampanya</dt>
              <dd className="pc-stat--down">{summary.dropCount} paket</dd>
            </div>
            <div className="pc-stat">
              <dt>Liste Zammı</dt>
              <dd className="pc-stat--up">{summary.hikeCount} paket</dd>
            </div>
            <div className="pc-stat">
              <dt>En Yüksek Avantaj</dt>
              <dd className="pc-stat--down">
                {summary.maxDropTl > 0 ? `-${FMT.format(summary.maxDropTl)}` : '—'}
              </dd>
            </div>
          </dl>
        </header>

        {/* Filter Controls */}
        <section className="pc-controls" aria-label="Fiyat değişimi filtreleri">
          <div className="pc-tabs" role="tablist">
            {(
              [
                { key: 'ALL', label: 'Tüm Hareketler' },
                { key: 'DROPS', label: 'Tüm İndirimler' },
                { key: 'LIST_DROPS', label: 'Liste İndirimi' },
                { key: 'CAMPAIGNS', label: 'Resmi Kampanya' },
                { key: 'HIKES', label: 'Zamlar' },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={kindFilter === t.key}
                className={`pc-tab${kindFilter === t.key ? ' pc-tab--on' : ''}`}
                onClick={() => {
                  setKindFilter(t.key);
                  setVisibleCount(40);
                }}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="pc-filter-row">
            <div className="pc-search">
              <Search size={15} />
              <input
                type="text"
                placeholder="Marka, model veya donanım ara..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Fiyat hareketlerinde ara"
              />
            </div>

            <div className="pc-selects">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | 'Binek' | 'Ticari')}
                aria-label="Araç sınıfı"
              >
                <option value="ALL">Tüm Sınıflar</option>
                <option value="Binek">Binek Otomobil</option>
                <option value="Ticari">Hafif Ticari</option>
              </select>

              <select
                value={brandFilter}
                onChange={(e) => setBrandFilter(e.target.value)}
                aria-label="Marka filtresi"
              >
                <option value="ALL">Tüm Markalar ({brandOptions.length})</option>
                {brandOptions.map((b) => (
                  <option key={b.slug} value={b.slug}>
                    {b.name} ({b.count})
                  </option>
                ))}
              </select>

              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                aria-label="Sıralama"
              >
                <option value="recent">Tarihe Göre (En Yeni)</option>
                <option value="biggest_drop">En Yüksek İndirim (₺)</option>
                <option value="biggest_pct">En Yüksek Değişim (%)</option>
                <option value="biggest_hike">En Yüksek Zam (₺)</option>
              </select>
            </div>
          </div>
        </section>

        {/* Chronological Timeline */}
        {groupedByDay.length === 0 ? (
          <div className="pc-empty">
            <Car size={40} strokeWidth={1.3} />
            <h2>Seçili kriterde fiyat değişimi bulunamadı</h2>
            <p>Filtreleri sıfırlayarak tüm aktif fiyat hareketlerini görüntüleyebilirsiniz.</p>
            <button
              type="button"
              className="pc-reset-btn"
              onClick={() => {
                setKindFilter('ALL');
                setCategoryFilter('ALL');
                setBrandFilter('ALL');
                setQuery('');
              }}
            >
              Filtreleri Sıfırla
            </button>
          </div>
        ) : (
          <div className="pc-timeline">
            {groupedByDay.map((group) => (
              <section key={group.day} className="pc-day">
                <div className="pc-day__head">
                  <h2 className="pc-day__date">{group.label}</h2>
                  <span className="pc-day__count">{group.items.length} kayıt</span>
                </div>

                <div className="pc-list">
                  {group.items.map((item) => {
                    const isDrop = item.deltaTl < 0;
                    const kindLabel =
                      item.kind === 'campaign'
                        ? 'Resmi Kampanya'
                        : item.kind === 'list_drop'
                          ? 'Liste İndirimi'
                          : 'Liste Zammı';
                    const bodyLabel = item.bodyType
                      ? BODY_TYPE_LABELS[item.bodyType as keyof typeof BODY_TYPE_LABELS] ?? item.bodyType
                      : null;

                    return (
                      <article key={item.id} className="pc-item">
                        <Link
                          href={`/fiyatlar/${item.brandSlug}/${item.modelSlug}`}
                          className="pc-item__media"
                          style={{ position: 'relative', overflow: 'hidden' }}
                        >
                          {item.imageUrl && !brokenImgs[item.id] ? (
                            <Image
                              src={item.imageUrl}
                              alt={`${item.brandName} ${item.modelName}`}
                              fill
                              sizes="128px"
                              style={{ objectFit: 'contain', padding: '6px' }}
                              unoptimized
                              onError={() =>
                                setBrokenImgs((prev) => ({ ...prev, [item.id]: true }))
                              }
                            />
                          ) : (
                            <Car size={30} strokeWidth={1.2} opacity={0.35} />
                          )}
                        </Link>

                        <div className="pc-item__info">
                          <div className="pc-item__meta">
                            <span className="pc-item__brand">
                              <BrandLogo name={item.brandName} slug={item.brandSlug} />
                              <span>{item.brandName}</span>
                            </span>
                            <span
                              className={`pc-badge ${
                                isDrop ? 'pc-badge--drop' : 'pc-badge--hike'
                              }`}
                            >
                              {item.kind === 'campaign' ? (
                                <Tag size={11} />
                              ) : isDrop ? (
                                <TrendingDown size={11} />
                              ) : (
                                <TrendingUp size={11} />
                              )}
                              <span>{kindLabel}</span>
                            </span>
                            {item.vehicleCategory === 'Ticari' && (
                              <span className="pc-chip pc-chip--lcv">
                                <Truck size={11} /> Ticari
                              </span>
                            )}
                            {bodyLabel && <span className="pc-chip">{bodyLabel}</span>}
                          </div>

                          <Link
                            href={`/fiyatlar/${item.brandSlug}/${item.modelSlug}`}
                            className="pc-item__title"
                          >
                            {item.brandName} {item.modelName} — <span>{item.trimName}</span>
                          </Link>

                          <div className="pc-item__specs">
                            {[
                              item.engine,
                              item.fuel === 'Hybrid' ? 'Hibrit' : item.fuel,
                              item.gear,
                              item.powerHp ? `${item.powerHp} BG` : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        </div>

                        <div className="pc-item__prices">
                          <div
                            className={`pc-delta ${
                              isDrop ? 'pc-delta--drop' : 'pc-delta--hike'
                            }`}
                          >
                            <span>
                              {item.deltaTl > 0 ? '+' : ''}
                              {FMT.format(item.deltaTl)}
                            </span>
                            <small>
                              ({item.deltaPct > 0 ? '+' : ''}
                              {item.deltaPct.toFixed(1)}%)
                            </small>
                          </div>

                          <div className="pc-price-pair">
                            <span className="pc-price-old">{FMT.format(item.previousPrice)}</span>
                            <ArrowRight size={13} className="pc-price-arrow" />
                            <strong className="pc-price-new">{FMT.format(item.currentPrice)}</strong>
                          </div>

                          <div className="pc-item__actions">
                            <Link
                              href={`/karsilastir?models=${encodeURIComponent(
                                `${item.brandSlug}/${item.modelSlug}`
                              )}`}
                              className="pc-action-link"
                            >
                              <GitCompareArrows size={13} />
                              <span>Karşılaştır</span>
                            </Link>
                            <Link
                              href={`/fiyatlar/${item.brandSlug}/${item.modelSlug}`}
                              className="pc-action-link pc-action-link--primary"
                            >
                              <span>Paketleri İncele</span>
                              <ArrowRight size={13} />
                            </Link>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}

            {visibleCount < filtered.length && (
              <div className="pc-more">
                <button
                  type="button"
                  className="pc-more-btn"
                  onClick={() => setVisibleCount((c) => c + 40)}
                >
                  Daha Fazla Göster ({filtered.length - visibleCount} kayıt daha)
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <style jsx global>{`
        .pc-page {
          min-height: 100vh;
          padding: 6.5rem 1.25rem 4rem;
          font-variant-numeric: tabular-nums;
        }
        .pc-wrap {
          max-width: 1240px;
          margin: 0 auto;
        }
        .pc-hero {
          padding-bottom: 1.5rem;
          border-bottom: 1px solid var(--border-subtle);
          margin-bottom: 1.5rem;
        }
        .pc-hero__top {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 1rem;
          flex-wrap: wrap;
        }
        .pc-title {
          font-size: clamp(1.75rem, 3.2vw, 2.45rem);
          font-weight: 800;
          letter-spacing: -0.03em;
          color: var(--fg-primary);
          margin: 0;
        }
        .pc-lead {
          margin: 0.55rem 0 0;
          font-size: 0.95rem;
          color: var(--fg-secondary);
          max-width: 68ch;
          line-height: 1.55;
        }
        .pc-share-btn {
          display: inline-flex;
          align-items: center;
          gap: 0.45rem;
          padding: 0.58rem 0.95rem;
          border-radius: 12px;
          border: 1px solid var(--border-subtle);
          background: var(--bg-glass);
          color: var(--fg-primary);
          font-size: 0.82rem;
          font-weight: 600;
          cursor: pointer;
          transition: border-color 0.15s;
        }
        .pc-share-btn:hover {
          border-color: var(--border-highlight);
        }
        .pc-stats {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 0.75rem;
          margin: 1.35rem 0 0;
        }
        .pc-stat {
          padding: 0.9rem 1rem;
          border-radius: 14px;
          background: var(--bg-glass);
          border: 1px solid var(--border-subtle);
        }
        .pc-stat dt {
          font-size: 0.75rem;
          color: var(--fg-muted);
          margin-bottom: 0.25rem;
        }
        .pc-stat dd {
          margin: 0;
          font-size: 1.15rem;
          font-weight: 800;
          color: var(--fg-primary);
        }
        .pc-stat--down {
          color: #10b981 !important;
        }
        .pc-stat--up {
          color: #ef4444 !important;
        }
        .pc-controls {
          display: flex;
          flex-direction: column;
          gap: 0.85rem;
          margin-bottom: 1.75rem;
        }
        .pc-tabs {
          display: flex;
          flex-wrap: wrap;
          gap: 0.45rem;
        }
        .pc-tab {
          padding: 0.48rem 0.9rem;
          border-radius: 10px;
          border: 1px solid var(--border-subtle);
          background: var(--bg-glass);
          color: var(--fg-secondary);
          font-size: 0.8rem;
          font-weight: 600;
          cursor: pointer;
          transition: background 0.15s, color 0.15s, border-color 0.15s;
        }
        .pc-tab:not(.pc-tab--on):hover {
          color: var(--fg-primary);
          border-color: var(--border-highlight);
        }
        .pc-tab.pc-tab--on,
        .pc-tab.pc-tab--on:hover {
          background: var(--fg-primary);
          color: var(--bg-main);
          border-color: var(--fg-primary);
          font-weight: 700;
        }
        .pc-filter-row {
          display: flex;
          gap: 0.75rem;
          flex-wrap: wrap;
          align-items: center;
        }
        .pc-search {
          flex: 1;
          min-width: 240px;
          display: flex;
          align-items: center;
          gap: 0.55rem;
          padding: 0 0.85rem;
          height: 40px;
          border-radius: 12px;
          border: 1px solid var(--border-subtle);
          background: var(--bg-surface);
          color: var(--fg-muted);
        }
        .pc-search input {
          width: 100%;
          border: none;
          outline: none;
          background: transparent;
          color: var(--fg-primary);
          font-size: 0.84rem;
        }
        .pc-selects {
          display: flex;
          gap: 0.5rem;
          flex-wrap: wrap;
        }
        .pc-selects select {
          height: 40px;
          padding: 0 0.75rem;
          border-radius: 12px;
          border: 1px solid var(--border-subtle);
          background: var(--bg-surface);
          color: var(--fg-primary);
          font-size: 0.81rem;
          font-weight: 600;
          cursor: pointer;
        }
        .pc-selects select option {
          background: var(--bg-card);
          color: var(--fg-primary);
        }
        .pc-day {
          margin-bottom: 2rem;
        }
        .pc-day__head {
          display: flex;
          align-items: baseline;
          justify-content: space-between;
          margin-bottom: 0.75rem;
          padding-bottom: 0.45rem;
          border-bottom: 1px solid var(--border-subtle);
        }
        .pc-day__date {
          font-size: 1rem;
          font-weight: 700;
          color: var(--fg-primary);
          margin: 0;
        }
        .pc-day__count {
          font-size: 0.76rem;
          color: var(--fg-muted);
        }
        .pc-list {
          display: flex;
          flex-direction: column;
          gap: 0.65rem;
        }
        .pc-item {
          display: grid;
          grid-template-columns: 132px 1fr auto;
          gap: 1.1rem;
          align-items: center;
          padding: 0.95rem 1.15rem;
          border-radius: 14px;
          border: 1px solid var(--border-subtle);
          background: var(--bg-glass);
          transition: border-color 0.15s;
        }
        .pc-item:hover {
          border-color: var(--border-highlight);
        }
        .pc-item__media {
          position: relative;
          width: 132px;
          height: 80px;
          border-radius: 10px;
          border: 1px solid var(--border-subtle);
          background: var(--bg-surface);
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          flex-shrink: 0;
          text-decoration: none;
        }
        .pc-item__info {
          display: flex;
          flex-direction: column;
          gap: 0.3rem;
          min-width: 0;
        }
        .pc-item__meta {
          display: flex;
          align-items: center;
          gap: 0.45rem;
          flex-wrap: wrap;
        }
        .pc-item__brand {
          display: inline-flex;
          align-items: center;
          gap: 0.4rem;
          font-size: 0.76rem;
          font-weight: 700;
          color: var(--fg-secondary);
        }
        .pc-item__brand .card-icon {
          width: 20px;
          height: 20px;
          min-width: 20px;
          font-size: 0.65rem;
        }
        .pc-item__brand .brand-logo-box--wide {
          width: 32px;
          height: 18px;
          min-width: 32px;
        }
        .pc-price-arrow {
          color: var(--fg-muted);
          flex-shrink: 0;
        }
        .pc-badge {
          display: inline-flex;
          align-items: center;
          gap: 0.28rem;
          padding: 2px 8px;
          border-radius: 99px;
          font-size: 0.71rem;
          font-weight: 700;
        }
        .pc-badge--drop {
          background: var(--accent-success-soft);
          color: var(--accent-success);
          border: 1px solid rgba(16, 185, 129, 0.28);
        }
        .pc-badge--hike {
          background: var(--accent-danger-soft);
          color: var(--accent-danger);
          border: 1px solid rgba(239, 68, 68, 0.28);
        }
        .pc-chip {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          padding: 2px 7px;
          border-radius: 6px;
          font-size: 0.69rem;
          font-weight: 600;
          border: 1px solid var(--border-subtle);
          color: var(--fg-muted);
        }
        .pc-chip--lcv {
          color: var(--accent-success);
          border-color: rgba(16, 185, 129, 0.3);
        }
        .pc-item__title {
          font-size: 0.96rem;
          font-weight: 700;
          color: var(--fg-primary);
          text-decoration: none;
        }
        .pc-item__title span {
          font-weight: 600;
          color: var(--fg-secondary);
        }
        .pc-item__title:hover {
          text-decoration: underline;
          text-underline-offset: 3px;
        }
        .pc-item__specs {
          font-size: 0.77rem;
          color: var(--fg-muted);
        }
        .pc-item__prices {
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          gap: 0.32rem;
        }
        .pc-delta {
          display: inline-flex;
          align-items: baseline;
          gap: 0.35rem;
          font-size: 0.88rem;
          font-weight: 800;
        }
        .pc-delta small {
          font-size: 0.76rem;
          font-weight: 700;
        }
        .pc-delta--drop {
          color: var(--accent-success);
        }
        .pc-delta--hike {
          color: var(--accent-danger);
        }
        .pc-price-pair {
          display: flex;
          align-items: center;
          gap: 0.45rem;
        }
        .pc-price-old {
          font-size: 0.8rem;
          color: var(--fg-muted);
          text-decoration: line-through;
        }
        .pc-price-new {
          font-size: 1.04rem;
          font-weight: 800;
          color: var(--fg-primary);
        }
        .pc-item__actions {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          margin-top: 0.2rem;
        }
        .pc-action-link {
          display: inline-flex;
          align-items: center;
          gap: 0.3rem;
          font-size: 0.74rem;
          font-weight: 600;
          color: var(--fg-secondary);
          text-decoration: none;
          padding: 4px 8px;
          border-radius: 8px;
          border: 1px solid var(--border-subtle);
        }
        .pc-action-link:hover {
          color: var(--fg-primary);
          border-color: var(--border-highlight);
        }
        .pc-action-link--primary {
          color: var(--fg-primary);
        }
        .pc-empty {
          padding: 3.5rem 1.5rem;
          text-align: center;
          border-radius: 16px;
          border: 1px solid var(--border-subtle);
          background: var(--bg-glass);
          color: var(--fg-secondary);
        }
        .pc-empty h2 {
          font-size: 1.1rem;
          color: var(--fg-primary);
          margin: 0.75rem 0 0.35rem;
        }
        .pc-empty p {
          margin: 0 0 1rem;
          font-size: 0.86rem;
        }
        .pc-reset-btn,
        .pc-more-btn {
          padding: 0.6rem 1.15rem;
          border-radius: 12px;
          border: 1px solid var(--border-subtle);
          background: var(--fg-primary);
          color: var(--bg-main);
          font-size: 0.82rem;
          font-weight: 700;
          cursor: pointer;
        }
        .pc-more {
          display: flex;
          justify-content: center;
          margin-top: 1.25rem;
        }
        @media (max-width: 820px) {
          .pc-stats {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .pc-item {
            grid-template-columns: 1fr;
            align-items: flex-start;
          }
          .pc-item__media {
            width: 100%;
            max-width: 220px;
            height: 112px;
          }
          .pc-item__prices {
            align-items: flex-start;
            width: 100%;
            padding-top: 0.5rem;
            border-top: 1px solid var(--border-subtle);
          }
        }
      `}</style>
    </main>
  );
}

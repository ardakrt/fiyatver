'use client';

/* Hallmark · pre-emit critique: P5 H5 E5 S5 R5 V5
 * genre: editorial · macrostructure: Masthead + Hairline Telemetry Strip + Multi-Select Compare Bar + Studio Showroom Garage Cards
 * theme: FiyatVer system tokens (Obsidian #0a0a0a / Limestone #f3f2ee + restrained Emerald savings ink)
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  BellRing,
  Car,
  Check,
  GitCompareArrows,
  LineChart,
  LogIn,
  Trash2,
  X,
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import FavoriteButton from '@/components/FavoriteButton';
import PriceAlertModal, { type ExistingAlertInfo } from '@/components/PriceAlertModal';
import { useToast } from '@/components/Toast';
import {
  clearGuestFavorites,
  FAVORITES_CHANGED_EVENT,
  getGuestFavoriteIds,
} from '@/lib/guest-favorites';
import { BODY_TYPE_LABELS } from '@/lib/vehicle-specs';

const PriceHistoryChart = dynamic(() => import('@/components/PriceHistoryChart'), {
  ssr: false,
  loading: () => <div className="gv-chart-loading">Fiyat geçmişi yükleniyor…</div>,
});

interface Price {
  amount: number;
  campaignAmount?: number | null;
  date: string | Date;
}

interface Trim {
  id: string;
  name: string;
  fuel?: string | null;
  gear?: string | null;
  engine?: string | null;
  powerHp?: number | null;
  wltpRangeKm?: number | null;
  prices: Price[];
}

export interface GarageFavoriteItem {
  id: string;
  modelId: string;
  createdAt?: string | Date;
  model: {
    id?: string;
    name: string;
    slug: string;
    imageUrl?: string | null;
    bodyType?: string | null;
    vehicleCategory?: string | null;
    brand: { name: string; slug: string };
    _count: { trims: number };
    trims: Trim[];
  };
}

type SortType = 'added' | 'price_asc' | 'price_desc' | 'savings' | 'name';

const TL_FMT = new Intl.NumberFormat('tr-TR', {
  maximumFractionDigits: 0,
});

function formatTL(val: number): string {
  return `${TL_FMT.format(Math.round(val))} ₺`;
}

function getModelPriceStats(trims: Trim[]) {
  let minEff = Infinity;
  let maxEff = 0;
  let bestSavings = 0;
  let latestMs = 0;
  const fuels = new Set<string>();
  let maxHp = 0;

  for (const t of trims) {
    if (t.fuel) fuels.add(t.fuel === 'Hybrid' ? 'Hibrit' : t.fuel);
    if (t.powerHp && t.powerHp > maxHp) maxHp = t.powerHp;

    const p = t.prices?.[0];
    if (!p || !p.amount || p.amount <= 0) continue;
    const ms = new Date(p.date).getTime();
    if (ms > latestMs) latestMs = ms;

    const hasCampaign = Boolean(
      p.campaignAmount && p.campaignAmount > 0 && p.campaignAmount < p.amount
    );
    const eff = hasCampaign ? p.campaignAmount! : p.amount;
    if (eff < minEff) minEff = eff;
    if (eff > maxEff) maxEff = eff;

    if (hasCampaign) {
      const save = p.amount - p.campaignAmount!;
      if (save > bestSavings) bestSavings = save;
    }
  }

  return {
    min: Number.isFinite(minEff) ? minEff : null,
    max: maxEff > 0 ? maxEff : null,
    bestSavings,
    fuels: Array.from(fuels).slice(0, 2),
    maxHp: maxHp > 0 ? maxHp : null,
  };
}

export default function FavoritesClient({
  initialFavorites,
  initialAlerts,
  isAuthenticated,
}: {
  initialFavorites: GarageFavoriteItem[] | null;
  initialAlerts: ExistingAlertInfo[];
  isAuthenticated: boolean;
}) {
  const { showToast } = useToast();
  const [favorites, setFavorites] = useState<GarageFavoriteItem[]>(initialFavorites ?? []);
  const [guestLoading, setGuestLoading] = useState(!isAuthenticated);
  const [sort, setSort] = useState<SortType>('added');
  const [selectedCompareIds, setSelectedCompareIds] = useState<string[]>([]);
  const [expandedChartId, setExpandedChartId] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [alertModalItem, setAlertModalItem] = useState<{
    modelId: string;
    label: string;
    currentPrice: number;
  } | null>(null);

  const alertsMap = useMemo(() => {
    const m = new Map<string, ExistingAlertInfo>();
    for (const a of initialAlerts) m.set(a.modelId, a);
    return m;
  }, [initialAlerts]);

  const loadGuestGarage = useCallback(async () => {
    if (isAuthenticated) return;
    const ids = getGuestFavoriteIds();
    if (ids.length === 0) {
      setFavorites([]);
      setGuestLoading(false);
      return;
    }
    setGuestLoading(true);
    try {
      const res = await fetch(`/api/favorites/resolve?ids=${encodeURIComponent(ids.join(','))}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const items = (await res.json()) as GarageFavoriteItem[];
        setFavorites(Array.isArray(items) ? items : []);
      }
    } catch {
      // keep existing state
    } finally {
      setGuestLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated) return;
    const timer = window.setTimeout(() => {
      void loadGuestGarage();
    }, 0);
    const onChanged = () => {
      void loadGuestGarage();
    };
    window.addEventListener(FAVORITES_CHANGED_EVENT, onChanged);
    window.addEventListener('storage', onChanged);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(FAVORITES_CHANGED_EVENT, onChanged);
      window.removeEventListener('storage', onChanged);
    };
  }, [isAuthenticated, loadGuestGarage]);

  const enriched = useMemo(
    () => favorites.map((item) => ({ item, stats: getModelPriceStats(item.model.trims) })),
    [favorites]
  );

  const sortedItems = useMemo(() => {
    const list = [...enriched];
    switch (sort) {
      case 'name':
        return list.sort((a, b) =>
          `${a.item.model.brand.name} ${a.item.model.name}`.localeCompare(
            `${b.item.model.brand.name} ${b.item.model.name}`,
            'tr'
          )
        );
      case 'price_asc':
        return list.sort((a, b) => (a.stats.min ?? Infinity) - (b.stats.min ?? Infinity));
      case 'price_desc':
        return list.sort((a, b) => (b.stats.min ?? 0) - (a.stats.min ?? 0));
      case 'savings':
        return list.sort((a, b) => b.stats.bestSavings - a.stats.bestSavings);
      default:
        return list;
    }
  }, [enriched, sort]);

  const summary = useMemo(() => {
    const totalTrims = enriched.reduce((sum, x) => sum + (x.item.model._count?.trims || 0), 0);
    const validMins = enriched
      .map((x) => x.stats.min)
      .filter((v): v is number => typeof v === 'number' && v > 0);
    const avgMin = validMins.length
      ? validMins.reduce((a, b) => a + b, 0) / validMins.length
      : null;
    const cheapestEntry = enriched.reduce<{ label: string; href: string; price: number } | null>(
      (best, x) => {
        if (!x.stats.min) return best;
        if (!best || x.stats.min < best.price) {
          return {
            label: `${x.item.model.brand.name} ${x.item.model.name}`,
            href: `/fiyatlar/${x.item.model.brand.slug}/${x.item.model.slug}`,
            price: x.stats.min,
          };
        }
        return best;
      },
      null
    );
    const campaignModels = enriched.filter((x) => x.stats.bestSavings > 0).length;
    return { totalTrims, avgMin, cheapestEntry, campaignModels };
  }, [enriched]);

  const toggleComparePick = (modelId: string) => {
    setSelectedCompareIds((prev) => {
      if (prev.includes(modelId)) return prev.filter((id) => id !== modelId);
      if (prev.length >= 3) {
        showToast('En fazla 3 aracı aynı anda karşılaştırabilirsiniz.', { type: 'info' });
        return prev;
      }
      return [...prev, modelId];
    });
  };

  const compareHref = useMemo(() => {
    const pairs = selectedCompareIds
      .map((id) => favorites.find((f) => f.modelId === id))
      .filter((f): f is GarageFavoriteItem => Boolean(f))
      .map((f) => `${f.model.brand.slug}/${f.model.slug}`);
    if (pairs.length < 2) return '/karsilastir';
    return `/karsilastir?models=${encodeURIComponent(pairs.join(','))}`;
  }, [selectedCompareIds, favorites]);

  const handleClearGuest = () => {
    clearGuestFavorites();
    setFavorites([]);
    setSelectedCompareIds([]);
    showToast('Yerel garaj temizlendi.', { type: 'info' });
  };

  const handleCardRemoved = (modelId: string) => {
    setFavorites((prev) => prev.filter((f) => f.modelId !== modelId));
    setSelectedCompareIds((prev) => prev.filter((id) => id !== modelId));
    if (expandedChartId === modelId) setExpandedChartId(null);
  };

  return (
    <main className="gv-page">
      <div className="gv-shell">
        <header className="gv-masthead">
          <div className="gv-masthead__bar">
            <nav className="gv-crumbs" aria-label="Sayfa konumu">
              <Link href="/">Ana Sayfa</Link>
              <span aria-hidden="true">/</span>
              <span>Garajım</span>
            </nav>
            <div className="gv-mode-tag">
              {isAuthenticated ? 'Hesap ile eşitli · Bulut Garaj' : 'Yerel Tarayıcı Garajı'}
            </div>
          </div>

          <div className="gv-masthead__grid">
            <div>
              <h1 className="gv-title">Kişisel Garaj &amp; Takip Listesi</h1>
              <p className="gv-sub">
                Favorilediğiniz sıfır kilometre modellerin canlı başlangıç fiyatları, kampanya
                avantajları ve doğrudan 3&apos;lü karşılaştırma masası.
              </p>
            </div>

            <div className="gv-masthead__actions">
              {selectedCompareIds.length >= 2 ? (
                <Link href={compareHref} className="gv-btn gv-btn--primary">
                  <GitCompareArrows size={15} aria-hidden="true" />
                  <span>Seçilenleri Karşılaştır ({selectedCompareIds.length})</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              ) : (
                <Link href="/markalar" className="gv-btn gv-btn--primary">
                  <span>Kataloğu Keşfet</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              )}
              <Link href="/karsilastir" className="gv-btn gv-btn--ghost">
                <GitCompareArrows size={15} aria-hidden="true" />
                <span>Karşılaştırma Masası</span>
              </Link>
            </div>
          </div>
        </header>

        {!isAuthenticated && (
          <div className="gv-sync-bar">
            <p>
              <strong>Giriş yapmadan da araç ekleyebilirsiniz.</strong> Kaydettikleriniz bu
              tarayıcıda tutulur; giriş yaptığınızda veya hesap açtığınızda otomatik olarak
              hesabınıza aktarılır ve fiyat düşüşü alarmı kurabilirsiniz.
            </p>
            <div className="gv-sync-bar__actions">
              <Link href="/login?next=%2Ffavorilerim" className="gv-btn gv-btn--ghost gv-btn--sm">
                <LogIn size={14} aria-hidden="true" />
                <span>Giriş Yap</span>
              </Link>
              <Link href="/register" className="gv-btn gv-btn--primary gv-btn--sm">
                <span>Hesap Oluştur</span>
              </Link>
            </div>
          </div>
        )}

        {favorites.length > 0 && (
          <section className="gv-ledger" aria-label="Garaj özeti">
            <div className="gv-ledger__cell">
              <span className="gv-ledger__label">Kayıtlı Model</span>
              <strong className="gv-ledger__val">{favorites.length}</strong>
              <span className="gv-ledger__foot">{summary.totalTrims} aktif donanım</span>
            </div>

            <div className="gv-ledger__cell">
              <span className="gv-ledger__label">Garaj Ortalaması</span>
              <strong className="gv-ledger__val">
                {summary.avgMin ? formatTL(summary.avgMin) : '—'}
              </strong>
              <span className="gv-ledger__foot">Başlangıç fiyatları ortalaması</span>
            </div>

            <div className="gv-ledger__cell">
              <span className="gv-ledger__label">En Uygun Giriş</span>
              <strong className="gv-ledger__val gv-ink-ok">
                {summary.cheapestEntry ? formatTL(summary.cheapestEntry.price) : '—'}
              </strong>
              <span className="gv-ledger__foot">
                {summary.cheapestEntry ? (
                  <Link href={summary.cheapestEntry.href} className="gv-inline-link">
                    {summary.cheapestEntry.label} <ArrowUpRight size={12} />
                  </Link>
                ) : (
                  '—'
                )}
              </span>
            </div>

            <div className="gv-ledger__cell">
              <span className="gv-ledger__label">Kampanya &amp; Karşılaştırma</span>
              <strong className="gv-ledger__val">
                {summary.campaignModels > 0
                  ? `${summary.campaignModels} indirimli`
                  : `${selectedCompareIds.length}/3 seçili`}
              </strong>
              <span className="gv-ledger__foot">
                Karşılaştırmak için kartlardan 2–3 araç seçin
              </span>
            </div>
          </section>
        )}

        {guestLoading ? (
          <div className="gv-empty">Garajınız yükleniyor…</div>
        ) : favorites.length === 0 ? (
          <section className="gv-empty-box">
            <Car size={36} strokeWidth={1.25} className="gv-empty-ico" aria-hidden="true" />
            <h2>Garajınız şu an boş</h2>
            <p>
              Markalar, Fırsatlar veya model detay sayfalarındaki kalp simgesine tıklayarak
              ilgilendiğiniz araçları buraya toplayın; fiyatları ve kampanyaları tek ekranda
              kıyaslayın.
            </p>
            <div className="gv-empty-actions">
              <Link href="/markalar" className="gv-btn gv-btn--primary">
                <span>42 Markayı İncele</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
              <Link href="/firsatlar" className="gv-btn gv-btn--ghost">
                <span>Aktif Kampanyalar</span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </section>
        ) : (
          <>
            <div className="gv-toolbar">
              <div className="gv-sorts" role="group" aria-label="Sıralama">
                {(
                  [
                    ['added', 'Son Eklenen'],
                    ['price_asc', 'Fiyat: Artan'],
                    ['price_desc', 'Fiyat: Azalan'],
                    ['savings', 'En Çok İndirim'],
                    ['name', 'A–Z'],
                  ] as Array<[SortType, string]>
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    className={`gv-sort${sort === k ? ' is-active' : ''}`}
                    onClick={() => setSort(k)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              <div className="gv-toolbar__right">
                {selectedCompareIds.length > 0 && (
                  <button
                    type="button"
                    className="gv-clear-sel"
                    onClick={() => setSelectedCompareIds([])}
                  >
                    <X size={13} /> Seçimi Temizle ({selectedCompareIds.length})
                  </button>
                )}
                {!isAuthenticated && (
                  <button
                    type="button"
                    className="gv-clear-sel gv-clear-sel--danger"
                    onClick={handleClearGuest}
                  >
                    <Trash2 size={13} /> Yerel Listeyi Sıfırla
                  </button>
                )}
              </div>
            </div>

            <section className="gv-grid" aria-label="Favori araç listesi">
              {sortedItems.map(({ item, stats }) => {
                const isSelected = selectedCompareIds.includes(item.modelId);
                const alert = alertsMap.get(item.modelId);
                const chartOpen = expandedChartId === item.modelId;
                const modelHref = `/fiyatlar/${item.model.brand.slug}/${item.model.slug}`;
                const bodyLabel = item.model.bodyType
                  ? BODY_TYPE_LABELS[item.model.bodyType as keyof typeof BODY_TYPE_LABELS] ??
                    item.model.bodyType
                  : null;

                return (
                  <article
                    key={item.modelId}
                    className={`gv-card${isSelected ? ' is-selected' : ''}`}
                  >
                    <div className="gv-card__top">
                      <button
                        type="button"
                        className={`gv-pick${isSelected ? ' is-on' : ''}`}
                        onClick={() => toggleComparePick(item.modelId)}
                        aria-pressed={isSelected}
                      >
                        <span className="gv-pick__box" aria-hidden="true">
                          {isSelected && <Check size={12} strokeWidth={3} />}
                        </span>
                        <span>{isSelected ? 'Karşılaştırmada' : 'Karşılaştır'}</span>
                      </button>

                      <div className="gv-card__top-r">
                        {stats.bestSavings > 0 && (
                          <span className="gv-save-tag">-{formatTL(stats.bestSavings)}</span>
                        )}
                        <FavoriteButton
                          modelId={item.modelId}
                          isInitialFavorite={true}
                          onToggleChange={(next) => {
                            if (!next) handleCardRemoved(item.modelId);
                          }}
                        />
                      </div>
                    </div>

                    <Link href={modelHref} className="gv-card__stage">
                      {item.model.imageUrl && !brokenImages[item.modelId] ? (
                        <Image
                          src={item.model.imageUrl}
                          alt={`${item.model.brand.name} ${item.model.name}`}
                          fill
                          sizes="(max-width: 768px) 100vw, 380px"
                          style={{ objectFit: 'contain' }}
                          unoptimized
                          onError={() =>
                            setBrokenImages((prev) => ({ ...prev, [item.modelId]: true }))
                          }
                        />
                      ) : (
                        <Car size={44} strokeWidth={1.1} opacity={0.25} />
                      )}
                    </Link>

                    <div className="gv-card__body">
                      <div className="gv-card__brand-row">
                        <span className="gv-brand-ico">
                          <BrandLogo name={item.model.brand.name} slug={item.model.brand.slug} />
                        </span>
                        <span className="gv-card__brand">{item.model.brand.name}</span>
                        {bodyLabel && <span className="gv-card__spec-dot">· {bodyLabel}</span>}
                      </div>

                      <Link href={modelHref} className="gv-card__title">
                        {item.model.name}
                      </Link>

                      <div className="gv-card__specs">
                        <span>{item.model._count?.trims || 0} donanım</span>
                        {stats.fuels.length > 0 && <span>· {stats.fuels.join(' / ')}</span>}
                        {stats.maxHp && <span>· {stats.maxHp} BG&apos;ye kadar</span>}
                      </div>

                      <div className="gv-card__price-box">
                        <div>
                          <span className="gv-price-lbl">Başlangıç fiyatı</span>
                          <strong className="gv-price-val">
                            {stats.min ? formatTL(stats.min) : 'Fiyat bekleniyor'}
                          </strong>
                        </div>
                        {stats.max && stats.min && stats.max > stats.min && (
                          <span className="gv-price-range">En üst: {formatTL(stats.max)}</span>
                        )}
                      </div>

                      <div className="gv-card__actions">
                        <Link href={modelHref} className="gv-card-link">
                          <span>Fiyat Listesi</span>
                          <ArrowUpRight size={14} aria-hidden="true" />
                        </Link>

                        <button
                          type="button"
                          className={`gv-icon-act${chartOpen ? ' is-active' : ''}`}
                          onClick={() => setExpandedChartId(chartOpen ? null : item.modelId)}
                          title="Fiyat geçmişi grafiği"
                        >
                          <LineChart size={15} />
                          <span>Geçmiş</span>
                        </button>

                        <button
                          type="button"
                          className={`gv-icon-act${alert ? ' is-alert' : ''}`}
                          onClick={() =>
                            setAlertModalItem({
                              modelId: item.modelId,
                              label: `${item.model.brand.name} ${item.model.name}`,
                              currentPrice: stats.min ?? 0,
                            })
                          }
                          title="Fiyat düşüşü alarmı"
                        >
                          {alert ? <BellRing size={15} /> : <Bell size={15} />}
                          <span>{alert ? 'Alarm Aktif' : 'Alarm'}</span>
                        </button>
                      </div>

                      {chartOpen && (
                        <div className="gv-chart-drawer">
                          <PriceHistoryChart modelId={item.modelId} />
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </section>
          </>
        )}
      </div>

      {alertModalItem && (
        <PriceAlertModal
          open={true}
          onClose={() => setAlertModalItem(null)}
          modelId={alertModalItem.modelId}
          modelLabel={alertModalItem.label}
          currentPrice={alertModalItem.currentPrice}
          existingAlert={alertsMap.get(alertModalItem.modelId) ?? null}
          isAuthenticated={isAuthenticated}
        />
      )}

      <style jsx global>{`
        .gv-page {
          --gv-panel: var(--bg-card);
          --gv-soft: var(--bg-glass);
          --gv-hover: var(--bg-glass-strong);
          --gv-rule: var(--border-subtle);
          --gv-rule-strong: var(--border-highlight);
          --gv-ink: var(--fg-primary);
          --gv-ink-2: var(--fg-secondary);
          --gv-muted: var(--fg-muted);
          --gv-ok: var(--accent-success);
          --gv-danger: #ef4444;
          --gv-btn-bg: #f5f5f5;
          --gv-btn-fg: #0a0a0a;

          min-height: 100vh;
          padding: 7.25rem 1.5rem 5.5rem;
          color: var(--gv-ink);
          font-variant-numeric: tabular-nums;
          overflow-x: clip;
        }

        [data-theme='light'] .gv-page {
          --gv-danger: #b91c1c;
          --gv-btn-bg: #141412;
          --gv-btn-fg: #ffffff;
        }

        .gv-shell {
          max-width: 1240px;
          margin: 0 auto;
          display: flex;
          flex-direction: column;
          gap: 28px;
        }

        .gv-masthead {
          border-bottom: 1px solid var(--gv-rule-strong);
          padding-bottom: 24px;
        }

        .gv-masthead__bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          flex-wrap: wrap;
          padding-bottom: 14px;
          margin-bottom: 20px;
          border-bottom: 1px solid var(--gv-rule);
        }

        .gv-crumbs {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 0.78rem;
          color: var(--gv-muted);
        }

        .gv-crumbs a {
          color: var(--gv-ink-2);
          text-decoration: none;
        }

        .gv-crumbs a:hover {
          color: var(--gv-ink);
        }

        .gv-mode-tag {
          font-family: var(--font-mono);
          font-size: 0.74rem;
          color: var(--gv-muted);
        }

        .gv-masthead__grid {
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 24px;
          flex-wrap: wrap;
        }

        .gv-title {
          margin: 0;
          font-family: var(--font-display);
          font-style: normal;
          font-size: clamp(1.9rem, 3.6vw, 2.85rem);
          font-weight: 800;
          line-height: 1.08;
          letter-spacing: -0.03em;
          color: var(--gv-ink);
        }

        .gv-sub {
          margin: 10px 0 0;
          font-size: 0.94rem;
          color: var(--gv-ink-2);
          max-width: 58ch;
          line-height: 1.55;
        }

        .gv-masthead__actions {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;
        }

        .gv-btn {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          padding: 10px 17px;
          border-radius: 99px;
          font-size: 0.84rem;
          font-weight: 600;
          text-decoration: none;
          white-space: nowrap;
          cursor: pointer;
          transition: opacity 0.15s, background-color 0.15s, border-color 0.15s;
        }

        .gv-btn--sm {
          padding: 7px 14px;
          font-size: 0.8rem;
        }

        .gv-btn--primary {
          background: var(--gv-btn-bg);
          color: var(--gv-btn-fg);
          border: 1px solid transparent;
        }

        .gv-btn--primary:hover {
          opacity: 0.9;
        }

        .gv-btn--ghost {
          background: transparent;
          color: var(--gv-ink);
          border: 1px solid var(--gv-rule-strong);
        }

        .gv-btn--ghost:hover {
          background: var(--gv-hover);
        }

        .gv-sync-bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          flex-wrap: wrap;
          padding: 14px 18px;
          border: 1px solid var(--gv-rule-strong);
          border-radius: 14px;
          background: var(--gv-soft);
        }

        .gv-sync-bar p {
          margin: 0;
          font-size: 0.84rem;
          color: var(--gv-ink-2);
          line-height: 1.5;
          max-width: 72ch;
        }

        .gv-sync-bar p strong {
          color: var(--gv-ink);
        }

        .gv-sync-bar__actions {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-shrink: 0;
        }

        .gv-ledger {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          border: 1px solid var(--gv-rule-strong);
          border-radius: 16px;
          background: var(--gv-soft);
          overflow: hidden;
        }

        .gv-ledger__cell {
          padding: 18px 20px;
          border-right: 1px solid var(--gv-rule);
          display: flex;
          flex-direction: column;
          gap: 5px;
          min-width: 0;
        }

        .gv-ledger__cell:last-child {
          border-right: none;
        }

        .gv-ledger__label {
          font-family: var(--font-mono);
          font-size: 0.7rem;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          color: var(--gv-muted);
        }

        .gv-ledger__val {
          font-family: var(--font-display);
          font-size: 1.35rem;
          font-weight: 800;
          letter-spacing: -0.02em;
          color: var(--gv-ink);
        }

        .gv-ink-ok {
          color: var(--gv-ok);
        }

        .gv-ledger__foot {
          font-size: 0.78rem;
          color: var(--gv-ink-2);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .gv-inline-link {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          color: var(--gv-ink);
          font-weight: 600;
          text-decoration: none;
          border-bottom: 1px solid var(--gv-rule-strong);
        }

        .gv-toolbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          flex-wrap: wrap;
        }

        .gv-sorts {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
        }

        .gv-sort {
          padding: 6px 12px;
          border-radius: 99px;
          border: 1px solid var(--gv-rule);
          background: transparent;
          color: var(--gv-ink-2);
          font-size: 0.8rem;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
          transition: border-color 0.15s, color 0.15s, background-color 0.15s;
        }

        .gv-sort:not(.is-active):hover {
          color: var(--gv-ink);
          border-color: var(--gv-rule-strong);
        }

        .gv-sort.is-active,
        .gv-sort.is-active:hover {
          background: var(--gv-btn-bg);
          color: var(--gv-btn-fg);
          border-color: transparent;
        }

        .gv-toolbar__right {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }

        .gv-clear-sel {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 6px 11px;
          border-radius: 99px;
          border: 1px solid var(--gv-rule-strong);
          background: transparent;
          color: var(--gv-ink-2);
          font-size: 0.78rem;
          font-weight: 600;
          cursor: pointer;
        }

        .gv-clear-sel:hover {
          color: var(--gv-ink);
          background: var(--gv-hover);
        }

        .gv-clear-sel--danger:hover {
          color: var(--gv-danger);
          border-color: var(--gv-danger);
        }

        .gv-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 18px;
        }

        .gv-card {
          border: 1px solid var(--gv-rule-strong);
          border-radius: 18px;
          background: var(--gv-panel);
          padding: 16px 18px 18px;
          display: flex;
          flex-direction: column;
          gap: 12px;
          transition: border-color 0.18s ease;
        }

        .gv-card.is-selected {
          border-color: var(--gv-ok);
        }

        .gv-card__top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }

        .gv-card__top-r {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .gv-pick {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          padding: 5px 10px 5px 7px;
          border-radius: 99px;
          border: 1px solid var(--gv-rule);
          background: transparent;
          color: var(--gv-ink-2);
          font-size: 0.76rem;
          font-weight: 600;
          cursor: pointer;
          transition: border-color 0.15s, color 0.15s, background-color 0.15s;
        }

        .gv-pick:not(.is-on):hover {
          color: var(--gv-ink);
          border-color: var(--gv-rule-strong);
        }

        .gv-pick.is-on,
        .gv-pick.is-on:hover {
          color: var(--gv-ok);
          border-color: var(--gv-ok);
          background: rgba(16, 185, 129, 0.08);
        }

        .gv-pick__box {
          width: 16px;
          height: 16px;
          border-radius: 50%;
          border: 1px solid var(--gv-rule-strong);
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }

        .gv-pick.is-on .gv-pick__box {
          border-color: var(--gv-ok);
          background: var(--gv-ok);
          color: #ffffff;
        }

        .gv-save-tag {
          font-family: var(--font-mono);
          font-size: 0.74rem;
          font-weight: 700;
          color: var(--gv-ok);
        }

        .gv-card__stage {
          position: relative;
          height: 175px;
          display: flex;
          align-items: center;
          justify-content: center;
          border-bottom: 1px solid var(--gv-rule);
          padding-bottom: 8px;
        }

        .gv-card__body {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .gv-card__brand-row {
          display: flex;
          align-items: center;
          gap: 7px;
          font-size: 0.74rem;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.04em;
          color: var(--gv-muted);
        }

        .gv-brand-ico .card-icon {
          width: 24px;
          height: 18px;
          padding: 0;
          border: none;
          background: transparent;
          box-shadow: none;
        }

        .gv-brand-ico .card-icon.brand-logo-box--wide {
          width: 34px;
          height: 16px;
        }

        .gv-card__spec-dot {
          font-weight: 600;
          text-transform: none;
          letter-spacing: 0;
        }

        .gv-card__title {
          font-family: var(--font-display);
          font-size: 1.24rem;
          font-weight: 800;
          letter-spacing: -0.02em;
          color: var(--gv-ink);
          text-decoration: none;
          line-height: 1.2;
        }

        .gv-card__title:hover {
          text-decoration: underline;
          text-underline-offset: 4px;
        }

        .gv-card__specs {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
          font-size: 0.78rem;
          color: var(--gv-muted);
        }

        .gv-card__price-box {
          margin-top: 6px;
          padding-top: 10px;
          border-top: 1px solid var(--gv-rule);
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 8px;
          flex-wrap: wrap;
        }

        .gv-price-lbl {
          display: block;
          font-size: 0.72rem;
          color: var(--gv-muted);
        }

        .gv-price-val {
          font-family: var(--font-display);
          font-size: 1.32rem;
          font-weight: 800;
          letter-spacing: -0.02em;
          color: var(--gv-ink);
        }

        .gv-price-range {
          font-family: var(--font-mono);
          font-size: 0.74rem;
          color: var(--gv-muted);
        }

        .gv-card__actions {
          margin-top: 10px;
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
        }

        .gv-card-link {
          flex: 1;
          min-width: 110px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          height: 36px;
          padding: 0 12px;
          border-radius: 10px;
          background: var(--gv-btn-bg);
          color: var(--gv-btn-fg);
          font-size: 0.8rem;
          font-weight: 700;
          text-decoration: none;
          white-space: nowrap;
        }

        .gv-card-link:hover {
          opacity: 0.9;
        }

        .gv-icon-act {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          height: 36px;
          padding: 0 11px;
          border-radius: 10px;
          border: 1px solid var(--gv-rule-strong);
          background: transparent;
          color: var(--gv-ink-2);
          font-size: 0.78rem;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
        }

        .gv-icon-act:hover,
        .gv-icon-act.is-active {
          color: var(--gv-ink);
          background: var(--gv-hover);
        }

        .gv-icon-act.is-alert {
          color: var(--gv-ok);
          border-color: var(--gv-ok);
        }

        .gv-chart-drawer {
          margin-top: 8px;
          padding-top: 10px;
          border-top: 1px solid var(--gv-rule);
        }

        .gv-chart-loading {
          padding: 16px;
          font-size: 0.82rem;
          color: var(--gv-muted);
          text-align: center;
        }

        .gv-empty-box {
          padding: 48px 24px;
          border: 1px solid var(--gv-rule-strong);
          border-radius: 18px;
          background: var(--gv-panel);
          text-align: center;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 12px;
        }

        .gv-empty-ico {
          color: var(--gv-muted);
        }

        .gv-empty-box h2 {
          margin: 0;
          font-size: 1.35rem;
          font-weight: 800;
        }

        .gv-empty-box p {
          margin: 0;
          max-width: 52ch;
          font-size: 0.9rem;
          color: var(--gv-ink-2);
          line-height: 1.55;
        }

        .gv-empty-actions {
          margin-top: 8px;
          display: flex;
          gap: 10px;
          flex-wrap: wrap;
          justify-content: center;
        }

        .gv-empty {
          padding: 40px;
          text-align: center;
          color: var(--gv-muted);
        }

        @media (max-width: 1024px) {
          .gv-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .gv-ledger {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .gv-ledger__cell:nth-child(2n) {
            border-right: none;
          }
          .gv-ledger__cell:nth-child(-n + 2) {
            border-bottom: 1px solid var(--gv-rule);
          }
        }

        @media (max-width: 680px) {
          .gv-page {
            padding: 6.25rem 1rem 4rem;
          }
          .gv-grid,
          .gv-ledger {
            grid-template-columns: minmax(0, 1fr);
          }
          .gv-ledger__cell {
            border-right: none;
            border-bottom: 1px solid var(--gv-rule);
          }
          .gv-ledger__cell:last-child {
            border-bottom: none;
          }
        }
      `}</style>
    </main>
  );
}

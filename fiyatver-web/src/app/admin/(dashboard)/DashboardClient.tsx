'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BellRing,
  Car,
  CheckCircle2,
  Heart,
  ImageOff,
  Plus,
  RefreshCw,
  Tag,
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { BODY_TYPE_LABELS } from '@/lib/vehicle-specs';
import { purgeAllCachesAction } from './actions';

export interface CampaignSpotlightItem {
  trimId: string;
  brandName: string;
  brandSlug: string;
  modelName: string;
  modelSlug: string;
  trimName: string;
  imageUrl: string | null;
  vehicleCategory: string;
  listPrice: number;
  campaignPrice: number;
  discountTl: number;
  discountPct: number;
}

export interface PriceMovementItem {
  trimId: string;
  brandName: string;
  brandSlug: string;
  modelName: string;
  modelSlug: string;
  trimName: string;
  imageUrl: string | null;
  vehicleCategory: string;
  prevPrice: number;
  newPrice: number;
  deltaTl: number;
  deltaPct: number;
  dateIso: string;
}

export interface PopularModelItem {
  id: string;
  brandName: string;
  brandSlug: string;
  modelName: string;
  modelSlug: string;
  imageUrl: string | null;
  favorites: number;
  alerts: number;
  trims: number;
}

export interface AdminOverviewData {
  brandCount: number;
  modelCount: number;
  binekCount: number;
  ticariCount: number;
  motoCount: number;
  trimCount: number;
  campaignTrimCount: number;
  avgDiscountTl: number;
  priceCount: number;
  optionCount: number;
  userCount: number;
  favoriteCount: number;
  activeAlertCount: number;
  missingImageCount: number;
  missingBodyTypeCount: number;
  unpricedTrimCount: number;
  medianBinekPrice: number | null;
  cheapestBinek: {
    brandName: string;
    modelName: string;
    trimName: string;
    price: number;
    href: string;
  } | null;
  lastPriceSyncIso: string | null;
  fuelCounts: Record<string, number>;
  bodyBreakdown: Array<{ bodyType: string; count: number }>;
  topCampaigns: CampaignSpotlightItem[];
  recentMovements: PriceMovementItem[];
  popularModels: PopularModelItem[];
}

interface ActivityItem {
  id: string;
  action: string;
  entity: string;
  entityId: string | null;
  entityName: string;
  details: string | null;
  userId: string | null;
  userName: string | null;
  createdAt: string;
}

const TL = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  maximumFractionDigits: 0,
});

const FUEL_LABELS: Record<string, string> = {
  Benzin: 'Benzinli',
  Hybrid: 'Hibrit',
  Elektrik: 'Elektrikli',
  Dizel: 'Dizel',
};

const ACTION_LABELS: Record<string, string> = {
  create: 'eklendi',
  update: 'güncellendi',
  delete: 'kaldırıldı',
};

const ENTITY_LABELS: Record<string, string> = {
  brand: 'Marka',
  model: 'Model',
  trim: 'Paket',
  price: 'Fiyat',
  user: 'Üye',
  profile: 'Üye',
  cache: 'Vitrin',
  scraper: 'Fiyat listesi',
};

function formatTimeAgo(dateStr: string): string {
  const diffMin = Math.floor((Date.now() - new Date(dateStr).getTime()) / 60000);
  if (diffMin < 1) return 'Az önce';
  if (diffMin < 60) return `${diffMin} dk önce`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} saat önce`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay === 1) return 'Dün';
  return `${diffDay} gün önce`;
}

export default function DashboardClient({
  data,
  activities = [],
}: {
  data: AdminOverviewData;
  activities?: ActivityItem[];
}) {
  const router = useRouter();
  const [isPurging, startPurgeTransition] = useTransition();
  const [purgeDone, setPurgeDone] = useState(false);

  const handlePurgeCache = () => {
    startPurgeTransition(async () => {
      const res = await purgeAllCachesAction();
      if (!res?.error) {
        setPurgeDone(true);
        router.refresh();
        setTimeout(() => setPurgeDone(false), 3500);
      }
    });
  };

  const syncDateText = data.lastPriceSyncIso
    ? new Date(data.lastPriceSyncIso).toLocaleDateString('tr-TR', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : 'Henüz fiyat listesi işlenmedi';

  const totalFuelCount = Math.max(
    1,
    Object.values(data.fuelCounts).reduce((a, b) => a + b, 0)
  );

  const attentionCount =
    data.missingImageCount + data.unpricedTrimCount + data.missingBodyTypeCount;

  return (
    <div className="adm-page">
      {/* Page Header */}
      <header className="adm-page-head">
        <div>
          <h1 className="adm-title">Piyasa &amp; Katalog Masası</h1>
          <p className="adm-subtitle">
            Son resmi fiyat güncellemesi: <strong>{syncDateText}</strong>. Türkiye sıfır araç
            kataloğundaki güncel fiyat aralıklarını, kampanya indirimlerini ve eksik kayıtları buradan yönetebilirsiniz.
          </p>
        </div>

        <div className="adm-head-actions">
          <button
            type="button"
            className="adm-btn"
            onClick={handlePurgeCache}
            disabled={isPurging}
          >
            {purgeDone ? (
              <CheckCircle2 size={15} />
            ) : (
              <RefreshCw size={15} className={isPurging ? 'adm-spin' : ''} />
            )}
            <span>
              {isPurging
                ? 'Vitrin Yenileniyor...'
                : purgeDone
                  ? 'Vitrin Güncellendi'
                  : 'Vitrin Görünümünü Yenile'}
            </span>
          </button>

          <Link href="/admin/scraper" className="adm-btn adm-btn--primary">
            <RefreshCw size={15} />
            <span>Resmi Fiyatları Çek</span>
          </Link>
        </div>
      </header>

      {/* Architectural Summary Ledger */}
      <section className="adm-ledger" aria-label="Piyasa ve katalog özeti">
        <Link href="/admin/models" className="adm-ledger__cell">
          <span className="adm-ledger__label">
            <span>Yayındaki Katalog</span>
            <ArrowRight size={14} />
          </span>
          <strong className="adm-ledger__value">
            {data.modelCount.toLocaleString('tr-TR')} Model
          </strong>
          <span className="adm-ledger__detail">
            {data.brandCount} marka · {data.binekCount} Binek, {data.ticariCount} Ticari
            {data.motoCount > 0 ? `, ${data.motoCount} Motosiklet` : ''}
          </span>
        </Link>

        <Link href="/admin/trims" className="adm-ledger__cell">
          <span className="adm-ledger__label">
            <span>Binek Piyasa Ortancası</span>
            <ArrowRight size={14} />
          </span>
          <strong className="adm-ledger__value">
            {data.medianBinekPrice ? TL.format(data.medianBinekPrice) : '—'}
          </strong>
          <span className="adm-ledger__detail">
            {data.cheapestBinek
              ? `En uygun: ${data.cheapestBinek.brandName} ${data.cheapestBinek.modelName} (${TL.format(data.cheapestBinek.price)})`
              : `${data.trimCount.toLocaleString('tr-TR')} donanım paketi`}
          </span>
        </Link>

        <Link href="/admin/trims?filter=campaign" className="adm-ledger__cell">
          <span className="adm-ledger__label">
            <span>Resmi Kampanyalar</span>
            <ArrowRight size={14} />
          </span>
          <strong className="adm-ledger__value" style={{ color: 'var(--adm-accent)' }}>
            {data.campaignTrimCount} Paket
          </strong>
          <span className="adm-ledger__detail">
            {data.avgDiscountTl > 0
              ? `Ortalama ${TL.format(data.avgDiscountTl)} liste indirimi`
              : `${data.optionCount.toLocaleString('tr-TR')} fabrika opsiyonu kayıtlı`}
          </span>
        </Link>

        <Link href="/admin/users" className="adm-ledger__cell">
          <span className="adm-ledger__label">
            <span>Üye &amp; Fiyat Takibi</span>
            <ArrowRight size={14} />
          </span>
          <strong className="adm-ledger__value">
            {data.userCount.toLocaleString('tr-TR')} Üye
          </strong>
          <span className="adm-ledger__detail">
            {data.favoriteCount.toLocaleString('tr-TR')} favori araç ·{' '}
            {data.activeAlertCount.toLocaleString('tr-TR')} aktif fiyat alarmı
          </span>
        </Link>
      </section>

      {/* Attention Banner when Data Needs Care */}
      {attentionCount > 0 && (
        <section className="ov-attention">
          <div className="ov-attention__left">
            <span className="adm-pill adm-pill--amber">
              <AlertTriangle size={12} /> Kontrol Önerisi
            </span>
            <span className="ov-attention__text">
              Katalogda hızlıca tamamlayabileceğiniz eksikler var:
              {data.missingImageCount > 0 && (
                <>
                  {' '}
                  <strong>{data.missingImageCount} modelde fotoğraf eksik</strong>
                </>
              )}
              {data.unpricedTrimCount > 0 && (
                <>
                  {' '}
                  · <strong>{data.unpricedTrimCount} pakette fiyat girilmemiş</strong>
                </>
              )}
              {data.missingBodyTypeCount > 0 && (
                <>
                  {' '}
                  · <strong>{data.missingBodyTypeCount} modelde gövde tipi seçilmemiş</strong>
                </>
              )}
            </span>
          </div>
          <div className="ov-attention__links">
            {data.missingImageCount > 0 && (
              <Link href="/admin/models?filter=missing-image" className="adm-btn adm-btn--sm">
                <ImageOff size={13} /> Eksik Görselleri Aç
              </Link>
            )}
            <Link href="/admin/health" className="adm-btn adm-btn--sm">
              Katalog Denetimine Git
            </Link>
          </div>
        </section>
      )}

      {/* Main Split: Top Distributor Campaigns & Recent Price Changes */}
      <div className="ov-two-col">
        {/* Left: Strongest Active Campaigns */}
        <section className="adm-sheet">
          <div className="adm-sheet__head">
            <div>
              <h2 className="adm-sheet__title">
                <Tag size={16} /> En Güçlü Resmi Kampanyalar
              </h2>
              <p className="adm-sheet__sub">
                Liste fiyatı üzerinden en yüksek net indirim sunan güncel sıfır araçlar
              </p>
            </div>
            <Link href="/admin/trims?filter=campaign" className="adm-btn adm-btn--sm">
              Tümünü Yönet ({data.campaignTrimCount})
            </Link>
          </div>

          {data.topCampaigns.length === 0 ? (
            <div className="adm-empty">
              <p className="adm-empty__title">Aktif kampanyalı paket bulunmuyor</p>
              <p className="adm-empty__sub">
                Paket düzenleme ekranından kampanyalı anahtar teslim fiyatı girdiğinizde burada listelenir.
              </p>
            </div>
          ) : (
            <div className="ov-vehicle-list">
              {data.topCampaigns.map((item) => (
                <div key={item.trimId} className="ov-vehicle-row">
                  <div className="adm-car-thumb" style={{ width: 68, height: 44 }}>
                    {item.imageUrl ? (
                      <Image
                        src={item.imageUrl}
                        alt={`${item.brandName} ${item.modelName}`}
                        fill
                        sizes="68px"
                        style={{ objectFit: 'contain', padding: '3px' }}
                        unoptimized
                      />
                    ) : (
                      <Car size={16} />
                    )}
                  </div>

                  <div className="ov-vehicle-meta">
                    <div className="ov-vehicle-title">
                      <Link
                        href={`/admin/trims?q=${encodeURIComponent(`${item.brandName} ${item.modelName}`)}`}
                        className="ov-vehicle-link"
                      >
                        {item.brandName} {item.modelName}
                      </Link>
                      <span className="adm-pill adm-pill--emerald">-%{item.discountPct}</span>
                    </div>
                    <div className="ov-vehicle-sub">{item.trimName}</div>
                  </div>

                  <div className="ov-vehicle-price">
                    <div className="ov-price-now">{TL.format(item.campaignPrice)}</div>
                    <div className="ov-price-old">
                      <span>{TL.format(item.listPrice)}</span>
                      <strong className="ov-save">-{TL.format(item.discountTl)}</strong>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Right: Recent Price Movements (Hikes & Cuts) */}
        <section className="adm-sheet">
          <div className="adm-sheet__head">
            <div>
              <h2 className="adm-sheet__title">Son Fiyat Değişimleri (Zam &amp; İndirim)</h2>
              <p className="adm-sheet__sub">
                Bir önceki resmi fiyat kaydına göre değişen modeller
              </p>
            </div>
            <Link href="/fiyat-degisimleri" target="_blank" className="adm-btn adm-btn--sm">
              Canlı Sayfa <ArrowUpRight size={13} />
            </Link>
          </div>

          {data.recentMovements.length === 0 ? (
            <div className="adm-empty">
              <p className="adm-empty__title">Henüz karşılaştırmalı fiyat farkı oluşmadı</p>
              <p className="adm-empty__sub">
                Bir sonraki resmi liste çekiminde önceki fiyatlarla oluşan zam ve indirim farkları otomatik hesaplanır.
              </p>
              <Link href="/admin/scraper" className="adm-btn adm-btn--sm">
                Fiyat Güncellemeye Git
              </Link>
            </div>
          ) : (
            <div className="ov-vehicle-list">
              {data.recentMovements.map((mv) => {
                const isDrop = mv.deltaTl < 0;
                return (
                  <div key={mv.trimId} className="ov-vehicle-row">
                    <div className="adm-car-thumb" style={{ width: 68, height: 44 }}>
                      {mv.imageUrl ? (
                        <Image
                          src={mv.imageUrl}
                          alt={`${mv.brandName} ${mv.modelName}`}
                          fill
                          sizes="68px"
                          style={{ objectFit: 'contain', padding: '3px' }}
                          unoptimized
                        />
                      ) : (
                        <Car size={16} />
                      )}
                    </div>

                    <div className="ov-vehicle-meta">
                      <div className="ov-vehicle-title">
                        <Link
                          href={`/admin/trims?q=${encodeURIComponent(`${mv.brandName} ${mv.modelName}`)}`}
                          className="ov-vehicle-link"
                        >
                          {mv.brandName} {mv.modelName}
                        </Link>
                        <span className={`adm-pill ${isDrop ? 'adm-pill--emerald' : 'adm-pill--amber'}`}>
                          {isDrop ? <ArrowDownRight size={12} /> : <ArrowUpRight size={12} />}
                          {mv.deltaPct > 0 ? `+${mv.deltaPct}%` : `${mv.deltaPct}%`}
                        </span>
                      </div>
                      <div className="ov-vehicle-sub">{mv.trimName}</div>
                    </div>

                    <div className="ov-vehicle-price">
                      <div className="ov-price-now">{TL.format(mv.newPrice)}</div>
                      <div className="ov-price-old">
                        <span>Önceki: {TL.format(mv.prevPrice)}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Three-Column Catalog Intelligence: Fuel Mix | Body & Segments | Popular & Recent Activity */}
      <div className="ov-three-col">
        {/* Col 1: Fuel & Powertrain Distribution */}
        <section className="adm-sheet">
          <div className="adm-sheet__head">
            <div>
              <h2 className="adm-sheet__title">Motor &amp; Yakıt Dağılımı</h2>
              <p className="adm-sheet__sub">
                {data.trimCount.toLocaleString('tr-TR')} aktif donanım paketinin yakıt kırılımı
              </p>
            </div>
          </div>
          <div className="adm-sheet__body ov-stack">
            {Object.entries(data.fuelCounts).map(([fuelKey, count]) => {
              const ratio = Math.min(1, count / totalFuelCount);
              const pct = Math.round(ratio * 100);
              return (
                <Link
                  key={fuelKey}
                  href={`/admin/trims?fuel=${encodeURIComponent(fuelKey)}`}
                  className="ov-bar-row"
                >
                  <div className="ov-bar-row__top">
                    <span className="ov-bar-row__name">{FUEL_LABELS[fuelKey] || fuelKey}</span>
                    <span className="ov-bar-row__val">
                      {count.toLocaleString('tr-TR')} paket · %{pct}
                    </span>
                  </div>
                  <div className="ov-bar-track">
                    <div
                      className="ov-bar-fill"
                      style={{ transform: `scaleX(${Math.max(0.02, ratio)})` }}
                    />
                  </div>
                </Link>
              );
            })}

            <div className="ov-divider" />

            <div className="ov-body-tags">
              <div className="ov-small-heading">Öne Çıkan Gövde Tipleri</div>
              <div className="ov-chip-wrap">
                {data.bodyBreakdown.map((b) => (
                  <Link
                    key={b.bodyType}
                    href={`/admin/models?body=${encodeURIComponent(b.bodyType)}`}
                    className="adm-pill"
                  >
                    <span>{(BODY_TYPE_LABELS as Record<string, string>)[b.bodyType] || b.bodyType}</span>
                    <strong>{b.count}</strong>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Col 2: Most Followed Models & Quick Creation */}
        <section className="adm-sheet">
          <div className="adm-sheet__head">
            <div>
              <h2 className="adm-sheet__title">Üye İlgisi &amp; Öne Çıkan Modeller</h2>
              <p className="adm-sheet__sub">Favori listesi, fiyat alarmı ve paket yoğunluğu</p>
            </div>
          </div>

          <div className="ov-vehicle-list">
            {data.popularModels.map((m) => (
              <Link
                key={m.id}
                href={`/admin/models/${m.id}`}
                className="ov-vehicle-row ov-vehicle-row--compact"
              >
                <div style={{ width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <BrandLogo name={m.brandName} slug={m.brandSlug} />
                </div>
                <div className="ov-vehicle-meta">
                  <div className="ov-vehicle-title">
                    <span className="ov-vehicle-link">
                      {m.brandName} {m.modelName}
                    </span>
                  </div>
                  <div className="ov-vehicle-sub">{m.trims} aktif donanım paketi</div>
                </div>
                <div className="ov-demand-badges">
                  <span className="adm-pill" title="Favoriye ekleyen üye sayısı">
                    <Heart size={11} /> {m.favorites}
                  </span>
                  <span className="adm-pill" title="Aktif fiyat alarmı sayısı">
                    <BellRing size={11} /> {m.alerts}
                  </span>
                </div>
              </Link>
            ))}
          </div>

          <div className="ov-quick-footer">
            <Link href="/admin/brands/new" className="adm-btn adm-btn--sm">
              <Plus size={13} /> Yeni Marka
            </Link>
            <Link href="/admin/models/new" className="adm-btn adm-btn--sm">
              <Plus size={13} /> Yeni Model
            </Link>
            <Link href="/admin/trims/new" className="adm-btn adm-btn--sm">
              <Plus size={13} /> Yeni Paket
            </Link>
          </div>
        </section>

        {/* Col 3: Editorial & Admin Audit Log */}
        <section className="adm-sheet">
          <div className="adm-sheet__head">
            <div>
              <h2 className="adm-sheet__title">Son Yönetim İşlemleri</h2>
              <p className="adm-sheet__sub">Katalog ve fiyat üzerinde yapılan son değişiklikler</p>
            </div>
            <Link href="/admin/logs" className="adm-btn adm-btn--sm">
              Tümü
            </Link>
          </div>

          {activities.length === 0 ? (
            <div className="adm-empty">
              <p className="adm-empty__title">Henüz işlem kaydı yok</p>
              <p className="adm-empty__sub">Yapacağınız fiyat ve model güncellemeleri burada listelenir.</p>
            </div>
          ) : (
            <div className="ov-act-list">
              {activities.slice(0, 6).map((act) => {
                const entityLabel = ENTITY_LABELS[act.entity.toLowerCase()] || act.entity;
                const actionLabel = ACTION_LABELS[act.action.toLowerCase()] || act.action;
                return (
                  <div key={act.id} className="ov-act-row">
                    <div className="ov-act-main">
                      <span className="ov-act-title">
                        <strong>{act.entityName}</strong> — {entityLabel.toLowerCase()} {actionLabel}
                      </span>
                      {act.details && <span className="ov-act-detail">{act.details}</span>}
                    </div>
                    <div className="ov-act-meta">
                      {act.userName && <span>{act.userName}</span>}
                      <span>{formatTimeAgo(act.createdAt)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <style jsx>{`
        .ov-attention {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 1rem;
          flex-wrap: wrap;
          padding: 0.85rem 1.15rem;
          border-radius: 14px;
          background: var(--adm-surface);
          border: 1px solid var(--adm-amber-border);
        }
        .ov-attention__left {
          display: flex;
          align-items: center;
          gap: 0.65rem;
          flex-wrap: wrap;
        }
        .ov-attention__text {
          font-size: 0.83rem;
          color: var(--adm-ink-2);
        }
        .ov-attention__links {
          display: flex;
          align-items: center;
          gap: 0.45rem;
        }
        .ov-two-col {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 1.25rem;
        }
        .ov-three-col {
          display: grid;
          grid-template-columns: 1fr 1.05fr 1fr;
          gap: 1.25rem;
          align-items: start;
        }
        .ov-vehicle-list {
          display: flex;
          flex-direction: column;
        }
        .ov-vehicle-row {
          display: flex;
          align-items: center;
          gap: 0.85rem;
          padding: 0.8rem 1.25rem;
          border-bottom: 1px solid var(--adm-border);
          text-decoration: none;
          color: inherit;
          transition: background 0.15s;
        }
        .ov-vehicle-row:last-child {
          border-bottom: none;
        }
        .ov-vehicle-row:hover {
          background: var(--adm-surface-2);
        }
        .ov-vehicle-row--compact {
          padding: 0.72rem 1.25rem;
        }
        .ov-vehicle-meta {
          flex: 1;
          min-width: 0;
        }
        .ov-vehicle-title {
          display: flex;
          align-items: center;
          gap: 0.45rem;
          flex-wrap: wrap;
        }
        .ov-vehicle-link {
          font-size: 0.86rem;
          font-weight: 700;
          color: var(--adm-ink);
          text-decoration: none;
        }
        a.ov-vehicle-link:hover {
          text-decoration: underline;
          text-underline-offset: 3px;
        }
        .ov-vehicle-sub {
          font-size: 0.75rem;
          color: var(--adm-ink-3);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          margin-top: 2px;
        }
        .ov-vehicle-price {
          text-align: right;
          flex-shrink: 0;
        }
        .ov-price-now {
          font-size: 0.9rem;
          font-weight: 800;
          color: var(--adm-ink);
        }
        .ov-price-old {
          display: flex;
          align-items: center;
          justify-content: flex-end;
          gap: 0.4rem;
          font-size: 0.73rem;
          color: var(--adm-ink-3);
          margin-top: 2px;
        }
        .ov-price-old span {
          text-decoration: line-through;
        }
        .ov-save {
          color: var(--adm-accent);
          font-weight: 700;
          text-decoration: none;
        }
        .ov-stack {
          display: flex;
          flex-direction: column;
          gap: 0.8rem;
        }
        .ov-bar-row {
          display: flex;
          flex-direction: column;
          gap: 0.32rem;
          text-decoration: none;
          color: inherit;
        }
        .ov-bar-row__top {
          display: flex;
          justify-content: space-between;
          font-size: 0.8rem;
        }
        .ov-bar-row__name {
          font-weight: 700;
          color: var(--adm-ink);
        }
        .ov-bar-row__val {
          color: var(--adm-ink-2);
          font-weight: 600;
        }
        .ov-bar-track {
          height: 7px;
          border-radius: 99px;
          background: var(--adm-surface-2);
          border: 1px solid var(--adm-border);
          overflow: hidden;
        }
        .ov-bar-fill {
          width: 100%;
          height: 100%;
          background: var(--adm-accent);
          transform-origin: left center;
          transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .ov-divider {
          height: 1px;
          background: var(--adm-border);
          margin: 0.25rem 0;
        }
        .ov-small-heading {
          font-size: 0.76rem;
          font-weight: 700;
          color: var(--adm-ink-2);
          margin-bottom: 0.45rem;
        }
        .ov-chip-wrap {
          display: flex;
          flex-wrap: wrap;
          gap: 0.4rem;
        }
        .ov-demand-badges {
          display: flex;
          align-items: center;
          gap: 0.35rem;
          flex-shrink: 0;
        }
        .ov-quick-footer {
          padding: 0.85rem 1.25rem;
          border-top: 1px solid var(--adm-border);
          background: var(--adm-surface-2);
          display: flex;
          gap: 0.45rem;
          flex-wrap: wrap;
        }
        .ov-act-list {
          display: flex;
          flex-direction: column;
        }
        .ov-act-row {
          padding: 0.75rem 1.25rem;
          border-bottom: 1px solid var(--adm-border);
          display: flex;
          flex-direction: column;
          gap: 0.22rem;
        }
        .ov-act-row:last-child {
          border-bottom: none;
        }
        .ov-act-main {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .ov-act-title {
          font-size: 0.82rem;
          color: var(--adm-ink);
        }
        .ov-act-detail {
          font-size: 0.75rem;
          color: var(--adm-ink-2);
        }
        .ov-act-meta {
          display: flex;
          gap: 0.5rem;
          font-size: 0.71rem;
          color: var(--adm-ink-3);
        }
        @media (max-width: 1180px) {
          .ov-three-col {
            grid-template-columns: 1fr;
          }
        }
        @media (max-width: 980px) {
          .ov-two-col {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
}

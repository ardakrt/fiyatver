'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useMemo, useState, useTransition } from 'react';
import {
  ArrowUpRight,
  Car,
  Edit3,
  Heart,
  ImageOff,
  LayoutGrid,
  List,
  Plus,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { BODY_TYPE_LABELS, VEHICLE_CATEGORY_LABELS } from '@/lib/vehicle-specs';
import { deleteModel } from '../actions';

export interface AdminModelItem {
  id: string;
  name: string;
  slug: string;
  imageUrl: string | null;
  vehicleCategory: string;
  bodyType: string | null;
  trunkVolumeL: number | null;
  createdAt: string;
  brand: {
    name: string;
    slug: string;
  };
  fuels: string[];
  trimCount: number;
  optionCount: number;
  favoriteCount: number;
  alertCount: number;
  minPrice: number | null;
  maxPrice: number | null;
  campaignCount: number;
  maxDiscountPct: number;
}

type ViewMode = 'grid' | 'table';
type SortKey = 'brand' | 'cheapest' | 'expensive' | 'campaigns' | 'trims' | 'favorites';
type CategoryTab = 'ALL' | 'Binek' | 'Ticari' | 'Motosiklet';

const BODY_MAP: Record<string, string> = BODY_TYPE_LABELS;
const CAT_MAP: Record<string, string> = VEHICLE_CATEGORY_LABELS;
const PAGE_SIZE = 48;
const TL = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  maximumFractionDigits: 0,
});

export default function ModelsClient({ models }: { models: AdminModelItem[] }) {
  const searchParams = useSearchParams();
  const initialCat = searchParams.get('category');
  const initialFilter = searchParams.get('filter');
  const initialBrand = searchParams.get('brand') || 'ALL';
  const initialBody = searchParams.get('body') || 'ALL';

  const [search, setSearch] = useState('');
  const [brandSlug, setBrandSlug] = useState<string>(initialBrand);
  const [bodyFilter, setBodyFilter] = useState<string>(initialBody);
  const [categoryTab, setCategoryTab] = useState<CategoryTab>(() =>
    initialCat === 'Binek' || initialCat === 'Ticari' || initialCat === 'Motosiklet'
      ? initialCat
      : 'ALL'
  );
  const [onlyMissingImg, setOnlyMissingImg] = useState<boolean>(
    () => initialFilter === 'missing-image'
  );
  const [view, setView] = useState<ViewMode>('grid');
  const [sortBy, setSortBy] = useState<SortKey>('brand');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [brokenImgs, setBrokenImgs] = useState<Record<string, boolean>>({});
  const [, startTransition] = useTransition();

  const summary = useMemo(() => {
    let binek = 0;
    let ticari = 0;
    let moto = 0;
    let missingImg = 0;
    let totalTrims = 0;
    let totalOptions = 0;
    const brandMap = new Map<string, string>();
    const bodySet = new Set<string>();

    for (const m of models) {
      if (m.vehicleCategory === 'Ticari') ticari++;
      else if (m.vehicleCategory === 'Motosiklet') moto++;
      else binek++;
      if (!m.imageUrl) missingImg++;
      totalTrims += m.trimCount;
      totalOptions += m.optionCount;
      brandMap.set(m.brand.slug, m.brand.name);
      if (m.bodyType) bodySet.add(m.bodyType);
    }

    const brands = Array.from(brandMap.entries())
      .map(([slug, name]) => ({ slug, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'tr'));

    const bodies = Array.from(bodySet).sort((a, b) =>
      (BODY_MAP[a] || a).localeCompare(BODY_MAP[b] || b, 'tr')
    );

    return { binek, ticari, moto, missingImg, totalTrims, totalOptions, brands, bodies };
  }, [models]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = models.filter((m) => {
      if (categoryTab !== 'ALL' && m.vehicleCategory !== categoryTab) return false;
      if (brandSlug !== 'ALL' && m.brand.slug !== brandSlug) return false;
      if (bodyFilter !== 'ALL' && m.bodyType !== bodyFilter) return false;
      if (onlyMissingImg && Boolean(m.imageUrl)) return false;
      if (
        q &&
        !m.name.toLowerCase().includes(q) &&
        !m.brand.name.toLowerCase().includes(q) &&
        !m.slug.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'cheapest') return (a.minPrice ?? Infinity) - (b.minPrice ?? Infinity);
      if (sortBy === 'expensive') return (b.maxPrice ?? -Infinity) - (a.maxPrice ?? -Infinity);
      if (sortBy === 'campaigns') return b.campaignCount - a.campaignCount || b.maxDiscountPct - a.maxDiscountPct;
      if (sortBy === 'trims') return b.trimCount - a.trimCount;
      if (sortBy === 'favorites') return b.favoriteCount + b.alertCount - (a.favoriteCount + a.alertCount);
      const brandCmp = a.brand.name.localeCompare(b.brand.name, 'tr');
      return brandCmp !== 0 ? brandCmp : a.name.localeCompare(b.name, 'tr');
    });

    return list;
  }, [models, search, categoryTab, brandSlug, bodyFilter, onlyMissingImg, sortBy]);

  const visibleModels = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount]
  );

  const handleDelete = (model: AdminModelItem) => {
    if (
      !confirm(
        `"${model.brand.name} ${model.name}" modelini yayından kaldırmak istediğinize emin misiniz?`
      )
    )
      return;
    setDeleting(model.id);
    startTransition(async () => {
      const result = await deleteModel(model.id);
      if (result?.error) alert(result.error);
      setDeleting(null);
    });
  };

  return (
    <div className="adm-page">
      {/* Header */}
      <header className="adm-page-head">
        <div>
          <h1 className="adm-title">Modeller &amp; Gövde Vitrini</h1>
          <p className="adm-subtitle">
            {models.length.toLocaleString('tr-TR')} modelin görsel durumunu, gövde/bagaj bilgisini, yakıt seçeneklerini ve fiyat bantlarını yönetin.
          </p>
        </div>
        <div className="adm-head-actions">
          {summary.missingImg > 0 && (
            <button
              type="button"
              className={`adm-btn${onlyMissingImg ? ' adm-btn--accent' : ''}`}
              onClick={() => {
                setOnlyMissingImg((v) => !v);
                setVisibleCount(PAGE_SIZE);
              }}
            >
              <ImageOff size={15} />
              <span>Eksik Görsel ({summary.missingImg})</span>
            </button>
          )}
          <Link href="/admin/models/new" className="adm-btn adm-btn--primary">
            <Plus size={15} />
            <span>Yeni Model Ekle</span>
          </Link>
        </div>
      </header>

      {/* Summary Ledger */}
      <section className="adm-ledger">
        <div className="adm-ledger__cell">
          <span className="adm-ledger__label">Binek Otomobil</span>
          <strong className="adm-ledger__value">{summary.binek} Model</strong>
          <span className="adm-ledger__detail">Sedan, SUV, Hatchback ve Crossover</span>
        </div>
        <div className="adm-ledger__cell">
          <span className="adm-ledger__label">Hafif Ticari &amp; Motosiklet</span>
          <strong className="adm-ledger__value">
            {summary.ticari} Ticari{summary.moto > 0 ? ` · ${summary.moto} Moto` : ''}
          </strong>
          <span className="adm-ledger__detail">Panelvan, Combi, Pickup ve iki teker</span>
        </div>
        <div className="adm-ledger__cell">
          <span className="adm-ledger__label">Bağlı Donanım &amp; Opsiyon</span>
          <strong className="adm-ledger__value">
            {summary.totalTrims.toLocaleString('tr-TR')} Paket
          </strong>
          <span className="adm-ledger__detail">
            {summary.totalOptions.toLocaleString('tr-TR')} fabrika opsiyonu tanımlı
          </span>
        </div>
        <div className="adm-ledger__cell">
          <span className="adm-ledger__label">Görsel Tamamlılık</span>
          <strong className="adm-ledger__value">
            %{models.length > 0 ? Math.round(((models.length - summary.missingImg) / models.length) * 100) : 100}
          </strong>
          <span className="adm-ledger__detail">
            {summary.missingImg === 0
              ? 'Tüm modellerin stüdyo görseli mevcut'
              : `${summary.missingImg} modelde stüdyo fotoğrafı bekleniyor`}
          </span>
        </div>
      </section>

      {/* Filter & Search Toolbar */}
      <div className="adm-toolbar">
        <div className="adm-toolbar__group" style={{ flex: 1 }}>
          <div className="adm-search">
            <Search size={15} />
            <input
              type="text"
              placeholder="Marka veya model ara (örn. Togg T10X, Corolla)..."
              aria-label="Marka veya model ara"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              className="adm-search__input"
            />
            {search && (
              <button
                type="button"
                className="adm-search__clear"
                onClick={() => setSearch('')}
                aria-label="Aramayı temizle"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="adm-tabs" role="tablist" aria-label="Araç sınıfı">
            {(
              [
                { key: 'ALL', label: `Tümü (${models.length})` },
                { key: 'Binek', label: `Binek (${summary.binek})` },
                { key: 'Ticari', label: `Ticari (${summary.ticari})` },
                ...(summary.moto > 0
                  ? [{ key: 'Motosiklet' as const, label: `Moto (${summary.moto})` }]
                  : []),
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={categoryTab === tab.key}
                className={`adm-tab${categoryTab === tab.key ? ' adm-tab--active' : ''}`}
                onClick={() => {
                  setCategoryTab(tab.key);
                  setVisibleCount(PAGE_SIZE);
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="adm-toolbar__group">
          <select
            aria-label="Markaya göre filtrele"
            className="adm-select"
            value={brandSlug}
            onChange={(e) => {
              setBrandSlug(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
          >
            <option value="ALL">Tüm Markalar</option>
            {summary.brands.map((b) => (
              <option key={b.slug} value={b.slug}>
                {b.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Gövde tipine göre filtrele"
            className="adm-select"
            value={bodyFilter}
            onChange={(e) => {
              setBodyFilter(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
          >
            <option value="ALL">Tüm Gövdeler</option>
            {summary.bodies.map((bt) => (
              <option key={bt} value={bt}>
                {BODY_MAP[bt] || bt}
              </option>
            ))}
          </select>

          <select
            aria-label="Model sıralaması"
            className="adm-select"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
          >
            <option value="brand">Sırala: Marka &amp; Model</option>
            <option value="cheapest">Sırala: En Uygun Fiyat</option>
            <option value="expensive">Sırala: En Üst Fiyat</option>
            <option value="campaigns">Sırala: En Çok Kampanya</option>
            <option value="trims">Sırala: Paket Sayısı</option>
            <option value="favorites">Sırala: Üye Favorisi</option>
          </select>

          <div className="adm-tabs" aria-label="Görünüm biçimi">
            <button
              type="button"
              className={`adm-tab${view === 'grid' ? ' adm-tab--active' : ''}`}
              onClick={() => setView('grid')}
            >
              <LayoutGrid size={14} /> Vitrin
            </button>
            <button
              type="button"
              className={`adm-tab${view === 'table' ? ' adm-tab--active' : ''}`}
              onClick={() => setView('table')}
            >
              <List size={14} /> Tablo
            </button>
          </div>
        </div>
      </div>

      {/* Active Filter Reset Strip */}
      {(brandSlug !== 'ALL' || bodyFilter !== 'ALL' || onlyMissingImg || categoryTab !== 'ALL') && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.8rem', color: 'var(--adm-ink-2)' }}>
            <strong>{filtered.length}</strong> model gösteriliyor
          </span>
          <button
            type="button"
            className="adm-btn adm-btn--sm"
            onClick={() => {
              setBrandSlug('ALL');
              setBodyFilter('ALL');
              setCategoryTab('ALL');
              setOnlyMissingImg(false);
              setSearch('');
            }}
          >
            Tüm Filtreleri Sıfırla
          </button>
        </div>
      )}

      {/* Results */}
      {filtered.length === 0 ? (
        <div className="adm-sheet adm-empty">
          <p className="adm-empty__title">Seçilen kriterlere uygun model bulunamadı</p>
          <p className="adm-empty__sub">Filtreleri sıfırlayarak tüm katalog modellerini görüntüleyebilirsiniz.</p>
        </div>
      ) : view === 'grid' ? (
        <div className="md-studio-grid">
          {visibleModels.map((model) => {
            const hasPhoto = Boolean(model.imageUrl && !brokenImgs[model.id]);
            const liveHref =
              model.vehicleCategory === 'Motosiklet'
                ? `/motosiklet/${model.brand.slug}/${model.slug}`
                : `/fiyatlar/${model.brand.slug}/${model.slug}`;

            return (
              <article
                key={model.id}
                className="adm-sheet md-card"
                style={{ opacity: deleting === model.id ? 0.5 : 1 }}
              >
                {/* Studio Photo Stage */}
                <div className="md-card__stage">
                  {hasPhoto && model.imageUrl ? (
                    <Image
                      src={model.imageUrl}
                      alt={`${model.brand.name} ${model.name}`}
                      fill
                      sizes="(max-width: 768px) 100vw, 320px"
                      style={{ objectFit: 'contain', padding: '12px' }}
                      unoptimized
                      onError={() => setBrokenImgs((p) => ({ ...p, [model.id]: true }))}
                    />
                  ) : (
                    <div className="md-card__no-photo">
                      <ImageOff size={20} />
                      <span>Görsel eklenmemiş</span>
                    </div>
                  )}

                  <div className="md-card__top-badges">
                    <span className="adm-pill">
                      {CAT_MAP[model.vehicleCategory] || model.vehicleCategory}
                    </span>
                    {model.campaignCount > 0 && (
                      <span className="adm-pill adm-pill--emerald">
                        <Tag size={11} /> -%{model.maxDiscountPct} kampanya
                      </span>
                    )}
                  </div>
                </div>

                {/* Body */}
                <div className="md-card__body">
                  <div className="md-card__head">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
                      <div style={{ width: 22, height: 22, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <BrandLogo name={model.brand.name} slug={model.brand.slug} />
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div className="md-card__brand">{model.brand.name}</div>
                        <h2 className="md-card__name">{model.name}</h2>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '0.3rem', flexShrink: 0 }}>
                      <Link
                        href={liveHref}
                        target="_blank"
                        className="adm-icon-btn"
                        title="Canlı sitede aç"
                      >
                        <ArrowUpRight size={14} />
                      </Link>
                      <button
                        type="button"
                        className="adm-icon-btn adm-icon-btn--danger"
                        onClick={() => handleDelete(model)}
                        disabled={deleting === model.id}
                        title="Modeli pasife al"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  {/* Price Band */}
                  <div className="md-card__price-box">
                    <span className="md-card__price-lbl">Güncel Fiyat Aralığı</span>
                    <strong className="md-card__price-val">
                      {model.minPrice && model.maxPrice
                        ? model.minPrice === model.maxPrice
                          ? TL.format(model.minPrice)
                          : `${TL.format(model.minPrice)} – ${TL.format(model.maxPrice)}`
                        : 'Fiyat tanımlanmadı'}
                    </strong>
                  </div>

                  {/* Specs & Fuels */}
                  <div className="md-card__specs">
                    {model.bodyType && (
                      <span className="adm-pill">
                        {BODY_MAP[model.bodyType] || model.bodyType}
                      </span>
                    )}
                    {model.trunkVolumeL && <span className="adm-pill">{model.trunkVolumeL} L</span>}
                    {model.fuels.map((f) => (
                      <span key={f} className="adm-pill">
                        {f}
                      </span>
                    ))}
                    {(model.favoriteCount > 0 || model.alertCount > 0) && (
                      <span className="adm-pill" title="Üye favori ve fiyat alarmı">
                        <Heart size={10} /> {model.favoriteCount + model.alertCount}
                      </span>
                    )}
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="md-card__foot">
                  <Link
                    href={`/admin/trims?q=${encodeURIComponent(`${model.brand.name} ${model.name}`)}`}
                    className="adm-btn adm-btn--sm"
                  >
                    Fiyat &amp; Paket ({model.trimCount})
                  </Link>
                  <Link href={`/admin/models/${model.id}`} className="adm-btn adm-btn--sm">
                    <Edit3 size={13} /> Düzenle
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="adm-sheet adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th>Araç</th>
                <th>Sınıf &amp; Gövde</th>
                <th>Yakıt Seçenekleri</th>
                <th>Fiyat Aralığı</th>
                <th>Paket / Opsiyon</th>
                <th style={{ textAlign: 'right' }}>İşlemler</th>
              </tr>
            </thead>
            <tbody>
              {visibleModels.map((model) => {
                const hasPhoto = Boolean(model.imageUrl && !brokenImgs[model.id]);
                return (
                  <tr key={model.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <div className="adm-car-thumb" style={{ width: 64, height: 42 }}>
                          {hasPhoto && model.imageUrl ? (
                            <Image
                              src={model.imageUrl}
                              alt={`${model.brand.name} ${model.name}`}
                              fill
                              sizes="64px"
                              style={{ objectFit: 'contain', padding: '3px' }}
                              unoptimized
                              onError={() => setBrokenImgs((p) => ({ ...p, [model.id]: true }))}
                            />
                          ) : (
                            <Car size={16} />
                          )}
                        </div>
                        <div>
                          <div style={{ fontWeight: 700 }}>
                            {model.brand.name} {model.name}
                          </div>
                          <div style={{ fontSize: '0.73rem', color: 'var(--adm-ink-3)' }}>
                            /{model.brand.slug}/{model.slug}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                        <span className="adm-pill">
                          {CAT_MAP[model.vehicleCategory] || model.vehicleCategory}
                        </span>
                        {model.bodyType && (
                          <span className="adm-pill">
                            {BODY_MAP[model.bodyType] || model.bodyType}
                          </span>
                        )}
                        {model.trunkVolumeL && <span className="adm-pill">{model.trunkVolumeL} L</span>}
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
                        {model.fuels.length > 0 ? (
                          model.fuels.map((f) => (
                            <span key={f} className="adm-pill">
                              {f}
                            </span>
                          ))
                        ) : (
                          <span style={{ color: 'var(--adm-ink-3)' }}>—</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 700 }}>
                        {model.minPrice && model.maxPrice
                          ? model.minPrice === model.maxPrice
                            ? TL.format(model.minPrice)
                            : `${TL.format(model.minPrice)} – ${TL.format(model.maxPrice)}`
                          : '—'}
                      </div>
                      {model.campaignCount > 0 && (
                        <div style={{ fontSize: '0.73rem', color: 'var(--adm-accent)', fontWeight: 700 }}>
                          {model.campaignCount} kampanyalı paket (-%{model.maxDiscountPct})
                        </div>
                      )}
                    </td>
                    <td>
                      <strong>{model.trimCount}</strong> paket · {model.optionCount} opsiyon
                    </td>
                    <td>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.4rem' }}>
                        <Link
                          href={`/admin/trims?q=${encodeURIComponent(`${model.brand.name} ${model.name}`)}`}
                          className="adm-btn adm-btn--sm"
                        >
                          Fiyatlar
                        </Link>
                        <Link href={`/admin/models/${model.id}`} className="adm-icon-btn" title="Düzenle">
                          <Edit3 size={14} />
                        </Link>
                        <button
                          type="button"
                          className="adm-icon-btn adm-icon-btn--danger"
                          onClick={() => handleDelete(model)}
                          disabled={deleting === model.id}
                          title="Sil"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {visibleCount < filtered.length && (
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <button
            type="button"
            className="adm-btn"
            onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
          >
            Daha Fazla Model Göster ({filtered.length - visibleCount} model kaldı)
          </button>
        </div>
      )}

      <style jsx>{`
        .md-studio-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(295px, 1fr));
          gap: 1rem;
        }
        .md-card {
          display: flex;
          flex-direction: column;
          justify-content: space-between;
        }
        .md-card__stage {
          position: relative;
          height: 156px;
          background: var(--adm-surface-2);
          border-bottom: 1px solid var(--adm-border);
          overflow: hidden;
        }
        .md-card__no-photo {
          height: 100%;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 0.35rem;
          color: var(--adm-ink-3);
          font-size: 0.76rem;
        }
        .md-card__top-badges {
          position: absolute;
          top: 8px;
          left: 8px;
          right: 8px;
          display: flex;
          justify-content: space-between;
          gap: 0.35rem;
          pointer-events: none;
        }
        .md-card__body {
          padding: 0.95rem 1.1rem;
          display: flex;
          flex-direction: column;
          gap: 0.75rem;
          flex: 1;
        }
        .md-card__head {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 0.5rem;
        }
        .md-card__brand {
          font-size: 0.71rem;
          font-weight: 700;
          color: var(--adm-ink-3);
        }
        .md-card__name {
          font-size: 0.98rem;
          font-weight: 800;
          letter-spacing: -0.02em;
          color: var(--adm-ink);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .md-card__price-box {
          padding: 0.6rem 0.75rem;
          border-radius: 10px;
          background: var(--adm-surface-2);
          border: 1px solid var(--adm-border);
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .md-card__price-lbl {
          font-size: 0.69rem;
          font-weight: 600;
          color: var(--adm-ink-3);
        }
        .md-card__price-val {
          font-size: 0.85rem;
          font-weight: 800;
          color: var(--adm-ink);
        }
        .md-card__specs {
          display: flex;
          flex-wrap: wrap;
          gap: 0.35rem;
        }
        .md-card__foot {
          padding: 0.75rem 1.1rem;
          border-top: 1px solid var(--adm-border);
          background: var(--adm-surface-2);
          display: grid;
          grid-template-columns: 1.25fr 1fr;
          gap: 0.5rem;
        }
      `}</style>
    </div>
  );
}

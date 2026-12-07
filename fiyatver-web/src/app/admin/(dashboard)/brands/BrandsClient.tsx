'use client';

import Link from 'next/link';
import { useMemo, useState, useTransition } from 'react';
import {
  ArrowUpRight,
  Edit3,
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
import { deleteBrand } from '../actions';

export interface AdminBrandItem {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
  modelCount: number;
  binekCount: number;
  ticariCount: number;
  motoCount: number;
  trimCount: number;
  optionCount: number;
  missingImageCount: number;
  campaignCount: number;
  minPrice: number | null;
  maxPrice: number | null;
  lastSyncIso: string | null;
}

type ViewMode = 'grid' | 'table';
type SegmentFilter = 'ALL' | 'Binek' | 'Ticari' | 'Motosiklet' | 'Campaign';
type SortMode = 'name' | 'models' | 'trims' | 'campaigns' | 'cheapest';

const TL = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  maximumFractionDigits: 0,
});

export default function BrandsClient({ brands }: { brands: AdminBrandItem[] }) {
  const [search, setSearch] = useState('');
  const [segment, setSegment] = useState<SegmentFilter>('ALL');
  const [sortBy, setSortBy] = useState<SortMode>('name');
  const [view, setView] = useState<ViewMode>('grid');
  const [deleting, setDeleting] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const totals = useMemo(() => {
    let models = 0;
    let trims = 0;
    let campaigns = 0;
    let motoBrands = 0;
    let ticariBrands = 0;
    for (const b of brands) {
      models += b.modelCount;
      trims += b.trimCount;
      campaigns += b.campaignCount;
      if (b.motoCount > 0) motoBrands++;
      if (b.ticariCount > 0) ticariBrands++;
    }
    return { models, trims, campaigns, motoBrands, ticariBrands };
  }, [brands]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = brands.filter((b) => {
      if (segment === 'Binek' && b.binekCount === 0) return false;
      if (segment === 'Ticari' && b.ticariCount === 0) return false;
      if (segment === 'Motosiklet' && b.motoCount === 0) return false;
      if (segment === 'Campaign' && b.campaignCount === 0) return false;
      if (q && !b.name.toLowerCase().includes(q) && !b.slug.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'models') return b.modelCount - a.modelCount || a.name.localeCompare(b.name, 'tr');
      if (sortBy === 'trims') return b.trimCount - a.trimCount || a.name.localeCompare(b.name, 'tr');
      if (sortBy === 'campaigns') return b.campaignCount - a.campaignCount || a.name.localeCompare(b.name, 'tr');
      if (sortBy === 'cheapest') {
        return (a.minPrice ?? Infinity) - (b.minPrice ?? Infinity);
      }
      return a.name.localeCompare(b.name, 'tr');
    });

    return list;
  }, [brands, search, segment, sortBy]);

  const handleDelete = (brand: AdminBrandItem) => {
    if (
      !confirm(
        `"${brand.name}" markasını ve altındaki modelleri yayından kaldırmak istediğinize emin misiniz?`
      )
    )
      return;
    setDeleting(brand.id);
    startTransition(async () => {
      const result = await deleteBrand(brand.id);
      if (result?.error) alert(result.error);
      setDeleting(null);
    });
  };

  const formatSyncDate = (iso: string | null) => {
    if (!iso) return 'Fiyat yok';
    return new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
  };

  return (
    <div className="adm-page">
      {/* Header */}
      <header className="adm-page-head">
        <div>
          <h1 className="adm-title">Markalar Kataloğu</h1>
          <p className="adm-subtitle">
            Yayındaki {brands.length} distribütör markanın model dağılımını, başlangıç ve tavan fiyat aralıklarını ve aktif kampanya sayılarını inceleyin.
          </p>
        </div>
        <div className="adm-head-actions">
          <Link href="/admin/scraper" className="adm-btn">
            Marka Fiyatı Güncelle
          </Link>
          <Link href="/admin/brands/new" className="adm-btn adm-btn--primary">
            <Plus size={15} />
            <span>Yeni Marka Ekle</span>
          </Link>
        </div>
      </header>

      {/* Summary Ledger */}
      <section className="adm-ledger">
        <div className="adm-ledger__cell">
          <span className="adm-ledger__label">Aktif Distribütör</span>
          <strong className="adm-ledger__value">{brands.length} Marka</strong>
          <span className="adm-ledger__detail">
            {totals.ticariBrands} markada hafif ticari · {totals.motoBrands} motosiklet markası
          </span>
        </div>
        <div className="adm-ledger__cell">
          <span className="adm-ledger__label">Toplam Model Vitrini</span>
          <strong className="adm-ledger__value">{totals.models.toLocaleString('tr-TR')} Model</strong>
          <span className="adm-ledger__detail">Binek, hafif ticari ve motosiklet toplamı</span>
        </div>
        <div className="adm-ledger__cell">
          <span className="adm-ledger__label">Donanım &amp; Motor Paketi</span>
          <strong className="adm-ledger__value">{totals.trims.toLocaleString('tr-TR')} Paket</strong>
          <span className="adm-ledger__detail">Aktif satışta olan versiyonlar</span>
        </div>
        <div className="adm-ledger__cell">
          <span className="adm-ledger__label">Kampanyalı Paketler</span>
          <strong className="adm-ledger__value" style={{ color: 'var(--adm-accent)' }}>
            {totals.campaigns} Kampanya
          </strong>
          <span className="adm-ledger__detail">Resmi liste indirimi tanımlı paketler</span>
        </div>
      </section>

      {/* Toolbar */}
      <div className="adm-toolbar">
        <div className="adm-toolbar__group" style={{ flex: 1 }}>
          <div className="adm-search">
            <Search size={15} />
            <input
              type="text"
              placeholder="Marka adı ara..."
              aria-label="Marka adı ara"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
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

          <div className="adm-tabs" role="tablist" aria-label="Marka filtresi">
            {(
              [
                { key: 'ALL', label: 'Tümü' },
                { key: 'Binek', label: 'Binek' },
                { key: 'Ticari', label: 'Hafif Ticari' },
                ...(totals.motoBrands > 0
                  ? [{ key: 'Motosiklet' as const, label: 'Motosiklet' }]
                  : []),
                { key: 'Campaign', label: 'Kampanyalı' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={segment === tab.key}
                className={`adm-tab${segment === tab.key ? ' adm-tab--active' : ''}`}
                onClick={() => setSegment(tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="adm-toolbar__group">
          <select
            aria-label="Marka sıralaması"
            className="adm-select"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortMode)}
          >
            <option value="name">Sırala: Marka Adı (A-Z)</option>
            <option value="models">Sırala: En Çok Model</option>
            <option value="trims">Sırala: En Çok Paket</option>
            <option value="campaigns">Sırala: En Çok Kampanya</option>
            <option value="cheapest">Sırala: En Düşük Başlangıç Fiyatı</option>
          </select>

          <div className="adm-tabs" aria-label="Görünüm biçimi">
            <button
              type="button"
              className={`adm-tab${view === 'grid' ? ' adm-tab--active' : ''}`}
              onClick={() => setView('grid')}
              title="Kart görünümü"
            >
              <LayoutGrid size={14} /> Kart
            </button>
            <button
              type="button"
              className={`adm-tab${view === 'table' ? ' adm-tab--active' : ''}`}
              onClick={() => setView('table')}
              title="Tablo görünümü"
            >
              <List size={14} /> Tablo
            </button>
          </div>
        </div>
      </div>

      {/* Results */}
      {filtered.length === 0 ? (
        <div className="adm-sheet adm-empty">
          <p className="adm-empty__title">Aramanızla eşleşen marka bulunamadı</p>
          <p className="adm-empty__sub">Filtreleri temizleyebilir veya kataloğa yeni bir marka ekleyebilirsiniz.</p>
        </div>
      ) : view === 'grid' ? (
        <div className="br-studio-grid">
          {filtered.map((brand) => {
            const liveHref =
              brand.motoCount > 0 && brand.binekCount === 0 && brand.ticariCount === 0
                ? `/motosiklet/${brand.slug}`
                : `/fiyatlar/${brand.slug}`;

            return (
              <article
                key={brand.id}
                className="adm-sheet br-dossier"
                style={{ opacity: deleting === brand.id ? 0.5 : 1 }}
              >
                <div className="br-dossier__top">
                  <div className="br-dossier__id">
                    <div className="br-dossier__logo">
                      <BrandLogo name={brand.name} slug={brand.slug} />
                    </div>
                    <div>
                      <h2 className="br-dossier__name">{brand.name}</h2>
                      <div className="br-dossier__date">
                        Son fiyat: {formatSyncDate(brand.lastSyncIso)}
                      </div>
                    </div>
                  </div>

                  <div className="br-dossier__icons">
                    <Link
                      href={liveHref}
                      target="_blank"
                      className="adm-icon-btn"
                      title="Canlı sitede görüntüle"
                    >
                      <ArrowUpRight size={14} />
                    </Link>
                    <Link
                      href={`/admin/brands/${brand.id}`}
                      className="adm-icon-btn"
                      title="Marka bilgilerini düzenle"
                    >
                      <Edit3 size={14} />
                    </Link>
                    <button
                      type="button"
                      className="adm-icon-btn adm-icon-btn--danger"
                      onClick={() => handleDelete(brand)}
                      disabled={deleting === brand.id}
                      title="Markayı pasife al"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {/* Price Range */}
                <div className="br-dossier__band">
                  <span className="br-dossier__band-lbl">Fiyat Aralığı</span>
                  <strong className="br-dossier__band-val">
                    {brand.minPrice && brand.maxPrice
                      ? brand.minPrice === brand.maxPrice
                        ? TL.format(brand.minPrice)
                        : `${TL.format(brand.minPrice)} – ${TL.format(brand.maxPrice)}`
                      : 'Henüz fiyat girilmedi'}
                  </strong>
                </div>

                {/* Segment & Status Pills */}
                <div className="br-dossier__pills">
                  {brand.binekCount > 0 && (
                    <span className="adm-pill">{brand.binekCount} Binek</span>
                  )}
                  {brand.ticariCount > 0 && (
                    <span className="adm-pill">{brand.ticariCount} Ticari</span>
                  )}
                  {brand.motoCount > 0 && (
                    <span className="adm-pill">{brand.motoCount} Motosiklet</span>
                  )}
                  {brand.campaignCount > 0 && (
                    <span className="adm-pill adm-pill--emerald">
                      <Tag size={11} /> {brand.campaignCount} kampanya
                    </span>
                  )}
                  {brand.missingImageCount > 0 && (
                    <span className="adm-pill adm-pill--amber">
                      <ImageOff size={11} /> {brand.missingImageCount} görsel eksik
                    </span>
                  )}
                </div>

                {/* Footer Quick Links */}
                <div className="br-dossier__foot">
                  <Link
                    href={`/admin/models?brand=${encodeURIComponent(brand.slug)}`}
                    className="adm-btn adm-btn--sm"
                  >
                    Modeller ({brand.modelCount})
                  </Link>
                  <Link
                    href={`/admin/trims?q=${encodeURIComponent(brand.name)}`}
                    className="adm-btn adm-btn--sm"
                  >
                    Fiyatlar ({brand.trimCount})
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
                <th>Marka</th>
                <th>Sınıf Dağılımı</th>
                <th>Paket &amp; Opsiyon</th>
                <th>Fiyat Aralığı</th>
                <th>Kampanya</th>
                <th>Son Liste</th>
                <th style={{ textAlign: 'right' }}>İşlemler</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((brand) => (
                <tr key={brand.id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                      <div style={{ width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <BrandLogo name={brand.name} slug={brand.slug} />
                      </div>
                      <div>
                        <div style={{ fontWeight: 700 }}>{brand.name}</div>
                        <div style={{ fontSize: '0.73rem', color: 'var(--adm-ink-3)' }}>
                          /{brand.slug}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                      {brand.binekCount > 0 && <span className="adm-pill">{brand.binekCount} Binek</span>}
                      {brand.ticariCount > 0 && <span className="adm-pill">{brand.ticariCount} Ticari</span>}
                      {brand.motoCount > 0 && <span className="adm-pill">{brand.motoCount} Moto</span>}
                    </div>
                  </td>
                  <td>
                    <strong>{brand.trimCount}</strong> paket
                    {brand.optionCount > 0 && (
                      <span style={{ color: 'var(--adm-ink-3)', fontSize: '0.76rem' }}>
                        {' '}
                        · {brand.optionCount} opsiyon
                      </span>
                    )}
                  </td>
                  <td>
                    {brand.minPrice && brand.maxPrice
                      ? `${TL.format(brand.minPrice)} – ${TL.format(brand.maxPrice)}`
                      : '—'}
                  </td>
                  <td>
                    {brand.campaignCount > 0 ? (
                      <span className="adm-pill adm-pill--emerald">
                        {brand.campaignCount} kampanya
                      </span>
                    ) : (
                      <span style={{ color: 'var(--adm-ink-3)' }}>—</span>
                    )}
                  </td>
                  <td style={{ color: 'var(--adm-ink-2)', fontSize: '0.8rem' }}>
                    {formatSyncDate(brand.lastSyncIso)}
                  </td>
                  <td>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.4rem' }}>
                      <Link
                        href={`/admin/models?brand=${encodeURIComponent(brand.slug)}`}
                        className="adm-btn adm-btn--sm"
                      >
                        Modeller
                      </Link>
                      <Link
                        href={`/admin/brands/${brand.id}`}
                        className="adm-icon-btn"
                        title="Düzenle"
                      >
                        <Edit3 size={14} />
                      </Link>
                      <button
                        type="button"
                        className="adm-icon-btn adm-icon-btn--danger"
                        onClick={() => handleDelete(brand)}
                        disabled={deleting === brand.id}
                        title="Sil"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <style jsx>{`
        .br-studio-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
          gap: 1rem;
        }
        .br-dossier {
          display: flex;
          flex-direction: column;
          justify-content: space-between;
        }
        .br-dossier__top {
          padding: 1rem 1.15rem 0.75rem;
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 0.75rem;
        }
        .br-dossier__id {
          display: flex;
          align-items: center;
          gap: 0.75rem;
        }
        .br-dossier__logo {
          width: 40px;
          height: 40px;
          border-radius: 10px;
          background: var(--adm-surface-2);
          border: 1px solid var(--adm-border);
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .br-dossier__name {
          font-size: 1rem;
          font-weight: 800;
          letter-spacing: -0.02em;
          color: var(--adm-ink);
        }
        .br-dossier__date {
          font-size: 0.73rem;
          color: var(--adm-ink-3);
          margin-top: 1px;
        }
        .br-dossier__icons {
          display: flex;
          gap: 0.35rem;
        }
        .br-dossier__band {
          margin: 0 1.15rem;
          padding: 0.65rem 0.8rem;
          border-radius: 10px;
          background: var(--adm-surface-2);
          border: 1px solid var(--adm-border);
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .br-dossier__band-lbl {
          font-size: 0.7rem;
          font-weight: 600;
          color: var(--adm-ink-3);
        }
        .br-dossier__band-val {
          font-size: 0.86rem;
          font-weight: 800;
          color: var(--adm-ink);
        }
        .br-dossier__pills {
          padding: 0.75rem 1.15rem;
          display: flex;
          flex-wrap: wrap;
          gap: 0.35rem;
        }
        .br-dossier__foot {
          padding: 0.75rem 1.15rem;
          border-top: 1px solid var(--adm-border);
          background: var(--adm-surface-2);
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 0.5rem;
        }
      `}</style>
    </div>
  );
}

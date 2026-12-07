'use client';

import Link from 'next/link';
import { useState, useTransition, useMemo } from 'react';
import {
  Search, Plus, Edit, Trash2, Car, Package,
  LayoutGrid, List, ArrowUpDown, Building2,
} from 'lucide-react';
import { deleteBrand } from '../actions';
import './brands.css';
import { BrandLogo } from '@/components/BrandLogo';

interface Brand {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
  modelCount: number;
  trimCount: number;
}

type ViewMode = 'grid' | 'list';
type SortKey = 'name' | 'modelCount' | 'trimCount';

export default function BrandsClient({ brands }: { brands: Brand[] }) {
  const [search, setSearch] = useState('');
  const [view, setView] = useState<ViewMode>('grid');
  const [sortBy, setSortBy] = useState<SortKey>('name');
  const [sortAsc, setSortAsc] = useState(true);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const filtered = useMemo(() => {
    const list = brands.filter(b =>
      b.name.toLowerCase().includes(search.toLowerCase()) ||
      b.slug.toLowerCase().includes(search.toLowerCase())
    );
    list.sort((a, b) => {
      const mul = sortAsc ? 1 : -1;
      if (sortBy === 'name') return a.name.localeCompare(b.name, 'tr') * mul;
      return ((a[sortBy] ?? 0) - (b[sortBy] ?? 0)) * mul;
    });
    return list;
  }, [brands, search, sortBy, sortAsc]);

  const toggleSort = (key: SortKey) => {
    if (sortBy === key) setSortAsc(p => !p);
    else { setSortBy(key); setSortAsc(key === 'name'); }
  };

  const handleDelete = (brand: Brand) => {
    if (!confirm(`"${brand.name}" markasını silmek istediğinize emin misiniz?`)) return;
    setDeleting(brand.id);
    startTransition(async () => {
      const result = await deleteBrand(brand.id);
      if (result?.error) alert(result.error);
      setDeleting(null);
    });
  };

  const totalModels = brands.reduce((s, b) => s + b.modelCount, 0);
  const totalTrims = brands.reduce((s, b) => s + b.trimCount, 0);

  const actBtnStyle: React.CSSProperties = {
    width: 30, height: 30, borderRadius: 8,
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    border: '1px solid var(--border-subtle)', background: 'var(--bg-glass)',
    color: 'var(--fg-muted)', cursor: 'pointer', textDecoration: 'none',
    transition: 'all .15s',
  };

  return (
    <div className="br">
      {/* Stats Row */}
      <div className="br-stats">
        <div className="br-stat">
          <div className="br-stat__icon"><Building2 size={16} /></div>
          <div className="br-stat__info">
            <span className="br-stat__val">{brands.length}</span>
            <span className="br-stat__lbl">Marka</span>
          </div>
        </div>
        <div className="br-stat">
          <div className="br-stat__icon br-stat__icon--blue"><Car size={16} /></div>
          <div className="br-stat__info">
            <span className="br-stat__val">{totalModels}</span>
            <span className="br-stat__lbl">Model</span>
          </div>
        </div>
        <div className="br-stat">
          <div className="br-stat__icon br-stat__icon--violet"><Package size={16} /></div>
          <div className="br-stat__info">
            <span className="br-stat__val">{totalTrims}</span>
            <span className="br-stat__lbl">Paket</span>
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="br-toolbar">
        <div className="br-search">
          <Search size={15} className="br-search__icon" />
          <input
            type="text"
            placeholder="Marka ara..."
            aria-label="Marka ara..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="br-search__input"
          />
          {search && (
            <button className="br-search__clear" onClick={() => setSearch('')}>×</button>
          )}
        </div>

        <div className="br-toolbar__right">
          <div className="br-sort">
            <button
              className={`br-sort__btn${sortBy === 'name' ? ' br-sort__btn--on' : ''}`}
              onClick={() => toggleSort('name')}
            >
              Ad {sortBy === 'name' && <ArrowUpDown size={12} />}
            </button>
            <button
              className={`br-sort__btn${sortBy === 'modelCount' ? ' br-sort__btn--on' : ''}`}
              onClick={() => toggleSort('modelCount')}
            >
              Model {sortBy === 'modelCount' && <ArrowUpDown size={12} />}
            </button>
            <button
              className={`br-sort__btn${sortBy === 'trimCount' ? ' br-sort__btn--on' : ''}`}
              onClick={() => toggleSort('trimCount')}
            >
              Paket {sortBy === 'trimCount' && <ArrowUpDown size={12} />}
            </button>
          </div>

          <div className="br-view-toggle">
            <button
              className={`br-view-btn${view === 'grid' ? ' br-view-btn--on' : ''}`}
              onClick={() => setView('grid')}
              title="Kart görünümü"
            >
              <LayoutGrid size={15} />
            </button>
            <button
              className={`br-view-btn${view === 'list' ? ' br-view-btn--on' : ''}`}
              onClick={() => setView('list')}
              title="Liste görünümü"
            >
              <List size={15} />
            </button>
          </div>

          <Link
            href="/admin/brands/new"
            className="br-add-btn"
          >
            <Plus size={16} />
            <span>Yeni Marka</span>
          </Link>
        </div>
      </div>

      {/* Content */}
      {filtered.length === 0 ? (
        <div className="br-empty">
          <Building2 size={40} strokeWidth={1} />
          <p>{search ? `"${search}" için sonuç bulunamadı` : 'Henüz marka eklenmemiş'}</p>
          {!search && (
            <Link href="/admin/brands/new" className="br-empty__btn">
              <Plus size={16} /> İlk markayı ekle
            </Link>
          )}
        </div>
      ) : view === 'grid' ? (
        <div className="br-grid">
          {filtered.map(brand => (
            <div
              key={brand.id}
              className={`br-card${deleting === brand.id ? ' br-card--del' : ''}`}
            >
              <div className="br-card__top">
                <div className="br-card__avatar">
                  <BrandLogo name={brand.name} slug={brand.slug} />
                </div>
                <div className="br-card__actions">
                  <Link href={`/admin/brands/${brand.id}`} style={actBtnStyle} title="Düzenle">
                    <Edit size={14} />
                  </Link>
                  <button
                    style={actBtnStyle}
                    onClick={() => handleDelete(brand)}
                    disabled={deleting === brand.id}
                    title="Sil"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
              <div className="br-card__name">{brand.name}</div>
              <div className="br-card__slug">/{brand.slug}</div>
              <div className="br-card__metrics">
                <div className="br-card__metric">
                  <Car size={13} />
                  <span>{brand.modelCount} model</span>
                </div>
                <div className="br-card__metric">
                  <Package size={13} />
                  <span>{brand.trimCount} paket</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="br-list">
          {filtered.map(brand => (
            <div
              key={brand.id}
              className={`br-row${deleting === brand.id ? ' br-row--del' : ''}`}
            >
              <div className="br-row__left">
                <div className="br-row__avatar">
                  <BrandLogo name={brand.name} slug={brand.slug} />
                </div>
                <div className="br-row__info">
                  <span className="br-row__name">{brand.name}</span>
                  <span className="br-row__slug">/{brand.slug}</span>
                </div>
              </div>
              <div className="br-row__metrics">
                <span className="br-row__metric"><Car size={13} /> {brand.modelCount} model</span>
                <span className="br-row__metric"><Package size={13} /> {brand.trimCount} paket</span>
              </div>
              <div className="br-row__actions">
                <Link href={`/admin/brands/${brand.id}`} style={actBtnStyle} title="Düzenle">
                  <Edit size={14} />
                </Link>
                <button
                  style={actBtnStyle}
                  onClick={() => handleDelete(brand)}
                  disabled={deleting === brand.id}
                  title="Sil"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Result count */}
      {search && filtered.length > 0 && (
        <div className="br-count">{filtered.length} sonuç bulundu</div>
      )}

    </div>
  );
}

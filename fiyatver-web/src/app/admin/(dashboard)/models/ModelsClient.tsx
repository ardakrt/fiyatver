'use client';

import Link from 'next/link';
import { useState, useTransition, useMemo } from 'react';
import {
  Search, Plus, Edit, Trash2, Car, Package,
  LayoutGrid, List, ArrowUpDown, Building2, Settings2, TrendingUp,
} from 'lucide-react';
import { deleteModel } from '../actions';
import './models.css';

interface Model {
  id: string;
  name: string;
  slug: string;
  createdAt?: string;
  brand: {
    name: string;
    slug: string;
  };
  _count?: {
    trims: number;
    options: number;
  } | null;
  minPrice?: number | null;
}

type ViewMode = 'grid' | 'list';
type SortKey = 'name' | 'brand' | 'trims' | 'options' | 'cheapest' | 'expensive' | 'newest';

export default function ModelsClient({ models }: { models: Model[] }) {
  const [search, setSearch] = useState('');
  const [view, setView] = useState<ViewMode>('grid');
  const [sortBy, setSortBy] = useState<SortKey>('brand');
  const [sortAsc, setSortAsc] = useState(true);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const filtered = useMemo(() => {
    const list = models.filter(m =>
      m.name.toLowerCase().includes(search.toLowerCase()) ||
      m.brand.name.toLowerCase().includes(search.toLowerCase()) ||
      m.slug.toLowerCase().includes(search.toLowerCase())
    );
    list.sort((a, b) => {
      const mul = sortAsc ? 1 : -1;
      if (sortBy === 'name') return a.name.localeCompare(b.name, 'tr') * mul;
      if (sortBy === 'brand') return a.brand.name.localeCompare(b.brand.name, 'tr') * mul;
      if (sortBy === 'trims') return ((a._count?.trims ?? 0) - (b._count?.trims ?? 0)) * mul;
      if (sortBy === 'options') return ((a._count?.options ?? 0) - (b._count?.options ?? 0)) * mul;
      if (sortBy === 'cheapest') {
        const pa = a.minPrice ?? Infinity;
        const pb = b.minPrice ?? Infinity;
        return (pa - pb) * mul;
      }
      if (sortBy === 'expensive') {
        const pa = a.minPrice ?? -Infinity;
        const pb = b.minPrice ?? -Infinity;
        return (pb - pa) * mul;
      }
      if (sortBy === 'newest') {
        const da = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const db = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return (db - da) * mul;
      }
      return 0;
    });
    return list;
  }, [models, search, sortBy, sortAsc]);

  const toggleSort = (key: SortKey) => {
    if (sortBy === key) setSortAsc(p => !p);
    else { setSortBy(key); setSortAsc(key === 'name' || key === 'brand' || key === 'newest'); }
  };

  const handleDelete = (model: Model) => {
    if (!confirm(`"${model.brand.name} ${model.name}" modelini silmek istediğinize emin misiniz?`)) return;
    setDeleting(model.id);
    startTransition(async () => {
      const result = await deleteModel(model.id);
      if (result?.error) alert(result.error);
      setDeleting(null);
    });
  };

  const totalTrims = models.reduce((s, m) => s + (m._count?.trims ?? 0), 0);
  const totalOptions = models.reduce((s, m) => s + (m._count?.options ?? 0), 0);
  const uniqueBrands = new Set(models.map(m => m.brand.slug)).size;

  return (
    <div className="md">
      {/* Stats Row */}
      <div className="md-stats">
        <div className="md-stat">
          <div className="md-stat__icon"><Car size={16} /></div>
          <div className="md-stat__info">
            <span className="md-stat__val">{models.length}</span>
            <span className="md-stat__lbl">Model</span>
          </div>
        </div>
        <div className="md-stat">
          <div className="md-stat__icon md-stat__icon--blue"><Building2 size={16} /></div>
          <div className="md-stat__info">
            <span className="md-stat__val">{uniqueBrands}</span>
            <span className="md-stat__lbl">Marka</span>
          </div>
        </div>
        <div className="md-stat">
          <div className="md-stat__icon md-stat__icon--violet"><Package size={16} /></div>
          <div className="md-stat__info">
            <span className="md-stat__val">{totalTrims}</span>
            <span className="md-stat__lbl">Paket</span>
          </div>
        </div>
        <div className="md-stat">
          <div className="md-stat__icon md-stat__icon--green"><Settings2 size={16} /></div>
          <div className="md-stat__info">
            <span className="md-stat__val">{totalOptions}</span>
            <span className="md-stat__lbl">Opsiyon</span>
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="md-toolbar">
        <div className="md-search">
          <Search size={15} className="md-search__icon" />
          <input aria-label='Girdi alanı'
            type="text"
            placeholder="Model veya marka ara..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="md-search__input"
          />
          {search && (
            <button className="md-search__clear" onClick={() => setSearch('')}>×</button>
          )}
        </div>

        <div className="md-toolbar__right">
          <div className="md-sort">
            <button
              className={`md-sort__btn${sortBy === 'brand' ? ' md-sort__btn--on' : ''}`}
              onClick={() => toggleSort('brand')}
            >
              Marka {sortBy === 'brand' && <ArrowUpDown size={12} />}
            </button>
            <button
              className={`md-sort__btn${sortBy === 'name' ? ' md-sort__btn--on' : ''}`}
              onClick={() => toggleSort('name')}
            >
              Ad {sortBy === 'name' && <ArrowUpDown size={12} />}
            </button>
            <button
              className={`md-sort__btn${sortBy === 'trims' ? ' md-sort__btn--on' : ''}`}
              onClick={() => toggleSort('trims')}
            >
              Paket {sortBy === 'trims' && <ArrowUpDown size={12} />}
            </button>
            <button
              className={`md-sort__btn${sortBy === 'cheapest' ? ' md-sort__btn--on' : ''}`}
              onClick={() => toggleSort('cheapest')}
            >
              En Ucuz {sortBy === 'cheapest' && <ArrowUpDown size={12} />}
            </button>
            <button
              className={`md-sort__btn${sortBy === 'expensive' ? ' md-sort__btn--on' : ''}`}
              onClick={() => toggleSort('expensive')}
            >
              En Pahalı {sortBy === 'expensive' && <ArrowUpDown size={12} />}
            </button>
            <button
              className={`md-sort__btn${sortBy === 'newest' ? ' md-sort__btn--on' : ''}`}
              onClick={() => toggleSort('newest')}
            >
              Son Eklenen {sortBy === 'newest' && <ArrowUpDown size={12} />}
            </button>
          </div>

          <div className="md-view-toggle">
            <button
              className={`md-view-btn${view === 'grid' ? ' md-view-btn--on' : ''}`}
              onClick={() => setView('grid')}
              title="Kart görünümü"
            >
              <LayoutGrid size={15} />
            </button>
            <button
              className={`md-view-btn${view === 'list' ? ' md-view-btn--on' : ''}`}
              onClick={() => setView('list')}
              title="Liste görünümü"
            >
              <List size={15} />
            </button>
          </div>

          <Link href="/admin/models/new" className="md-add-btn">
            <Plus size={16} />
            <span>Yeni Model</span>
          </Link>
        </div>
      </div>

      {/* Content */}
      {filtered.length === 0 ? (
        <div className="md-empty">
          <Car size={40} strokeWidth={1} />
          <p>{search ? `"${search}" için sonuç bulunamadı` : 'Henüz model eklenmemiş'}</p>
          {!search && (
            <Link href="/admin/models/new" className="md-empty__btn">
              <Plus size={16} /> İlk modeli ekle
            </Link>
          )}
        </div>
      ) : view === 'grid' ? (
        <div className="md-grid">
          {filtered.map(model => (
            <div
              key={model.id}
              className={`md-card${deleting === model.id ? ' md-card--del' : ''}`}
            >
              <div className="md-card__top">
                <div className="md-card__avatar">{model.name[0]}</div>
                <div className="md-card__actions">
                  <Link href={`/admin/models/${model.id}`} className="md-card__act" title="Düzenle">
                    <Edit size={14} />
                  </Link>
                  <button
                    className="md-card__act md-card__act--del"
                    onClick={() => handleDelete(model)}
                    disabled={deleting === model.id}
                    title="Sil"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
              <div className="md-card__brand">{model.brand.name}</div>
              <div className="md-card__name">{model.name}</div>
              <div className="md-card__slug">/{model.slug}</div>
              {model.minPrice != null && (
                <div className="md-card__price">
                  <TrendingUp size={13} />
                  <span>{model.minPrice.toLocaleString('tr-TR')} ₺</span>
                </div>
              )}
              <div className="md-card__metrics">
                <div className="md-card__metric">
                  <Package size={13} />
                  <span>{model._count?.trims ?? 0} paket</span>
                </div>
                <div className="md-card__metric">
                  <Settings2 size={13} />
                  <span>{model._count?.options ?? 0} opsiyon</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="md-list">
          {filtered.map(model => (
            <div
              key={model.id}
              className={`md-row${deleting === model.id ? ' md-row--del' : ''}`}
            >
              <div className="md-row__left">
                <div className="md-row__avatar">{model.name[0]}</div>
                <div className="md-row__info">
                  <span className="md-row__name">{model.brand.name} — {model.name}</span>
                  <span className="md-row__slug">/{model.slug}</span>
                </div>
              </div>
              <div className="md-row__metrics">
                {model.minPrice != null && (
                  <span className="md-row__metric md-row__metric--price"><TrendingUp size={13} /> {model.minPrice.toLocaleString('tr-TR')} ₺</span>
                )}
                <span className="md-row__metric"><Package size={13} /> {model._count?.trims ?? 0} paket</span>
                <span className="md-row__metric"><Settings2 size={13} /> {model._count?.options ?? 0} opsiyon</span>
              </div>
              <div className="md-row__actions">
                <Link href={`/admin/models/${model.id}`} className="md-card__act" title="Düzenle">
                  <Edit size={14} />
                </Link>
                <button
                  className="md-card__act md-card__act--del"
                  onClick={() => handleDelete(model)}
                  disabled={deleting === model.id}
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
        <div className="md-count">{filtered.length} sonuç bulundu</div>
      )}

    </div>
  );
}

'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Fragment, useMemo, useState, useTransition } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Car,
  Check,
  Edit3,
  Plus,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { deleteTrim, quickUpdateTrimAndPrice } from '../actions';

export interface TrimRowItem {
  id: string;
  name: string;
  engine: string | null;
  gear: string | null;
  fuel: string | null;
  powerHp: number | null;
  wltpRangeKm: number | null;
  batteryKwh: number | null;
  fuelConsumption: number | null;
  acceleration0to100: number | null;
  latestPrice: number | null;
  campaignPrice: number | null;
  prevPrice: number | null;
  deltaTl: number | null;
  deltaPct: number | null;
  lastPriceDateIso: string | null;
  priceRecordCount: number;
  model: {
    name: string;
    slug: string;
    imageUrl: string | null;
    bodyType: string | null;
    vehicleCategory: string;
    brand: {
      name: string;
      slug: string;
    };
  };
}

type CategoryFilter = 'ALL' | 'Binek' | 'Ticari' | 'Motosiklet';
type StateFilter = 'ALL' | 'campaign' | 'hiked' | 'dropped' | 'unpriced';
type SortMode = 'brand' | 'price-asc' | 'price-desc' | 'discount' | 'delta';

const PAGE_SIZE = 60;
const TL = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  maximumFractionDigits: 0,
});

function buildTechLine(t: TrimRowItem): string {
  const parts: string[] = [];
  if (t.engine) parts.push(t.engine);
  if (t.fuel) parts.push(t.fuel === 'Hybrid' ? 'Hibrit' : t.fuel);
  if (t.gear) parts.push(t.gear);
  if (t.powerHp) parts.push(`${t.powerHp} BG`);
  if (t.wltpRangeKm) parts.push(`${t.wltpRangeKm} km menzil`);
  else if (t.fuelConsumption) parts.push(`${t.fuelConsumption} L/100km`);
  if (t.batteryKwh) parts.push(`${t.batteryKwh} kWh`);
  return parts.length > 0 ? parts.join(' · ') : 'Teknik veri girilmedi';
}

export default function TrimsClient({ trims }: { trims: TrimRowItem[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get('q') || '';
  const initialFuel = searchParams.get('fuel') || 'ALL';
  const initialFilter = searchParams.get('filter');

  const [search, setSearch] = useState(initialQuery);
  const [brandSlug, setBrandSlug] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');
  const [fuelFilter, setFuelFilter] = useState<string>(initialFuel);
  const [stateFilter, setStateFilter] = useState<StateFilter>(() =>
    initialFilter === 'campaign' ? 'campaign' : 'ALL'
  );
  const [sortMode, setSortMode] = useState<SortMode>('brand');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [isSaving, startSaveTransition] = useTransition();
  const [, startDeleteTransition] = useTransition();

  const stats = useMemo(() => {
    let withPrices = 0;
    let campaignCount = 0;
    let hikedCount = 0;
    let droppedCount = 0;
    let motoCount = 0;
    let totalRecords = 0;
    const brandMap = new Map<string, string>();

    for (const t of trims) {
      brandMap.set(t.model.brand.slug, t.model.brand.name);
      if (t.latestPrice && t.latestPrice > 0) withPrices++;
      if (t.campaignPrice) campaignCount++;
      if (t.deltaTl && t.deltaTl > 0) hikedCount++;
      if (t.deltaTl && t.deltaTl < 0) droppedCount++;
      if (t.model.vehicleCategory === 'Motosiklet') motoCount++;
      totalRecords += t.priceRecordCount;
    }

    const brands = Array.from(brandMap.entries())
      .map(([slug, name]) => ({ slug, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'tr'));

    return {
      withPrices,
      campaignCount,
      hikedCount,
      droppedCount,
      motoCount,
      totalRecords,
      brands,
    };
  }, [trims]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = trims.filter((t) => {
      if (categoryFilter !== 'ALL' && t.model.vehicleCategory !== categoryFilter) return false;
      if (brandSlug !== 'ALL' && t.model.brand.slug !== brandSlug) return false;
      if (fuelFilter !== 'ALL' && t.fuel !== fuelFilter) return false;
      if (stateFilter === 'campaign' && !t.campaignPrice) return false;
      if (stateFilter === 'hiked' && !(t.deltaTl && t.deltaTl > 0)) return false;
      if (stateFilter === 'dropped' && !(t.deltaTl && t.deltaTl < 0)) return false;
      if (stateFilter === 'unpriced' && t.latestPrice && t.latestPrice > 0) return false;

      if (q) {
        const fullTitle = `${t.model.brand.name} ${t.model.name} ${t.name}`.toLowerCase();
        const eng = (t.engine || '').toLowerCase();
        if (!fullTitle.includes(q) && !eng.includes(q)) return false;
      }
      return true;
    });

    if (sortMode === 'price-asc') {
      return [...list].sort(
        (a, b) =>
          (a.campaignPrice ?? a.latestPrice ?? Infinity) -
          (b.campaignPrice ?? b.latestPrice ?? Infinity)
      );
    }
    if (sortMode === 'price-desc') {
      return [...list].sort(
        (a, b) =>
          (b.campaignPrice ?? b.latestPrice ?? -Infinity) -
          (a.campaignPrice ?? a.latestPrice ?? -Infinity)
      );
    }
    if (sortMode === 'discount') {
      const disc = (x: TrimRowItem) =>
        x.latestPrice && x.campaignPrice ? x.latestPrice - x.campaignPrice : 0;
      return [...list].sort((a, b) => disc(b) - disc(a));
    }
    if (sortMode === 'delta') {
      return [...list].sort((a, b) => Math.abs(b.deltaTl ?? 0) - Math.abs(a.deltaTl ?? 0));
    }
    return list;
  }, [trims, search, brandSlug, categoryFilter, fuelFilter, stateFilter, sortMode]);

  const visibleTrims = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount]
  );

  const handleDelete = (trim: TrimRowItem) => {
    if (
      !confirm(
        `"${trim.model.brand.name} ${trim.model.name} — ${trim.name}" paketini yayından kaldırmak istediğinize emin misiniz?`
      )
    )
      return;
    setDeleting(trim.id);
    startDeleteTransition(async () => {
      const result = await deleteTrim(trim.id);
      if (result?.error) alert(result.error);
      setDeleting(null);
    });
  };

  const handleInlineSave = (trimId: string, e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setEditError(null);
    const formData = new FormData(e.currentTarget);
    startSaveTransition(async () => {
      const res = await quickUpdateTrimAndPrice(trimId, formData);
      if (res?.error) {
        setEditError(res.error);
        return;
      }
      setEditingId(null);
      setSavedId(trimId);
      router.refresh();
      setTimeout(() => setSavedId((cur) => (cur === trimId ? null : cur)), 2800);
    });
  };

  return (
    <div className="adm-page">
      {/* Header */}
      <header className="adm-page-head">
        <div>
          <h1 className="adm-title">Paketler &amp; Fiyat Masası</h1>
          <p className="adm-subtitle">
            {trims.length.toLocaleString('tr-TR')} donanım paketinin liste ve kampanya fiyatlarını, son fiyat değişimlerini ve teknik verilerini satır içinden anında düzenleyin.
          </p>
        </div>
        <div className="adm-head-actions">
          <Link href="/admin/scraper" className="adm-btn">
            Resmi Listeleri Çek
          </Link>
          <Link href="/admin/trims/new" className="adm-btn adm-btn--primary">
            <Plus size={15} />
            <span>Yeni Paket &amp; Fiyat Ekle</span>
          </Link>
        </div>
      </header>

      {/* Summary Ledger */}
      <section className="adm-ledger">
        <div className="adm-ledger__cell">
          <span className="adm-ledger__label">Fiyatlı Donanım Paketi</span>
          <strong className="adm-ledger__value">
            {stats.withPrices.toLocaleString('tr-TR')} / {trims.length.toLocaleString('tr-TR')}
          </strong>
          <span className="adm-ledger__detail">
            {stats.brands.length} aktif distribütör markada
          </span>
        </div>
        <div className="adm-ledger__cell">
          <span className="adm-ledger__label">Resmi Kampanyalılar</span>
          <strong className="adm-ledger__value" style={{ color: 'var(--adm-accent)' }}>
            {stats.campaignCount} Paket
          </strong>
          <span className="adm-ledger__detail">Kampanyalı anahtar teslim fiyatı tanımlı</span>
        </div>
        <div className="adm-ledger__cell">
          <span className="adm-ledger__label">Son Fiyat Hareketleri</span>
          <strong className="adm-ledger__value">
            {stats.hikedCount + stats.droppedCount} Değişim
          </strong>
          <span className="adm-ledger__detail">
            {stats.droppedCount} indirim · {stats.hikedCount} zam kaydı
          </span>
        </div>
        <div className="adm-ledger__cell">
          <span className="adm-ledger__label">Fiyat Arşivi Derinliği</span>
          <strong className="adm-ledger__value">
            {stats.totalRecords.toLocaleString('tr-TR')} Kayıt
          </strong>
          <span className="adm-ledger__detail">Tarihsel fiyat grafikleri için saklanan veri</span>
        </div>
      </section>

      {/* Toolbar */}
      <div className="adm-toolbar">
        <div className="adm-toolbar__group" style={{ flex: 1 }}>
          <div className="adm-search">
            <Search size={15} />
            <input
              type="text"
              placeholder="Marka, model, paket veya motor ara..."
              aria-label="Paket ve fiyat ara"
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
                { key: 'ALL', label: 'Tümü' },
                { key: 'Binek', label: 'Binek' },
                { key: 'Ticari', label: 'Ticari' },
                ...(stats.motoCount > 0
                  ? [{ key: 'Motosiklet' as const, label: 'Motosiklet' }]
                  : []),
              ] as const
            ).map((c) => (
              <button
                key={c.key}
                type="button"
                role="tab"
                aria-selected={categoryFilter === c.key}
                className={`adm-tab${categoryFilter === c.key ? ' adm-tab--active' : ''}`}
                onClick={() => {
                  setCategoryFilter(c.key);
                  setVisibleCount(PAGE_SIZE);
                }}
              >
                {c.label}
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
            {stats.brands.map((b) => (
              <option key={b.slug} value={b.slug}>
                {b.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Yakıta göre filtrele"
            className="adm-select"
            value={fuelFilter}
            onChange={(e) => {
              setFuelFilter(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
          >
            <option value="ALL">Tüm Yakıtlar</option>
            <option value="Benzin">Benzin</option>
            <option value="Hybrid">Hibrit</option>
            <option value="Elektrik">Elektrik</option>
            <option value="Dizel">Dizel</option>
          </select>

          <select
            aria-label="Fiyat durumuna göre filtrele"
            className="adm-select"
            value={stateFilter}
            onChange={(e) => {
              setStateFilter(e.target.value as StateFilter);
              setVisibleCount(PAGE_SIZE);
            }}
          >
            <option value="ALL">Durum: Tüm Paketler</option>
            <option value="campaign">Sadece Kampanyalılar ({stats.campaignCount})</option>
            <option value="dropped">Son İndirime Girenler ({stats.droppedCount})</option>
            <option value="hiked">Son Zamlananlar ({stats.hikedCount})</option>
            <option value="unpriced">Fiyatı Girilmemişler</option>
          </select>

          <select
            aria-label="Paket sıralaması"
            className="adm-select"
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
          >
            <option value="brand">Sırala: Marka &amp; Model</option>
            <option value="price-asc">Sırala: En Düşük Fiyat</option>
            <option value="price-desc">Sırala: En Yüksek Fiyat</option>
            <option value="discount">Sırala: En Yüksek Kampanya</option>
            <option value="delta">Sırala: En Yüksek Fiyat Değişimi</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="adm-sheet adm-table-wrap">
        {filtered.length === 0 ? (
          <div className="adm-empty">
            <p className="adm-empty__title">Seçilen filtrelere uygun donanım paketi bulunamadı</p>
            <p className="adm-empty__sub">Arama metnini veya durum filtresini temizleyebilirsiniz.</p>
          </div>
        ) : (
          <table className="adm-table">
            <thead>
              <tr>
                <th>Model &amp; Donanım Paketi</th>
                <th>Motor &amp; Teknik Özellikler</th>
                <th>Liste Fiyatı</th>
                <th>Kampanya / Net Avantaj</th>
                <th>Önceki Fiyata Göre</th>
                <th>Son Tarih</th>
                <th style={{ textAlign: 'right' }}>İşlemler</th>
              </tr>
            </thead>
            <tbody>
              {visibleTrims.map((t) => {
                const isEditing = editingId === t.id;
                const isSaved = savedId === t.id;
                const discountTl =
                  t.latestPrice && t.campaignPrice ? t.latestPrice - t.campaignPrice : null;
                const discountPct =
                  discountTl && t.latestPrice
                    ? Math.round((discountTl / t.latestPrice) * 1000) / 10
                    : null;

                const liveHref =
                  t.model.vehicleCategory === 'Motosiklet'
                    ? `/motosiklet/${t.model.brand.slug}/${t.model.slug}`
                    : `/fiyatlar/${t.model.brand.slug}/${t.model.slug}`;

                return (
                  <Fragment key={t.id}>
                    <tr style={{ opacity: deleting === t.id ? 0.5 : 1 }}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
                          <div className="adm-car-thumb" style={{ width: 58, height: 38 }}>
                            {t.model.imageUrl ? (
                              <Image
                                src={t.model.imageUrl}
                                alt={`${t.model.brand.name} ${t.model.name}`}
                                fill
                                sizes="58px"
                                style={{ objectFit: 'contain', padding: '2px' }}
                                unoptimized
                              />
                            ) : (
                              <Car size={15} />
                            )}
                          </div>
                          <div>
                            <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>
                              {t.model.brand.name} {t.model.name}
                            </div>
                            <div style={{ fontSize: '0.78rem', color: 'var(--adm-ink-2)', fontWeight: 600 }}>
                              {t.name}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td style={{ maxWidth: 300 }}>
                        <span style={{ fontSize: '0.78rem', color: 'var(--adm-ink-2)', lineHeight: 1.4 }}>
                          {buildTechLine(t)}
                        </span>
                      </td>

                      <td>
                        {t.latestPrice ? (
                          <span
                            style={{
                              fontWeight: t.campaignPrice ? 600 : 800,
                              textDecoration: t.campaignPrice ? 'line-through' : 'none',
                              color: t.campaignPrice ? 'var(--adm-ink-3)' : 'var(--adm-ink)',
                            }}
                          >
                            {TL.format(t.latestPrice)}
                          </span>
                        ) : (
                          <span className="adm-pill adm-pill--amber">Fiyat girilmedi</span>
                        )}
                      </td>

                      <td>
                        {t.campaignPrice && discountTl ? (
                          <div>
                            <div style={{ fontWeight: 800, color: 'var(--adm-accent)' }}>
                              {TL.format(t.campaignPrice)}
                            </div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--adm-ink-3)' }}>
                              <Tag size={10} style={{ display: 'inline', marginRight: 3 }} />
                              {TL.format(discountTl)} (-%{discountPct})
                            </div>
                          </div>
                        ) : (
                          <span style={{ color: 'var(--adm-ink-3)' }}>—</span>
                        )}
                      </td>

                      <td>
                        {t.deltaTl && t.deltaPct !== null ? (
                          <span
                            className={`adm-pill ${
                              t.deltaTl < 0 ? 'adm-pill--emerald' : 'adm-pill--amber'
                            }`}
                          >
                            {t.deltaTl < 0 ? (
                              <ArrowDownRight size={12} />
                            ) : (
                              <ArrowUpRight size={12} />
                            )}
                            {t.deltaTl > 0 ? `+${TL.format(t.deltaTl)}` : TL.format(t.deltaTl)} (
                            {t.deltaPct > 0 ? `+${t.deltaPct}%` : `${t.deltaPct}%`})
                          </span>
                        ) : (
                          <span style={{ color: 'var(--adm-ink-3)', fontSize: '0.76rem' }}>
                            Değişim yok
                          </span>
                        )}
                      </td>

                      <td style={{ fontSize: '0.77rem', color: 'var(--adm-ink-3)' }}>
                        {t.lastPriceDateIso
                          ? new Date(t.lastPriceDateIso).toLocaleDateString('tr-TR', {
                              day: 'numeric',
                              month: 'short',
                            })
                          : '—'}
                        {isSaved && (
                          <span
                            className="adm-pill adm-pill--emerald"
                            style={{ marginLeft: 6 }}
                          >
                            <Check size={11} /> Kaydedildi
                          </span>
                        )}
                      </td>

                      <td>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.38rem' }}>
                          <button
                            type="button"
                            className={`adm-btn adm-btn--sm${isEditing ? ' adm-btn--primary' : ''}`}
                            onClick={() => {
                              setEditError(null);
                              setEditingId(isEditing ? null : t.id);
                            }}
                          >
                            <Edit3 size={13} />
                            <span>{isEditing ? 'Kapat' : 'Fiyat Düzenle'}</span>
                          </button>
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
                            onClick={() => handleDelete(t)}
                            disabled={deleting === t.id}
                            title="Paketi pasife al"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>

                    {/* Inline Price & Spec Editor Row */}
                    {isEditing && (
                      <tr>
                        <td
                          colSpan={7}
                          style={{
                            background: 'var(--adm-surface-2)',
                            padding: '1rem 1.25rem',
                          }}
                        >
                          <form onSubmit={(e) => handleInlineSave(t.id, e)}>
                            {editError && (
                              <div className="adm-alert" style={{ marginBottom: '0.75rem' }}>
                                {editError}
                              </div>
                            )}

                            <div className="tr-edit-grid">
                              <div className="adm-field">
                                <label className="adm-label">Liste Fiyatı (₺)</label>
                                <input
                                  name="amount"
                                  type="number"
                                  min={1}
                                  step="1"
                                  defaultValue={t.latestPrice ?? ''}
                                  placeholder="Örn: 1850000"
                                  className="adm-input"
                                />
                              </div>

                              <div className="adm-field">
                                <label className="adm-label">Kampanyalı Fiyat (₺, Opsiyonel)</label>
                                <input
                                  name="campaignAmount"
                                  type="number"
                                  min={1}
                                  step="1"
                                  defaultValue={t.campaignPrice ?? ''}
                                  placeholder="İndirim yoksa boş bırakın"
                                  className="adm-input"
                                />
                              </div>

                              <div className="adm-field">
                                <label className="adm-label">Paket Adı</label>
                                <input
                                  name="name"
                                  type="text"
                                  required
                                  defaultValue={t.name}
                                  className="adm-input"
                                />
                              </div>

                              <div className="adm-field">
                                <label className="adm-label">Motor Tanımı</label>
                                <input
                                  name="engine"
                                  type="text"
                                  defaultValue={t.engine ?? ''}
                                  placeholder="Örn: 1.5 eTSI"
                                  className="adm-input"
                                />
                              </div>

                              <div className="adm-field">
                                <label className="adm-label">Yakıt</label>
                                <select
                                  name="fuel"
                                  defaultValue={t.fuel ?? ''}
                                  className="adm-select"
                                >
                                  <option value="">Seçilmedi</option>
                                  <option value="Benzin">Benzin</option>
                                  <option value="Hybrid">Hibrit</option>
                                  <option value="Elektrik">Elektrik</option>
                                  <option value="Dizel">Dizel</option>
                                </select>
                              </div>

                              <div className="adm-field">
                                <label className="adm-label">Şanzıman</label>
                                <select
                                  name="gear"
                                  defaultValue={t.gear ?? ''}
                                  className="adm-select"
                                >
                                  <option value="">Seçilmedi</option>
                                  <option value="Otomatik">Otomatik</option>
                                  <option value="Manuel">Manuel</option>
                                </select>
                              </div>

                              <div className="adm-field">
                                <label className="adm-label">Motor Gücü (BG)</label>
                                <input
                                  name="powerHp"
                                  type="number"
                                  min={1}
                                  max={2500}
                                  defaultValue={t.powerHp ?? ''}
                                  placeholder="Örn: 150"
                                  className="adm-input"
                                />
                              </div>

                              <div className="adm-field">
                                <label className="adm-label">WLTP Menzil (km)</label>
                                <input
                                  name="wltpRangeKm"
                                  type="number"
                                  min={1}
                                  max={2000}
                                  defaultValue={t.wltpRangeKm ?? ''}
                                  placeholder="Elektrikli ise km"
                                  className="adm-input"
                                />
                              </div>
                            </div>

                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                marginTop: '0.85rem',
                                flexWrap: 'wrap',
                                gap: '0.5rem',
                              }}
                            >
                              <span className="adm-hint">
                                Fiyatı değiştirdiğinizde eski fiyat geçmişte korunur ve yeni tarihsel kayıt eklenir.
                              </span>
                              <div style={{ display: 'flex', gap: '0.45rem' }}>
                                <button
                                  type="button"
                                  className="adm-btn adm-btn--sm"
                                  onClick={() => setEditingId(null)}
                                >
                                  Vazgeç
                                </button>
                                <button
                                  type="submit"
                                  className="adm-btn adm-btn--sm adm-btn--accent"
                                  disabled={isSaving}
                                >
                                  <Check size={14} />
                                  <span>{isSaving ? 'Kaydediliyor...' : 'Fiyat ve Paketi Kaydet'}</span>
                                </button>
                              </div>
                            </div>
                          </form>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {visibleCount < filtered.length && (
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <button
            type="button"
            className="adm-btn"
            onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
          >
            Daha Fazla Paket Göster ({filtered.length - visibleCount} paket kaldı)
          </button>
        </div>
      )}

      <style jsx>{`
        .tr-edit-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 0.75rem;
        }
        @media (max-width: 960px) {
          .tr-edit-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
        @media (max-width: 560px) {
          .tr-edit-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
}

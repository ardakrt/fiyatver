'use client';

import Link from 'next/link';
import { Trash2, Plus, Search, Fuel, Settings2, Zap, Package, ChevronRight } from 'lucide-react';
import { useState, useTransition, useMemo } from 'react';
import { deleteTrim } from '../actions';

interface Trim {
    id: string;
    name: string;
    engine: string | null;
    gear: string | null;
    fuel: string | null;
    model: {
        name: string;
        brand: {
            name: string;
        };
    };
    _count?: {
        prices: number;
    } | null;
}

/* ─── Yakıt ikonu ─── */
function FuelBadge({ fuel }: { fuel: string | null }) {
    if (!fuel) return <span className="tr-nil">—</span>;
    const isElectric = fuel.toLowerCase().includes('elektrik') || fuel.toLowerCase().includes('electr');
    return (
        <span className="tr-badge">
            {isElectric ? <Zap size={11} /> : <Fuel size={11} />}
            {fuel}
        </span>
    );
}

/* ─── Vites ikonu ─── */
function GearBadge({ gear }: { gear: string | null }) {
    if (!gear) return <span className="tr-nil">—</span>;
    return (
        <span className="tr-badge tr-badge--gear">
            <Settings2 size={11} />
            {gear}
        </span>
    );
}

/* ─── Fiyat sayacı ─── */
function PriceCount({ count }: { count: number }) {
    return (
        <span className={`tr-count ${count > 0 ? 'tr-count--ok' : 'tr-count--zero'}`}>
            {count}
        </span>
    );
}

/* ─── Brand avatar ─── */
function Avatar({ name }: { name: string }) {
    return (
        <div className="tr-avatar">
            {name.slice(0, 2).toUpperCase()}
        </div>
    );
}

export default function TrimsClient({ trims }: { trims: Trim[] }) {
    const [search, setSearch] = useState('');
    const [deleting, setDeleting] = useState<string | null>(null);
    const [, startTransition] = useTransition();

    const filtered = useMemo(() => {
        const q = search.toLowerCase();
        if (!q) return trims;
        return trims.filter(t =>
            t.name.toLowerCase().includes(q) ||
            t.model.name.toLowerCase().includes(q) ||
            t.model.brand.name.toLowerCase().includes(q) ||
            (t.engine && t.engine.toLowerCase().includes(q)) ||
            (t.fuel && t.fuel.toLowerCase().includes(q)) ||
            (t.gear && t.gear.toLowerCase().includes(q))
        );
    }, [trims, search]);

    /* Özet istatistikler */
    const totalPrices = trims.reduce((s, t) => s + (t._count?.prices ?? 0), 0);
    const withPrices = trims.filter(t => (t._count?.prices ?? 0) > 0).length;
    const brands = new Set(trims.map(t => t.model.brand.name)).size;

    const handleDelete = (trim: Trim) => {
        if (!confirm(`"${trim.name}" paketini silmek istediğinize emin misiniz?`)) return;
        setDeleting(trim.id);
        startTransition(async () => {
            const result = await deleteTrim(trim.id);
            if (result?.error) alert(result.error);
            setDeleting(null);
        });
    };

    return (
        <div className="tr-root">

            {/* ── Başlık ── */}
            <div className="tr-header">
                <div>
                    <h1 className="tr-title">Paketler</h1>
                    <p className="tr-sub">{trims.length} paket · {brands} marka</p>
                </div>
                <Link href="/admin/trims/new" className="tr-add">
                    <Plus size={16} strokeWidth={2.5} />
                    Yeni Paket
                </Link>
            </div>

            {/* ── Stat şeridi ── */}
            <div className="tr-stats">
                <div className="tr-stat">
                    <span className="tr-stat__val">{trims.length}</span>
                    <span className="tr-stat__lbl">Toplam Paket</span>
                </div>
                <div className="tr-stat-div" />
                <div className="tr-stat">
                    <span className="tr-stat__val">{withPrices}</span>
                    <span className="tr-stat__lbl">Fiyatlı</span>
                </div>
                <div className="tr-stat-div" />
                <div className="tr-stat">
                    <span className="tr-stat__val">{totalPrices}</span>
                    <span className="tr-stat__lbl">Toplam Kayıt</span>
                </div>
                <div className="tr-stat-div" />
                <div className="tr-stat">
                    <span className="tr-stat__val">{brands}</span>
                    <span className="tr-stat__lbl">Marka</span>
                </div>
            </div>

            {/* ── Arama ── */}
            <div className="tr-search-row">
                <div className="tr-search">
                    <Search size={14} className="tr-search__icon" />
                    <input aria-label='Girdi alanı'
                        type="text"
                        placeholder="Paket, model veya marka ara..."
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        className="tr-search__input"
                    />
                    {search && (
                        <button className="tr-search__clear" onClick={() => setSearch('')}>✕</button>
                    )}
                </div>
                <span className="tr-result-count">
                    {filtered.length === trims.length
                        ? `${trims.length} paket`
                        : `${filtered.length} / ${trims.length} sonuç`}
                </span>
            </div>

            {/* ── Liste ── */}
            <div className="tr-list">
                {filtered.length === 0 ? (
                    <div className="tr-empty">
                        <Package size={36} strokeWidth={1} />
                        <p>{search ? 'Aramanızla eşleşen paket bulunamadı.' : 'Henüz paket eklenmemiş.'}</p>
                    </div>
                ) : (
                    filtered.map(trim => (
                        <div
                            key={trim.id}
                            className={`tr-row ${deleting === trim.id ? 'tr-row--del' : ''}`}
                        >
                            {/* Sol: avatar + bilgi */}
                            <div className="tr-row__left">
                                <Avatar name={trim.model.brand.name} />
                                <div className="tr-row__info">
                                    <span className="tr-row__name">{trim.name}</span>
                                    <span className="tr-row__meta">
                                        {trim.model.brand.name}
                                        <ChevronRight size={11} className="tr-row__sep" />
                                        {trim.model.name}
                                    </span>
                                </div>
                            </div>

                            {/* Orta: badge'ler */}
                            <div className="tr-row__badges">
                                {trim.engine && (
                                    <span className="tr-badge tr-badge--engine">{trim.engine}</span>
                                )}
                                <FuelBadge fuel={trim.fuel} />
                                <GearBadge gear={trim.gear} />
                            </div>

                            {/* Sağ: fiyat + sil */}
                            <div className="tr-row__right">
                                <div className="tr-row__price">
                                    <PriceCount count={trim._count?.prices ?? 0} />
                                    <span className="tr-row__price-lbl">kayıt</span>
                                </div>
                                <button
                                    className="tr-del"
                                    onClick={() => handleDelete(trim)}
                                    disabled={deleting === trim.id}
                                    title="Sil"
                                >
                                    <Trash2 size={15} strokeWidth={1.6} />
                                </button>
                            </div>
                        </div>
                    ))
                )}
            </div>


        </div>
    );
}

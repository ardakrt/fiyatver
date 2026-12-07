'use client';

import { useState, useMemo } from 'react';
import { createTrim } from '@/app/admin/(dashboard)/actions';
import { ArrowLeft, Package, Fuel, Settings2, Zap, ChevronDown, Search } from 'lucide-react';
import Link from 'next/link';

interface ModelOption {
    id: string;
    name: string;
    brand: { name: string };
}

/* ── Yakıt seçenekleri ── */
const FUEL_OPTIONS = [
    { value: 'Benzin', label: 'Benzin', icon: '⛽' },
    { value: 'Dizel', label: 'Dizel', icon: '🛢️' },
    { value: 'Hibrit', label: 'Hibrit', icon: '🔋' },
    { value: 'Elektrik', label: 'Elektrik', icon: '⚡' },
];

/* ── Vites seçenekleri ── */
const GEAR_OPTIONS = [
    { value: 'Manuel', label: 'Manuel' },
    { value: 'Otomatik', label: 'Otomatik' },
];

/* ── Seçim çipi ── */
function ChipGroup<T extends string>({
    options, value, onChange
}: {
    options: { value: T; label: string; icon?: string }[];
    value: T | '';
    onChange: (v: T | '') => void;
}) {
    return (
        <div className="nt-chips">
            {options.map(o => (
                <button
                    key={o.value}
                    type="button"
                    className={`nt-chip ${value === o.value ? 'nt-chip--on' : ''}`}
                    onClick={() => onChange(value === o.value ? '' : o.value)}
                >
                    {o.icon && <span>{o.icon}</span>}
                    {o.label}
                </button>
            ))}
        </div>
    );
}

export default function NewTrimClient({ models }: { models: ModelOption[] }) {
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [modelId, setModelId] = useState('');
    const [fuel, setFuel] = useState('');
    const [gear, setGear] = useState('');
    const [modelSearch, setModelSearch] = useState('');
    const [modelOpen, setModelOpen] = useState(false);

    /* Seçili model */
    const selectedModel = useMemo(
        () => models.find(m => m.id === modelId),
        [models, modelId]
    );

    /* Filtrelenmiş model listesi */
    const filteredModels = useMemo(() => {
        const q = modelSearch.toLowerCase();
        if (!q) return models;
        return models.filter(m =>
            m.name.toLowerCase().includes(q) ||
            m.brand.name.toLowerCase().includes(q)
        );
    }, [models, modelSearch]);

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        const formData = new FormData(e.currentTarget);
        formData.set('fuel', fuel);
        formData.set('gear', gear);
        formData.set('modelId', modelId);
        const result = await createTrim(formData);
        if (result?.error) {
            setError(result.error);
            setLoading(false);
        }
    };

    return (
        <div className="nt-root">

            {/* ── Başlık ── */}
            <div className="nt-header">
                <Link href="/admin/trims" className="nt-back">
                    <ArrowLeft size={16} strokeWidth={2} />
                </Link>
                <div>
                    <h1 className="nt-title">Yeni Paket</h1>
                    <p className="nt-sub">Araç paket bilgilerini girin</p>
                </div>
            </div>

            {/* ── Form kartı ── */}
            <div className="nt-card">

                {error && (
                    <div className="nt-error">
                        <span>⚠️</span> {error}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="nt-form">

                    {/* Model seçici */}
                    <div className="nt-field">
                        <label className="nt-label">
                            Model <span className="nt-req">*</span>
                        </label>
                        <div className="nt-select-wrap">
                            <button
                                type="button"
                                className={`nt-select-btn ${modelOpen ? 'nt-select-btn--open' : ''} ${!modelId ? 'nt-select-btn--empty' : ''}`}
                                onClick={() => setModelOpen(o => !o)}
                            >
                                {selectedModel ? (
                                    <span className="nt-select-val">
                                        <span className="nt-select-brand">{selectedModel.brand.name}</span>
                                        <span className="nt-select-arrow">›</span>
                                        {selectedModel.name}
                                    </span>
                                ) : (
                                    <span className="nt-select-placeholder">Model seçin…</span>
                                )}
                                <ChevronDown size={15} className={`nt-select-chevron ${modelOpen ? 'nt-select-chevron--up' : ''}`} />
                            </button>

                            {modelOpen && (
                                <div className="nt-dropdown">
                                    <div className="nt-dropdown-search">
                                        <Search size={13} />
                                        <input
                                            type="text"
                                            placeholder="Marka veya model ara…"
                                            aria-label="Marka veya model ara…"
                                            value={modelSearch}
                                            onChange={e => setModelSearch(e.target.value)}
                                            className="nt-dropdown-input"
                                        />
                                    </div>
                                    <div className="nt-dropdown-list">
                                        {filteredModels.length === 0 ? (
                                            <div className="nt-dropdown-empty">Sonuç bulunamadı</div>
                                        ) : (
                                            filteredModels.map(m => (
                                                <button
                                                    key={m.id}
                                                    type="button"
                                                    className={`nt-dropdown-item ${modelId === m.id ? 'nt-dropdown-item--on' : ''}`}
                                                    onClick={() => {
                                                        setModelId(m.id);
                                                        setModelOpen(false);
                                                        setModelSearch('');
                                                    }}
                                                >
                                                    <span className="nt-dropdown-brand">{m.brand.name}</span>
                                                    <span className="nt-dropdown-sep">›</span>
                                                    <span>{m.name}</span>
                                                </button>
                                            ))
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                        {/* Gizli input — form submit için */}
                        <input type="hidden" name="modelId" value={modelId} required />
                    </div>

                    {/* Divider */}
                    <div className="nt-divider" />

                    {/* Paket adı */}
                    <div className="nt-field">
                        <label className="nt-label" htmlFor="trim-name">
                            Paket Adı <span className="nt-req">*</span>
                        </label>
                        <input
                            id="trim-name"
                            name="name"
                            type="text"
                            className="nt-input"
                            aria-label="Paket Adı"
                            placeholder="Örn: 1.5 Vision, Comfort Plus…"
                            required
                        />
                    </div>

                    {/* Motor */}
                    <div className="nt-field">
                        <label className="nt-label" htmlFor="trim-engine">
                            <Settings2 size={13} /> Motor Hacmi
                        </label>
                        <input
                            id="trim-engine"
                            name="engine"
                            type="text"
                            className="nt-input"
                            aria-label="Motor Hacmi"
                            placeholder="Örn: 1.5L, 2.0T, 100 kW…"
                        />
                    </div>

                    {/* Divider */}
                    <div className="nt-divider" />

                    {/* Yakıt */}
                    <div className="nt-field">
                        <label className="nt-label">
                            <Fuel size={13} /> Yakıt Tipi
                        </label>
                        <ChipGroup
                            options={FUEL_OPTIONS}
                            value={fuel as typeof FUEL_OPTIONS[number]['value'] | ''}
                            onChange={v => setFuel(v)}
                        />
                        <input type="hidden" name="fuel" value={fuel} />
                    </div>

                    {/* Vites */}
                    <div className="nt-field">
                        <label className="nt-label">
                            <Zap size={13} /> Vites Tipi
                        </label>
                        <ChipGroup
                            options={GEAR_OPTIONS}
                            value={gear as typeof GEAR_OPTIONS[number]['value'] | ''}
                            onChange={v => setGear(v)}
                        />
                        <input type="hidden" name="gear" value={gear} />
                    </div>

                    {/* Divider */}
                    <div className="nt-divider" />

                    {/* Özet önizleme */}
                    {(modelId || fuel || gear) && (
                        <div className="nt-preview">
                            <Package size={13} />
                            <span className="nt-preview__text">
                                {selectedModel ? `${selectedModel.brand.name} ${selectedModel.name}` : '—'}
                                {fuel && <> · {fuel}</>}
                                {gear && <> · {gear}</>}
                            </span>
                        </div>
                    )}

                    {/* Aksiyonlar */}
                    <div className="nt-actions">
                        <Link href="/admin/trims" className="nt-cancel">
                            İptal
                        </Link>
                        <button
                            type="submit"
                            className="nt-submit"
                            disabled={loading || !modelId}
                        >
                            {loading ? (
                                <>
                                    <span className="nt-spinner" />
                                    Kaydediliyor…
                                </>
                            ) : (
                                <>
                                    <Package size={15} strokeWidth={2} />
                                    Paket Oluştur
                                </>
                            )}
                        </button>
                    </div>

                </form>
            </div>


        </div>
    );
}

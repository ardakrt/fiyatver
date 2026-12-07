'use client';

import { useState, useMemo, useRef, useEffect } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Heart, ArrowRight, LayoutGrid, TrendingUp,
    ArrowLeftRight, Car, Tag, ChevronRight,
    Star, Gauge, Sparkles, Clock, ArrowUpDown, ChevronDown,
    LogIn, UserPlus, Lock, Smartphone, BarChart3
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import FavoriteButton from '@/components/FavoriteButton';
import PriceChartButton from '@/components/PriceChartButton';
import { useToast } from '@/components/Toast';

const PriceHistoryChart = dynamic(() => import('@/components/PriceHistoryChart'), {
    ssr: false,
    loading: () => <div className="ph-chart ph-chart--loading"><span>Grafik hazırlanıyor...</span></div>,
});

interface Price {
    amount: number;
    campaignAmount?: number | null;
    date: string | Date;
}
interface Trim {
    id: string;
    name: string;
    prices: Price[];
}
interface FavoriteItem {
    id: string;
    modelId: string;
    createdAt?: string | Date;
    model: {
        name: string;
        slug: string;
        brand: { name: string; slug: string };
        _count: { trims: number };
        trims: Trim[];
    };
}

const money = (n: number) =>
    new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 }).format(n);

function getMinMaxPrice(trims: Trim[]) {
    const prices = trims
        .map(t => t.prices?.[0]?.campaignAmount ?? t.prices?.[0]?.amount)
        .filter((p): p is number => typeof p === 'number' && p > 0);
    if (!prices.length) return null;
    return { min: Math.min(...prices), max: Math.max(...prices) };
}

function getLatestDate(trims: Trim[]) {
    const dates = trims
        .map(t => t.prices?.[0]?.date)
        .filter(Boolean)
        .map(d => new Date(d!).getTime());
    if (!dates.length) return null;
    return new Date(Math.max(...dates)).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' });
}

type SortType = 'added' | 'name' | 'price_asc' | 'price_desc';

export default function FavoritesClient({ initialFavorites }: { initialFavorites: FavoriteItem[] | null }) {
    const isUnauthenticated = initialFavorites === null;
    const [favorites, setFavorites] = useState<FavoriteItem[]>(initialFavorites || []);
    const [sort, setSort] = useState<SortType>('added');
    const [sortOpen, setSortOpen] = useState(false);
    const [expandedModelId, setExpandedModelId] = useState<string | null>(null);
    const sortRef = useRef<HTMLDivElement>(null);
    const { showToast } = useToast();

    /* ── Fiyat değişim tespiti ── */
    useEffect(() => {
        if (!initialFavorites || initialFavorites.length === 0) return;

        const STORAGE_KEY = 'fv_fav_prices';
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            const prev: Record<string, number> = raw ? JSON.parse(raw) : {};

            const current: Record<string, number> = {};
            const changes: { name: string; oldPrice: number; newPrice: number }[] = [];

            for (const fav of initialFavorites) {
                const pr = getMinMaxPrice(fav.model.trims);
                if (!pr) continue;
                const key = fav.modelId;
                current[key] = pr.min;

                if (prev[key] !== undefined && prev[key] !== pr.min) {
                    changes.push({
                        name: `${fav.model.brand.name} ${fav.model.name}`,
                        oldPrice: prev[key],
                        newPrice: pr.min,
                    });
                }
            }

            localStorage.setItem(STORAGE_KEY, JSON.stringify(current));

            if (changes.length > 0) {
                // En belirgin degisimi goster
                const biggest = changes.reduce((a, b) =>
                    Math.abs(b.newPrice - b.oldPrice) > Math.abs(a.newPrice - a.oldPrice) ? b : a
                );
                const diff = biggest.newPrice - biggest.oldPrice;
                const pct = Math.abs((diff / biggest.oldPrice) * 100).toFixed(1);

                if (diff < 0) {
                    showToast(`${biggest.name} %${pct} ucuzladı!`, 'success');
                } else {
                    showToast(`${biggest.name} %${pct} zamlandı.`, 'info');
                }
            }
        } catch {
            // localStorage erisilemezse sessizce devam et
        }
    }, [initialFavorites, showToast]);

    const sorted = useMemo(() => {
        const list = [...favorites];
        if (sort === 'name') return list.sort((a, b) => `${a.model.brand.name} ${a.model.name}`.localeCompare(`${b.model.brand.name} ${b.model.name}`, 'tr'));
        if (sort === 'price_asc') return list.sort((a, b) => (getMinMaxPrice(a.model.trims)?.min ?? Infinity) - (getMinMaxPrice(b.model.trims)?.min ?? Infinity));
        if (sort === 'price_desc') return list.sort((a, b) => (getMinMaxPrice(b.model.trims)?.min ?? 0) - (getMinMaxPrice(a.model.trims)?.min ?? 0));
        return list;
    }, [favorites, sort]);

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (sortRef.current && !sortRef.current.contains(e.target as Node)) setSortOpen(false);
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const totalVersions = favorites.reduce((s, f) => s + f.model._count.trims, 0);
    const allPrices = favorites
        .flatMap(f => f.model.trims.map(t => t.prices?.[0]?.campaignAmount ?? t.prices?.[0]?.amount))
        .filter((p): p is number => typeof p === 'number' && p > 0);
    const avgPrice = allPrices.length ? allPrices.reduce((a, b) => a + b, 0) / allPrices.length : null;
    const cheapest = favorites.reduce<{ name: string; price: number } | null>((best, f) => {
        const pr = getMinMaxPrice(f.model.trims);
        if (!pr) return best;
        if (!best || pr.min < best.price) return { name: `${f.model.brand.name} ${f.model.name}`, price: pr.min };
        return best;
    }, null);

    /* ══════════════════════════════════════════
       GİRİŞ YAPILMAMIŞ KULLANICI
       ══════════════════════════════════════════ */
    if (isUnauthenticated) {
        return (
            <div className="fav-page">
                <div className="fav-bg">
                    <div className="fav-orb fav-orb-1" />
                    <div className="fav-orb fav-orb-2" />
                    <div className="fav-orb fav-orb-3" />
                </div>

                <div className="fav-inner">
                    {/* ── Hero ── */}
                    <header className="fav-hero fav-anim">
                        <div className="fav-badge">
                            <Heart size={13} fill="currentColor" />
                            <span>Favoriler</span>
                        </div>
                        <h1 className="fav-title">
                            Kendi <span className="fav-title-accent">Garajını</span> Oluştur
                        </h1>
                        <p className="fav-subtitle">
                            Beğendiğin araçları kaydet, fiyat değişimlerini takip et,
                            karşılaştır ve en iyi fırsatı yakala.
                        </p>
                    </header>

                    {/* ── Demo Kartlar — bulanık önizleme ── */}
                    <div className="fav-auth-preview fav-anim" style={{ animationDelay: '0.1s' }}>
                        <div className="fav-auth-preview__grid">
                            {[
                                { brand: 'Toyota', model: 'Corolla', price: '1.450.000' },
                                { brand: 'Hyundai', model: 'Tucson', price: '2.288.000' },
                                { brand: 'Volkswagen', model: 'Golf', price: '1.780.000' },
                            ].map((demo, i) => (
                                <div key={i} className="fav-auth-demo fav-anim" style={{ animationDelay: `${0.15 + i * 0.08}s` }}>
                                    <div className="fav-auth-demo__strip" />
                                    <div className="fav-auth-demo__head">
                                        <div className="fav-auth-demo__logo"><Car size={18} strokeWidth={1.4} /></div>
                                        <Heart size={14} className="fav-auth-demo__heart" />
                                    </div>
                                    <div className="fav-auth-demo__body">
                                        <span className="fav-auth-demo__brand">{demo.brand}</span>
                                        <span className="fav-auth-demo__name">{demo.model}</span>
                                        <span className="fav-auth-demo__price">{'\u20BA'}{demo.price}&apos;den</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                        <div className="fav-auth-preview__overlay">
                            <div className="fav-auth-preview__lock">
                                <Lock size={28} strokeWidth={1.6} />
                            </div>
                        </div>
                    </div>

                    {/* ── Özellikler ── */}
                    <div className="fav-auth-features fav-anim" style={{ animationDelay: '0.2s' }}>
                        {[
                            { icon: <Heart size={20} />, title: 'Favori Kaydet', desc: 'Beğendiğin araçları tek tıkla koleksiyonuna ekle.' },
                            { icon: <BarChart3 size={20} />, title: 'Fiyat Takibi', desc: 'Araçların fiyat geçmişini grafik ile takip et.' },
                            { icon: <ArrowLeftRight size={20} />, title: 'Hızlı Karşılaştır', desc: 'Favorilerindeki araçları kolayca karşılaştır.' },
                            { icon: <Smartphone size={20} />, title: 'Her Cihazdan Eriş', desc: 'Hesabınla giriş yap, tüm cihazlarından erişim sağla.' },
                        ].map((f, i) => (
                            <motion.div
                                key={i}
                                className="fav-auth-feat"
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.5, delay: 0.3 + i * 0.08, ease: [0.16, 1, 0.3, 1] }}
                            >
                                <div className="fav-auth-feat__icon">{f.icon}</div>
                                <h3>{f.title}</h3>
                                <p>{f.desc}</p>
                            </motion.div>
                        ))}
                    </div>

                    {/* ── CTA ── */}
                    <motion.div
                        className="fav-auth-cta"
                        initial={{ opacity: 0, y: 24 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.6, delay: 0.45, ease: [0.16, 1, 0.3, 1] }}
                    >
                        <div className="fav-auth-cta__inner">
                            <h2>Hemen başla</h2>
                            <p>Ücretsiz hesap oluştur ve araçları takip etmeye başla.</p>
                            <div className="fav-auth-cta__buttons">
                                <Link href="/register" className="fav-auth-cta__primary">
                                    <UserPlus size={17} />
                                    Kayıt Ol
                                    <ArrowRight size={17} />
                                </Link>
                                <Link href="/login" className="fav-auth-cta__secondary">
                                    <LogIn size={16} />
                                    Giriş Yap
                                </Link>
                            </div>
                        </div>
                    </motion.div>
                </div>
            </div>
        );
    }

    /* ══════════════════════════════════════════
       GİRİŞ YAPMIŞ KULLANICI
       ══════════════════════════════════════════ */
    return (
        <div className="fav-page">
            <div className="fav-bg">
                <div className="fav-orb fav-orb-1" />
                <div className="fav-orb fav-orb-2" />
                <div className="fav-orb fav-orb-3" />
            </div>

            <div className="fav-inner">
                {/* Hero */}
                <header className="fav-hero fav-anim">
                    <div className="fav-badge">
                        <Heart size={13} fill="currentColor" />
                        <span>Favori Koleksiyonunuz</span>
                    </div>
                    <h1 className="fav-title">
                        Sizin <span className="fav-title-accent">Garajınız</span>
                    </h1>
                    <p className="fav-subtitle">
                        Takip ettiğiniz araçlar ve güncel fiyatları tek ekranda.
                        Karşılaştır, incele, en iyi fırsatı yakala.
                    </p>

                    {favorites.length > 0 && (
                        <div className="fav-stats">
                            <div className="fav-stat">
                                <span className="fav-stat-icon"><Star size={14} /></span>
                                <strong>{favorites.length}</strong>
                                <span>favori model</span>
                            </div>
                            <div className="fav-stat">
                                <span className="fav-stat-icon"><Gauge size={14} /></span>
                                <strong>{totalVersions}</strong>
                                <span>toplam versiyon</span>
                            </div>
                            {avgPrice && (
                                <div className="fav-stat">
                                    <span className="fav-stat-icon"><TrendingUp size={14} /></span>
                                    <strong>{money(avgPrice)}</strong>
                                    <span>ortalama fiyat</span>
                                </div>
                            )}
                            {cheapest && (
                                <div className="fav-stat">
                                    <span className="fav-stat-icon"><Tag size={14} /></span>
                                    <strong>{money(cheapest.price)}</strong>
                                    <span>en uygun başlangıç</span>
                                </div>
                            )}
                        </div>
                    )}
                </header>

                {/* İçerik */}
                {favorites.length === 0 ? (
                    <motion.div
                        className="fav-empty fav-anim"
                        initial={{ opacity: 0, y: 30 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                    >
                        <div className="fav-empty__icon">
                            <Car size={40} strokeWidth={1.2} />
                            <div className="fav-empty__ring" />
                        </div>
                        <h2>Garajınız henüz boş</h2>
                        <p>
                            Markalar sayfasından araçları inceleyin, kalp ikonuna tıklayarak
                            koleksiyonunuza ekleyin.
                        </p>
                        <Link href="/markalar" className="fav-empty__btn">
                            <Sparkles size={16} />
                            Araçları Keşfet
                            <ArrowRight size={16} />
                        </Link>
                        <Link href="/karsilastir" className="fav-empty__secondary">
                            <ArrowLeftRight size={15} />
                            Araç Karşılaştır
                        </Link>
                    </motion.div>
                ) : (
                    <>
                        <div className="mk-sort-bar fav-anim" style={{ animationDelay: '0.1s' }} ref={sortRef}>
                            <div className="mk-sort-bar__label">
                                <ArrowUpDown size={14} />
                                <span>Sıralama</span>
                            </div>
                            <div className="mk-sort-dd">
                                <button
                                    type="button"
                                    className={`mk-sort-dd__trigger${sortOpen ? ' mk-sort-dd__trigger--open' : ''}`}
                                    onClick={() => setSortOpen(o => !o)}
                                >
                                    <span>{{ 'added': 'En Yeni', 'name': 'İsim (A-Z)', 'price_asc': 'Ucuzdan Pahalıya', 'price_desc': 'Pahalıdan Ucuza' }[sort]}</span>
                                    <ChevronDown size={14} className="mk-sort-dd__chev" />
                                </button>
                                {sortOpen && (
                                    <div className="mk-sort-dd__menu">
                                        {([
                                            { value: 'added', label: 'En Yeni' },
                                            { value: 'name', label: 'İsim (A-Z)' },
                                            { value: 'price_asc', label: 'Ucuzdan Pahalıya' },
                                            { value: 'price_desc', label: 'Pahalıdan Ucuza' },
                                        ] as const).map(opt => (
                                            <button
                                                key={opt.value}
                                                type="button"
                                                className={`mk-sort-dd__item${sort === opt.value ? ' mk-sort-dd__item--on' : ''}`}
                                                onClick={() => { setSort(opt.value); setSortOpen(false); }}
                                            >
                                                {opt.label}
                                                {sort === opt.value && <span className="mk-sort-dd__check">&#10003;</span>}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="fav-grid">
                            <AnimatePresence mode="popLayout">
                                {sorted.map((fav, i) => {
                                    const pr = getMinMaxPrice(fav.model.trims);
                                    const latest = getLatestDate(fav.model.trims);
                                    const isExpanded = expandedModelId === fav.modelId;
                                    return (
                                        <motion.div
                                            key={fav.id}
                                            layout
                                            className={`fav-card fav-anim${isExpanded ? ' fav-card--expanded' : ''}`}
                                            style={{ animationDelay: `${i * 60}ms` }}
                                            initial={{ opacity: 0, y: 20 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={{ opacity: 0, scale: 0.95 }}
                                            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                                        >
                                            <div className="fav-card__strip" />
                                            <div className="fav-card__head">
                                                <div className="fav-card__logo">
                                                    <BrandLogo name={fav.model.brand.name} slug={fav.model.brand.slug} />
                                                </div>
                                                <div className="fav-card__actions">
                                                    <PriceChartButton expanded={isExpanded} onToggle={() => setExpandedModelId(isExpanded ? null : fav.modelId)} size="sm" />
                                                    <Link href="/karsilastir" className="fav-card__compare-btn" title="Karşılaştır">
                                                        <ArrowLeftRight size={13} />
                                                        Karşılaştır
                                                    </Link>
                                                    <FavoriteButton
                                                        modelId={fav.modelId}
                                                        isInitialFavorite={true}
                                                        onToggleChange={(isFav) => {
                                                            if (!isFav) {
                                                                setFavorites(prev => prev.filter(item => item.modelId !== fav.modelId));
                                                            } else {
                                                                setFavorites(prev => prev.some(item => item.modelId === fav.modelId) ? prev : [fav, ...prev]);
                                                            }
                                                        }}
                                                    />
                                                </div>
                                            </div>
                                            <div className="fav-card__body">
                                                <p className="fav-card__brand">{fav.model.brand.name}</p>
                                                <h3 className="fav-card__name">{fav.model.name}</h3>
                                                {pr ? (
                                                    <>
                                                        <div className="fav-card__price-wrap">
                                                            <span className="fav-card__price">{money(pr.min)}</span>
                                                            <span className="fav-card__price-label">başlangıç</span>
                                                        </div>
                                                        {pr.min !== pr.max && (
                                                            <p className="fav-card__price-range">
                                                                <span>{money(pr.max)}</span>&apos;a kadar
                                                            </p>
                                                        )}
                                                    </>
                                                ) : (
                                                    <p className="fav-card__price-range">Fiyat bilgisi yok</p>
                                                )}
                                                <div className="fav-card__tags">
                                                    <span className="fav-card__tag">
                                                        <LayoutGrid size={12} />
                                                        {fav.model._count.trims} Versiyon
                                                    </span>
                                                    {latest && (
                                                        <span className="fav-card__tag">
                                                            <Clock size={12} />
                                                            {latest}
                                                        </span>
                                                    )}
                                                    {pr && (
                                                        <span className="fav-card__tag fav-card__tag--green">
                                                            <TrendingUp size={12} />
                                                            Güncel
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                            {isExpanded && (
                                                <div className="fav-card__chart-area">
                                                    <PriceHistoryChart modelId={fav.modelId} compact={false} />
                                                </div>
                                            )}
                                            <div className="fav-card__foot">
                                                <Link
                                                    href={`/fiyatlar/${fav.model.brand.slug}/${fav.model.slug}`}
                                                    className="fav-card__link"
                                                >
                                                    Fiyatları İncele
                                                    <ChevronRight size={16} />
                                                </Link>
                                            </div>
                                        </motion.div>
                                    );
                                })}
                            </AnimatePresence>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}

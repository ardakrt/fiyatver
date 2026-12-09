'use client';

import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import {
    Zap, Car, Check, Gauge, Droplets, Leaf, Wallet, Fuel, Cog,
    ArrowRight, ArrowLeft, ChevronDown, X, Eye, Share2,
    TrendingUp, TrendingDown, ArrowUpDown, Filter, Bell,
    RotateCcw, Sparkles, Star, Search, Bookmark, BookmarkCheck,
    Trophy, Award, Medal, GitCompareArrows, CheckSquare, Square,
    Briefcase, Mountain, Users, Truck
} from 'lucide-react';
import FavoriteButton from '@/components/FavoriteButton';
import PriceAlertModal, { type ExistingAlertInfo } from '@/components/PriceAlertModal';
import { DualRangeSlider } from '@/components/ui/dual-range-slider';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/components/AuthProvider';
import { BODY_TYPE_LABELS } from '@/lib/vehicle-specs';
import { DEFAULT_ENERGY_PRICES_2026 } from '@/lib/turkey-tco';
import { toCardThumbUrl } from '@/lib/media-thumb';
import useSWR from 'swr';

/* ── Types ── */
interface Trim {
    id: string;
    name: string;
    fuel: string | null;
    gear: string | null;
    engine: string | null;
    powerHp?: number | null;
    torqueNm?: number | null;
    drivetrain?: string | null;
    fuelConsumption?: number | null;
    wltpRangeKm?: number | null;
    otvExempt?: boolean;
    price: number;
    priceChange: number | null;
}

interface ModelData {
    id: string;
    name: string;
    slug: string;
    imageUrl: string | null;
    vehicleCategory?: string;
    bodyType?: string | null;
    trunkVolumeL?: number | null;
    segment?: string | null;
    seats?: number | null;
    euroNcapStars?: number | null;
    warrantyYears?: number | null;
    brand: { name: string; slug: string };
    trims: Trim[];
}

interface RecommendClientProps {
    initialData: ModelData[];
}

interface FavoriteMapResponse {
    favorites: Record<string, boolean>;
}

interface SavedSearch {
    id: string;
    name: string;
    filters: FilterState;
    date: string;
}

interface FilterState {
    priceRange: number[];
    fuels: string[];
    gears: string[];
    brands: string[];
    engines: string[];
    usageType: string | null;
    vehicleCategory?: 'ALL' | 'Binek' | 'Ticari';
    bodyTypes?: string[];
    minTrunk?: number;
    minRange?: number;
}

const BODY_FILTER_OPTIONS = [
    { key: 'SUV', label: 'SUV' },
    { key: 'Sedan', label: 'Sedan' },
    { key: 'Hatchback', label: 'Hatchback' },
    { key: 'Crossover', label: 'Crossover' },
    { key: 'Combi', label: 'Combi / Camlı Van' },
    { key: 'Panelvan', label: 'Panelvan' },
    { key: 'Pickup', label: 'Pick-Up' },
] as const;

/* ── Usage types (Anket) ── */
const USAGE_TYPES = [
    { key: 'city', label: 'Şehir İçi', desc: 'Kısa mesafe, ekonomik sürüş', icon: <Briefcase size={24} />, presets: { fuels: ['Benzin'], gears: [] } },
    { key: 'highway', label: 'Uzun Yol', desc: 'Konforlu ve verimli', icon: <Mountain size={24} />, presets: { fuels: ['Dizel', 'Hybrid'], gears: ['Otomatik'] } },
    { key: 'family', label: 'Aile Aracı', desc: 'Geniş ve güvenli', icon: <Users size={24} />, presets: { fuels: [], gears: ['Otomatik'] } },
    { key: 'commercial', label: 'Ticari Kullanım', desc: 'Dayanıklı ve ekonomik', icon: <Truck size={24} />, presets: { fuels: ['Dizel'], gears: [] } },
];

/* ── Steps ── */
const STEP_ICONS = [<Wallet size={16} key="w" />, <Fuel size={16} key="f" />, <Cog size={16} key="c" />, <Search size={16} key="s" />];
const STEPS = [
    { key: 'budget', label: 'Bütçe' },
    { key: 'fuel', label: 'Yakıt' },
    { key: 'gear', label: 'Vites' },
    { key: 'brand', label: 'Marka' },
] as const;

/* ── Filter Options ── */
const FUEL_OPTIONS = [
    { key: 'Benzin', label: 'Benzinli', icon: <Gauge size={20} /> },
    { key: 'Dizel', label: 'Dizel', icon: <Droplets size={20} /> },
    { key: 'Hybrid', label: 'Hibrit', icon: <Leaf size={20} /> },
    { key: 'Elektrik', label: 'Elektrikli', icon: <Zap size={20} /> },
];

const GEAR_OPTIONS = [
    { key: 'Otomatik', label: 'Otomatik', desc: 'Otomatik şanzıman' },
    { key: 'Manuel', label: 'Manuel', desc: 'Manuel şanzıman' },
];

const ENGINE_GROUPS = [
    { key: '1.0', label: '1.0L ve altı', match: (e: string) => { const n = parseFloat(e); return !isNaN(n) && n <= 1.0; } },
    { key: '1.2-1.5', label: '1.2L – 1.5L', match: (e: string) => { const n = parseFloat(e); return !isNaN(n) && n > 1.0 && n <= 1.5; } },
    { key: '1.6-2.0', label: '1.6L – 2.0L', match: (e: string) => { const n = parseFloat(e); return !isNaN(n) && n > 1.5 && n <= 2.0; } },
    { key: '2.0+', label: '2.0L üstü', match: (e: string) => { const n = parseFloat(e); return !isNaN(n) && n > 2.0; } },
    { key: 'electric', label: 'Elektrikli Motor', match: (e: string) => e.toLowerCase().includes('elektrik') || e.includes('cm') },
];

const SORT_OPTIONS = [
    { key: 'price-asc', label: 'Ucuzdan Pahalıya', icon: <TrendingUp size={14} /> },
    { key: 'price-desc', label: 'Pahalıdan Ucuza', icon: <TrendingDown size={14} /> },
    { key: 'name', label: 'İsim (A-Z)', icon: <ArrowUpDown size={14} /> },
    { key: 'trims', label: 'Paket Sayısı', icon: <Filter size={14} /> },
    { key: 'trend', label: 'Fiyat Değişimi', icon: <TrendingDown size={14} /> },
];

const formatMoney = (num: number) =>
    new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 }).format(num);

const STORAGE_KEY = 'fv-saved-searches';

type ResultModel = ModelData & {
    matchingTrims: Trim[];
    minPrice: number;
    avgPriceChange: number | null;
};

function computeRecommendResults(
    initialData: ModelData[],
    minFilterPrice: number,
    maxFilterPrice: number,
    selectedFuels: string[],
    selectedGears: string[],
    selectedBrands: string[],
    selectedEngines: string[],
    vehicleCategory: 'ALL' | 'Binek' | 'Ticari',
    selectedBodies: string[],
    minTrunk: number,
    minRange: number,
    onlyOtvExempt: boolean,
    onlyAwd: boolean,
    minSeats: number,
    minNcap: number,
    minWarranty: number,
    sortBy: string,
): ResultModel[] {
    const min = minFilterPrice;
    const max = maxFilterPrice >= 10000000 ? Infinity : maxFilterPrice;

    const valid: ResultModel[] = [];
    for (const model of initialData) {
        if (selectedBrands.length > 0 && !selectedBrands.includes(model.brand.name)) continue;
        if (vehicleCategory !== 'ALL' && (model.vehicleCategory ?? 'Binek') !== vehicleCategory) continue;
        if (selectedBodies.length > 0 && (!model.bodyType || !selectedBodies.includes(model.bodyType))) continue;
        if (minTrunk > 0 && (model.trunkVolumeL ?? 0) < minTrunk) continue;
        if (minSeats > 0 && (model.seats ?? 5) < minSeats) continue;
        if (minNcap > 0 && (model.euroNcapStars ?? 0) < minNcap) continue;
        if (minWarranty > 0 && (model.warrantyYears ?? 0) < minWarranty) continue;

        const matching = model.trims.filter(t => {
            if (t.price < min || t.price > max) return false;
            if (minRange > 0 && (t.wltpRangeKm ?? 0) < minRange) return false;
            if (onlyOtvExempt && !t.otvExempt) return false;
            if (onlyAwd && !(t.drivetrain && /4x4|awd|4matic|quattro|xdrive|dört/i.test(t.drivetrain))) return false;
            if (selectedFuels.length > 0) {
                if (!t.fuel || !selectedFuels.includes(t.fuel)) return false;
            }
            if (selectedGears.length > 0) {
                if (!t.gear || !selectedGears.includes(t.gear)) return false;
            }
            if (selectedEngines.length > 0) {
                if (!t.engine) return false;
                const eng = t.engine;
                const matched = selectedEngines.some(eg => {
                    const group = ENGINE_GROUPS.find(g => g.key === eg);
                    return group ? group.match(eng) : false;
                });
                if (!matched) return false;
            }
            return true;
        });
        if (matching.length === 0) continue;

        const changes = matching
            .map(t => t.priceChange)
            .filter((c): c is number => c !== null);
        const avgChange = changes.length > 0 ? changes.reduce((a, b) => a + b, 0) / changes.length : null;

        valid.push({
            ...model,
            matchingTrims: matching,
            minPrice: Math.min(...matching.map(t => t.price)),
            avgPriceChange: avgChange,
        });
    }

    if (sortBy === 'price-asc') valid.sort((a, b) => a.minPrice - b.minPrice);
    else if (sortBy === 'price-desc') valid.sort((a, b) => b.minPrice - a.minPrice);
    else if (sortBy === 'name') valid.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
    else if (sortBy === 'trims') valid.sort((a, b) => b.matchingTrims.length - a.matchingTrims.length);
    else if (sortBy === 'trend') valid.sort((a, b) => (a.avgPriceChange ?? 0) - (b.avgPriceChange ?? 0));

    return valid;
}

/* ── Component ── */
export default function RecommendClient({ initialData }: RecommendClientProps) {
    const router = useRouter();
    const searchParams = useSearchParams();

    const urlFuel = searchParams.get('fuel');
    const urlGear = searchParams.get('gear');
    const urlBrand = searchParams.get('brand');
    const urlMin = searchParams.get('min');
    const urlMax = searchParams.get('max');
    const urlCategory = searchParams.get('category');
    const urlBody = searchParams.get('body');
    const urlTrunk = searchParams.get('trunk');
    const urlRange = searchParams.get('range');
    const hasUrlFilters = Boolean(
        urlFuel || urlGear || urlBrand || urlMin || urlMax || urlCategory || urlBody || urlTrunk || urlRange
    );

    // Anket (usage type selector)
    const [usageType, setUsageType] = useState<string | null>(null);
    const [showAnket, setShowAnket] = useState(() => !hasUrlFilters);

    // Wizard state
    const [currentStep, setCurrentStep] = useState(0);
    const [showResults, setShowResults] = useState(() => hasUrlFilters);

    // Filters
    const [priceRange, setPriceRange] = useState<number[]>(() => [
        Number(urlMin) || 500000,
        Number(urlMax) || 10000000,
    ]);
    const [selectedFuels, setSelectedFuels] = useState<string[]>(() =>
        urlFuel ? urlFuel.split(',').filter(Boolean) : []
    );
    const [selectedGears, setSelectedGears] = useState<string[]>(() =>
        urlGear ? urlGear.split(',').filter(Boolean) : []
    );
    const [selectedBrands, setSelectedBrands] = useState<string[]>(() =>
        urlBrand ? urlBrand.split(',').filter(Boolean) : []
    );
    const [selectedEngines, setSelectedEngines] = useState<string[]>([]);
    const [vehicleCategory, setVehicleCategory] = useState<'ALL' | 'Binek' | 'Ticari'>(() =>
        urlCategory === 'Ticari' ? 'Ticari' : urlCategory === 'Binek' ? 'Binek' : 'ALL'
    );
    const [selectedBodies, setSelectedBodies] = useState<string[]>(() =>
        urlBody ? urlBody.split(',').filter(Boolean) : []
    );
    const [minTrunk, setMinTrunk] = useState<number>(() => Number(urlTrunk) || 0);
    const [minRange, setMinRange] = useState<number>(() => Number(urlRange) || 0);
    const [onlyOtvExempt, setOnlyOtvExempt] = useState<boolean>(false);
    const [onlyAwd, setOnlyAwd] = useState<boolean>(false);
    const [minSeats, setMinSeats] = useState<number>(0);
    const [minNcap, setMinNcap] = useState<number>(0);
    const [minWarranty, setMinWarranty] = useState<number>(0);
    const [sortBy, setSortBy] = useState('price-asc');
    const [sortOpen, setSortOpen] = useState(false);
    const [quickViewId, setQuickViewId] = useState<string | null>(null);
    const [brandSearch, setBrandSearch] = useState('');
    const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
    const [visibleCount, setVisibleCount] = useState(24);

    // Compare (max 2 slots matching /karsilastir)
    const [compareIds, setCompareIds] = useState<string[]>([]);

    // Toast
    const { showToast } = useToast();

    // Saved searches
    const [savedSearches, setSavedSearches] = useState<SavedSearch[]>([]);
    const [showSavedPanel, setShowSavedPanel] = useState(false);
    const [saveName, setSaveName] = useState('');

    // Price alert
    const [alertModelId, setAlertModelId] = useState<string | null>(null);

    const sortRef = useRef<HTMLDivElement>(null);
    const resultsRef = useRef<HTMLDivElement>(null);

    // Debounced price
    const [debouncedPrice, setDebouncedPrice] = useState<number[]>(() => [
        Number(urlMin) || 500000,
        Number(urlMax) || 10000000,
    ]);
    useEffect(() => {
        const t = setTimeout(() => setDebouncedPrice(priceRange), 150);
        return () => clearTimeout(t);
    }, [priceRange]);

    // Load saved searches asynchronously on client mount to avoid SSR hydration mismatch
    useEffect(() => {
        const timer = window.setTimeout(() => {
            try {
                const raw = localStorage.getItem(STORAGE_KEY);
                if (raw) {
                    const parsed = JSON.parse(raw);
                    if (Array.isArray(parsed)) setSavedSearches(parsed);
                }
            } catch { /* ignore storage errors */ }
        }, 0);
        return () => window.clearTimeout(timer);
    }, []);

    // Close sort on outside click
    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (sortRef.current && !sortRef.current.contains(e.target as Node)) setSortOpen(false);
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    // Extract unique brands sorted
    const allBrands = useMemo(() => {
        const set = new Set<string>();
        initialData.forEach(m => set.add(m.brand.name));
        return Array.from(set).sort((a, b) => a.localeCompare(b, 'tr'));
    }, [initialData]);

    const filteredBrands = useMemo(() =>
        brandSearch ? allBrands.filter(b => b.toLowerCase().includes(brandSearch.toLowerCase())) : allBrands
        , [allBrands, brandSearch]);

    // Toggles
    const toggle = (arr: string[], val: string) => arr.includes(val) ? arr.filter(x => x !== val) : [...arr, val];

    // Steps completed
    const stepsCompleted = useMemo(() => {
        let count = 0;
        if (priceRange[0] !== 500000 || priceRange[1] !== 10000000) count++;
        if (selectedFuels.length > 0) count++;
        if (selectedGears.length > 0) count++;
        if (selectedBrands.length > 0) count++;
        if (vehicleCategory !== 'ALL') count++;
        if (selectedBodies.length > 0) count++;
        if (minTrunk > 0 || minRange > 0) count++;
        if (onlyOtvExempt || onlyAwd || minSeats > 0 || minNcap > 0 || minWarranty > 0) count++;
        return count;
    }, [priceRange, selectedFuels, selectedGears, selectedBrands, vehicleCategory, selectedBodies, minTrunk, minRange, onlyOtvExempt, onlyAwd, minSeats, minNcap, minWarranty]);

    const progressPercent = showResults ? 100 : ((currentStep + 1) / STEPS.length) * 100;

    const goNext = () => {
        if (currentStep < STEPS.length - 1) setCurrentStep(s => s + 1);
        else {
            setShowResults(true);
            setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
        }
    };
    const goPrev = () => {
        if (showResults) setShowResults(false);
        else if (currentStep > 0) setCurrentStep(s => s - 1);
        else { setShowAnket(true); setUsageType(null); }
    };
    const goToStep = (idx: number) => { setShowResults(false); setCurrentStep(idx); };

    const handleUsageSelect = (key: string) => {
        const ut = USAGE_TYPES.find(u => u.key === key);
        if (ut) {
            setUsageType(key);
            if (ut.presets.fuels.length) setSelectedFuels(ut.presets.fuels);
            if (ut.presets.gears.length) setSelectedGears(ut.presets.gears);
            if (key === 'commercial') {
                setVehicleCategory('Ticari');
            } else if (key === 'family') {
                setVehicleCategory('Binek');
                setSelectedBodies(['SUV']);
                setMinTrunk(420);
            } else {
                setVehicleCategory('Binek');
            }
        }
        setShowAnket(false);
    };

    const skipAnket = () => { setShowAnket(false); };

    const resetAll = useCallback(() => {
        setPriceRange([500000, 10000000]);
        setSelectedFuels([]);
        setSelectedGears([]);
        setSelectedBrands([]);
        setSelectedEngines([]);
        setVehicleCategory('ALL');
        setSelectedBodies([]);
        setMinTrunk(0);
        setMinRange(0);
        setOnlyOtvExempt(false);
        setOnlyAwd(false);
        setMinSeats(0);
        setMinNcap(0);
        setMinWarranty(0);
        setUsageType(null);
        setCurrentStep(0);
        setShowResults(false);
        setCompareIds([]);
    }, []);

    // Share URL
    const buildShareUrl = useCallback(() => {
        const params = new URLSearchParams();
        if (priceRange[0] !== 500000) params.set('min', String(priceRange[0]));
        if (priceRange[1] !== 10000000) params.set('max', String(priceRange[1]));
        if (selectedFuels.length) params.set('fuel', selectedFuels.join(','));
        if (selectedGears.length) params.set('gear', selectedGears.join(','));
        if (selectedBrands.length) params.set('brand', selectedBrands.join(','));
        if (vehicleCategory !== 'ALL') params.set('category', vehicleCategory);
        if (selectedBodies.length) params.set('body', selectedBodies.join(','));
        if (minTrunk > 0) params.set('trunk', String(minTrunk));
        if (minRange > 0) params.set('range', String(minRange));
        return `${window.location.origin}/arac-oner?${params.toString()}`;
    }, [priceRange, selectedFuels, selectedGears, selectedBrands, vehicleCategory, selectedBodies, minTrunk, minRange]);

    const handleShare = useCallback(async () => {
        const url = buildShareUrl();
        try {
            await navigator.clipboard.writeText(url);
            showToast('Link panoya kopyalandı!', 'success');
        } catch {
            // fallback
            window.prompt('Linki kopyalayın:', url);
        }
    }, [buildShareUrl, showToast]);

    // Save search
    const saveCurrentSearch = useCallback(() => {
        const name = saveName.trim() || `Arama ${savedSearches.length + 1}`;
        const newSearch: SavedSearch = {
            id: Date.now().toString(),
            name,
            filters: { priceRange, fuels: selectedFuels, gears: selectedGears, brands: selectedBrands, engines: selectedEngines, usageType },
            date: new Date().toLocaleDateString('tr-TR'),
        };
        const updated = [newSearch, ...savedSearches].slice(0, 10);
        setSavedSearches(updated);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
        setSaveName('');
        setShowSavedPanel(false);
    }, [saveName, savedSearches, priceRange, selectedFuels, selectedGears, selectedBrands, selectedEngines, usageType]);

    const loadSearch = useCallback((s: SavedSearch) => {
        setPriceRange(s.filters.priceRange);
        setSelectedFuels(s.filters.fuels);
        setSelectedGears(s.filters.gears);
        setSelectedBrands(s.filters.brands);
        setSelectedEngines(s.filters.engines || []);
        setUsageType(s.filters.usageType);
        setShowAnket(false);
        setShowResults(true);
        setShowSavedPanel(false);
    }, []);

    const deleteSearch = useCallback((id: string) => {
        const updated = savedSearches.filter(s => s.id !== id);
        setSavedSearches(updated);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    }, [savedSearches]);

    // Compare (up to 2 models matching /karsilastir)
    const toggleCompare = (id: string) => {
        setCompareIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : prev.length < 2 ? [...prev, id] : prev);
    };
    const goCompare = () => {
        if (compareIds.length >= 2) {
            const slugs = compareIds.map(id => {
                const m = initialData.find(r => r.id === id);
                return m ? `${m.brand.slug}/${m.slug}` : '';
            }).filter(Boolean);
            router.push(`/karsilastir?models=${encodeURIComponent(slugs.join(','))}`);
        }
    };

    const { isAuthenticated } = useAuth();
    // Favorites (single compact endpoint instead of sending hundreds of UUIDs in query string)
    const { data: favData } = useSWR<FavoriteMapResponse>(
        isAuthenticated && initialData.length > 0 ? '/api/favorites/check?all=1' : null,
        (url: string) => fetch(url).then(r => r.json()),
        { revalidateOnFocus: false, dedupingInterval: 30_000 }
    );
    const favMap = favData?.favorites ?? {};

    const { data: alertData } = useSWR<{ authenticated: boolean; alerts: ExistingAlertInfo[] }>(
        isAuthenticated && initialData.length > 0 ? '/api/alerts' : null,
        (url: string) => fetch(url).then(r => r.json()),
        { revalidateOnFocus: false, dedupingInterval: 30_000 }
    );
    const alertMap = useMemo(() => {
        const m: Record<string, ExistingAlertInfo> = {};
        for (const a of alertData?.alerts ?? []) {
            m[a.modelId] = a;
        }
        return m;
    }, [alertData]);

    // Filtered results
    const minFilterPrice = debouncedPrice[0];
    const maxFilterPrice = debouncedPrice[1];

    const results = useMemo<ResultModel[]>(
        () => computeRecommendResults(
            initialData,
            minFilterPrice,
            maxFilterPrice,
            selectedFuels,
            selectedGears,
            selectedBrands,
            selectedEngines,
            vehicleCategory,
            selectedBodies,
            minTrunk,
            minRange,
            onlyOtvExempt,
            onlyAwd,
            minSeats,
            minNcap,
            minWarranty,
            sortBy
        ),
        [initialData, minFilterPrice, maxFilterPrice, selectedFuels, selectedGears, selectedBrands, selectedEngines, vehicleCategory, selectedBodies, minTrunk, minRange, onlyOtvExempt, onlyAwd, minSeats, minNcap, minWarranty, sortBy]
    );

    // Top 3 picks (Benim İçin Seç)
    const top3 = useMemo(() => {
        if (results.length < 3) return [];
        // Score: lower price = better, more trims = better, negative price change = better
        const scored = results.map(r => {
            const priceScore = 1 - (r.minPrice / (debouncedPrice[1] >= 10000000 ? 15000000 : debouncedPrice[1]));
            const trimScore = Math.min(r.matchingTrims.length / 10, 1);
            const trendScore = r.avgPriceChange !== null ? Math.max(-r.avgPriceChange / 10, 0) : 0;
            return { ...r, score: priceScore * 0.4 + trimScore * 0.3 + trendScore * 0.3 };
        });
        scored.sort((a, b) => b.score - a.score);
        return scored.slice(0, 3).map(s => s.id);
    }, [results, debouncedPrice]);

    const quickModel = useMemo(() => {
        if (!quickViewId) return null;
        return results.find(r => r.id === quickViewId) || null;
    }, [quickViewId, results]);

    const liveCount = results.length;
    const visibleResults = useMemo(() => results.slice(0, visibleCount), [results, visibleCount]);
    const hasMoreResults = visibleCount < results.length;
    const MEDAL_ICONS = [<Trophy size={14} key="t" />, <Award size={14} key="a" />, <Medal size={14} key="m" />];

    return (
        <div className="wz">
            {/* ── Hero ── */}
            <header className="wz-hero">
                <h1 className="wz-hero__title">Bana Araç Öner</h1>
                <p className="wz-hero__desc">
                    {showAnket ? 'Aracınızı nasıl kullanacağınızı seçin veya direkt adımlara başlayın' : `${STEPS.length} kolay adımda size en uygun aracı bulalım`}
                </p>
                {/* Saved searches button */}
                {savedSearches.length > 0 && (
                    <button className="wz-saved-toggle" onClick={() => setShowSavedPanel(!showSavedPanel)}>
                        <Bookmark size={14} /> Kayıtlı Aramalar ({savedSearches.length})
                    </button>
                )}
            </header>

            {/* ── Saved Searches Panel ── */}
            {showSavedPanel && (
                <div className="wz-saved-panel">
                    <h3><BookmarkCheck size={16} /> Kayıtlı Aramalarım</h3>
                    {savedSearches.map(s => (
                        <div key={s.id} className="wz-saved-item">
                            <div className="wz-saved-item__info" onClick={() => loadSearch(s)}>
                                <strong>{s.name}</strong>
                                <span>{s.date}</span>
                            </div>
                            <button className="wz-saved-item__del" onClick={() => deleteSearch(s.id)}><X size={12} /></button>
                        </div>
                    ))}
                </div>
            )}

            {/* ── Anket (Usage Type) ── */}
            {showAnket && !showResults && (
                <div className="wz-content">
                    <div className="wz-panel">
                        <div className="wz-panel__inner">
                            <h2 className="wz-panel__title">Aracı Ne İçin Kullanacaksınız?</h2>
                            <p className="wz-panel__desc">Seçiminize göre filtreler otomatik ayarlanır</p>
                            <div className="wz-options wz-options--large">
                                {USAGE_TYPES.map(u => (
                                    <button key={u.key} className="wz-option wz-option--lg" onClick={() => handleUsageSelect(u.key)}>
                                        <span className="wz-option__icon">{u.icon}</span>
                                        <span className="wz-option__label">{u.label}</span>
                                        <span className="wz-option__desc">{u.desc}</span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                    <div className="wz-nav">
                        <div />
                        <div className="wz-nav__live"><Car size={16} /><span><strong>{liveCount}</strong> araç uygun</span></div>
                        <button className="wz-nav__btn wz-nav__btn--next" onClick={skipAnket}>
                            Atla <ArrowRight size={16} />
                        </button>
                    </div>
                </div>
            )}

            {/* ── Progress Section ── */}
            {!showAnket && (
                <div className="wz-progress-wrap">
                    <div className="wz-progress">
                        <div className="wz-progress__bar" style={{ width: `${progressPercent}%` }} />
                    </div>
                    <div className="wz-steps">
                        {STEPS.map((step, i) => {
                            const isActive = !showResults && currentStep === i;
                            const isDone = showResults || currentStep > i;
                            return (
                                <button key={step.key} className={`wz-step${isActive ? ' wz-step--active' : ''}${isDone ? ' wz-step--done' : ''}`} onClick={() => goToStep(i)}>
                                    <span className="wz-step__num">{isDone ? <Check size={14} strokeWidth={3} /> : i + 1}</span>
                                    <span className="wz-step__icon">{STEP_ICONS[i]}</span>
                                    <span className="wz-step__label">{step.label}</span>
                                </button>
                            );
                        })}
                        <button className={`wz-step${showResults ? ' wz-step--active' : ''}`} onClick={() => { if (stepsCompleted > 0 || currentStep === STEPS.length - 1) setShowResults(true); }}>
                            <span className="wz-step__num">{showResults ? <Check size={14} strokeWidth={3} /> : <Sparkles size={14} />}</span>
                            <span className="wz-step__label">Sonuçlar</span>
                        </button>
                    </div>
                </div>
            )}

            {/* ── Wizard Steps ── */}
            {!showAnket && !showResults && (
                <div className="wz-content">
                    <div className="wz-panel" key={currentStep}>
                        {/* Step 0: Budget */}
                        {currentStep === 0 && (
                            <div className="wz-panel__inner">
                                <h2 className="wz-panel__title">Bütçenizi Belirleyin</h2>
                                <p className="wz-panel__desc">Aracınız için harcamak istediğiniz fiyat aralığını ayarlayın</p>
                                <div className="wz-budget">
                                    <div className="wz-budget__labels">
                                        <div className="wz-budget__label">
                                            <span className="wz-budget__label-title">Minimum</span>
                                            <span className="wz-budget__label-value">{formatMoney(priceRange[0])}</span>
                                        </div>
                                        <div className="wz-budget__label">
                                            <span className="wz-budget__label-title">Maksimum</span>
                                            <span className="wz-budget__label-value">{priceRange[1] >= 10000000 ? '10.000.000₺+' : formatMoney(priceRange[1])}</span>
                                        </div>
                                    </div>
                                    <DualRangeSlider value={priceRange} onValueChange={setPriceRange} min={500000} max={10000000} step={100000} className="mt-4 mb-2" />
                                    <div className="wz-presets">
                                        {[
                                            { label: '500K – 1M', range: [500000, 1000000] },
                                            { label: '1M – 2M', range: [1000000, 2000000] },
                                            { label: '2M – 4M', range: [2000000, 4000000] },
                                            { label: '4M – 7M', range: [4000000, 7000000] },
                                            { label: '7M+', range: [7000000, 10000000] },
                                        ].map(p => (
                                            <button key={p.label} className={`wz-preset${priceRange[0] === p.range[0] && priceRange[1] === p.range[1] ? ' wz-preset--on' : ''}`} onClick={() => setPriceRange(p.range)}>
                                                {p.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Step 1: Fuel */}
                        {currentStep === 1 && (
                            <div className="wz-panel__inner">
                                <h2 className="wz-panel__title">Yakıt Tipini Seçin</h2>
                                <p className="wz-panel__desc">Birden fazla seçebilirsiniz veya atlayabilirsiniz</p>
                                <div className="wz-options">
                                    {FUEL_OPTIONS.map(f => (
                                        <button key={f.key} className={`wz-option${selectedFuels.includes(f.key) ? ' wz-option--on' : ''}`} onClick={() => setSelectedFuels(prev => toggle(prev, f.key))}>
                                            <span className="wz-option__icon">{f.icon}</span>
                                            <span className="wz-option__label">{f.label}</span>
                                            {selectedFuels.includes(f.key) && <Check size={18} className="wz-option__check" />}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Step 2: Gear & Body / Category */}
                        {currentStep === 2 && (
                            <div className="wz-panel__inner">
                                <h2 className="wz-panel__title">Vites ve Gövde Tipini Seçin</h2>
                                <p className="wz-panel__desc">Tercih ettiğiniz şanzıman, araç sınıfı ve kasa tipini belirleyin</p>
                                <div className="wz-options wz-options--large">
                                    {GEAR_OPTIONS.map(g => (
                                        <button key={g.key} className={`wz-option wz-option--lg${selectedGears.includes(g.key) ? ' wz-option--on' : ''}`} onClick={() => setSelectedGears(prev => toggle(prev, g.key))}>
                                            <span className="wz-option__label">{g.label}</span>
                                            <span className="wz-option__desc">{g.desc}</span>
                                            {selectedGears.includes(g.key) && <Check size={20} className="wz-option__check" />}
                                        </button>
                                    ))}
                                </div>
                                <div className="wz-presets" style={{ marginTop: '1.2rem' }}>
                                    {([
                                        { key: 'ALL', label: 'Binek + Ticari' },
                                        { key: 'Binek', label: 'Sadece Binek' },
                                        { key: 'Ticari', label: 'Sadece Hafif Ticari' },
                                    ] as const).map(cat => (
                                        <button
                                            key={cat.key}
                                            type="button"
                                            className={`wz-preset${vehicleCategory === cat.key ? ' wz-preset--on' : ''}`}
                                            onClick={() => setVehicleCategory(cat.key)}
                                        >
                                            {cat.label}
                                        </button>
                                    ))}
                                </div>
                                <div className="wz-presets" style={{ marginTop: '0.75rem' }}>
                                    {BODY_FILTER_OPTIONS.map(b => (
                                        <button
                                            key={b.key}
                                            type="button"
                                            className={`wz-preset${selectedBodies.includes(b.key) ? ' wz-preset--on' : ''}`}
                                            onClick={() => setSelectedBodies(prev => toggle(prev, b.key))}
                                        >
                                            {b.label}
                                        </button>
                                    ))}
                                </div>
                                <div className="wz-presets" style={{ marginTop: '0.75rem' }}>
                                    {[
                                        { label: 'Bagaj 450+ L', active: minTrunk === 450, onClick: () => setMinTrunk(minTrunk === 450 ? 0 : 450) },
                                        { label: 'Bagaj 550+ L', active: minTrunk === 550, onClick: () => setMinTrunk(minTrunk === 550 ? 0 : 550) },
                                        { label: 'EV Menzil 450+ km', active: minRange === 450, onClick: () => setMinRange(minRange === 450 ? 0 : 450) },
                                        { label: 'ÖTV Muafiyeti', active: onlyOtvExempt, onClick: () => setOnlyOtvExempt(v => !v) },
                                        { label: '7+ Koltuk', active: minSeats === 7, onClick: () => setMinSeats(minSeats === 7 ? 0 : 7) },
                                        { label: '4x4 / AWD', active: onlyAwd, onClick: () => setOnlyAwd(v => !v) },
                                        { label: '5★ Euro NCAP', active: minNcap === 5, onClick: () => setMinNcap(minNcap === 5 ? 0 : 5) },
                                        { label: '5+ Yıl Garanti', active: minWarranty === 5, onClick: () => setMinWarranty(minWarranty === 5 ? 0 : 5) },
                                    ].map(sp => (
                                        <button
                                            key={sp.label}
                                            type="button"
                                            className={`wz-preset${sp.active ? ' wz-preset--on' : ''}`}
                                            onClick={sp.onClick}
                                        >
                                            {sp.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Step 3: Brand */}
                        {currentStep === 3 && (
                            <div className="wz-panel__inner">
                                <h2 className="wz-panel__title">Marka Seçin</h2>
                                <p className="wz-panel__desc">Birden fazla marka seçebilirsiniz ({allBrands.length} marka)</p>
                                <div className="wz-brand-search">
                                    <Search size={16} />
                                    <input type="text" placeholder="Marka ara..." value={brandSearch} onChange={e => setBrandSearch(e.target.value)} />
                                </div>
                                <div className="wz-brand-grid">
                                    {filteredBrands.map(b => (
                                        <button key={b} className={`wz-brand-chip${selectedBrands.includes(b) ? ' wz-brand-chip--on' : ''}`} onClick={() => setSelectedBrands(prev => toggle(prev, b))}>
                                            {b}
                                            {selectedBrands.includes(b) && <Check size={12} />}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Navigation */}
                    <div className="wz-nav">
                        <button className="wz-nav__btn wz-nav__btn--back" onClick={goPrev}>
                            <ArrowLeft size={16} /> Geri
                        </button>
                        <div className="wz-nav__live"><Car size={16} /><span><strong>{liveCount}</strong> araç uygun</span></div>
                        <button className="wz-nav__btn wz-nav__btn--next" onClick={goNext}>
                            {currentStep === STEPS.length - 1 ? <><Sparkles size={16} /> {liveCount} Aracı Gör</> : <>Sonraki <ArrowRight size={16} /></>}
                        </button>
                    </div>
                </div>
            )}

            {/* ── Results ── */}
            {showResults && (
                <div className="wz-results" ref={resultsRef}>
                    {/* Top 3 Picks */}
                    {top3.length === 3 && (
                        <div className="wz-top3">
                            <h3 className="wz-top3__title"><Star size={16} /> Sizin İçin En İyi Seçimler</h3>
                            <div className="wz-top3__grid">
                                {top3.map((id, i) => {
                                    const m = results.find(r => r.id === id)!;
                                    return (
                                        <div key={id} className="wz-top3__card" onClick={() => router.push(`/fiyatlar/${m.brand.slug}/${m.slug}`)}>
                                            <span className="wz-top3__medal">{MEDAL_ICONS[i]}</span>
                                            <div className="wz-top3__img">
                                                {m.imageUrl && !brokenImages[m.id] ? (
                                                    <Image src={toCardThumbUrl(m.imageUrl) ?? m.imageUrl} alt={m.name} fill style={{ objectFit: 'contain' }} unoptimized onError={() => setBrokenImages(prev => ({ ...prev, [m.id]: true }))} />
                                                ) : (
                                                    <Car size={32} strokeWidth={1} opacity={0.3} />
                                                )}
                                            </div>
                                            <div className="wz-top3__info">
                                                <span className="wz-top3__brand">{m.brand.name}</span>
                                                <span className="wz-top3__name">{m.name}</span>
                                                <span className="wz-top3__price">{formatMoney(m.minPrice)}&apos;den</span>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* Toolbar */}
                    <div className="wz-toolbar">
                        <div className="wz-toolbar__left">
                            <button className="wz-toolbar__edit" onClick={() => setShowResults(false)}><ArrowLeft size={14} /> Filtreleri Düzenle</button>
                            <div className="wz-toolbar__count"><strong>{results.length}</strong> model bulundu</div>
                        </div>
                        <div className="wz-toolbar__right">
                            {/* Compare button */}
                            {compareIds.length >= 2 && (
                                <button className="wz-compare-go" onClick={goCompare}>
                                    <GitCompareArrows size={14} /> {compareIds.length} Aracı Karşılaştır
                                </button>
                            )}
                            {/* Save search */}
                            <button className="wz-toolbar__action" onClick={() => setShowSavedPanel(!showSavedPanel)} title="Aramayı Kaydet">
                                <Bookmark size={14} />
                            </button>
                            {/* Share */}
                            <button className="wz-toolbar__action" onClick={handleShare} title="Paylaş">
                                <Share2 size={14} />
                            </button>
                            <button className="wz-toolbar__reset" onClick={resetAll}><RotateCcw size={13} /> Sıfırla</button>
                            <div className="wz-sort" ref={sortRef}>
                                <button className="wz-sort__btn" onClick={() => setSortOpen(o => !o)}>
                                    <ArrowUpDown size={14} />
                                    {SORT_OPTIONS.find(s => s.key === sortBy)?.label}
                                    <ChevronDown size={14} className={`wz-sort__chev${sortOpen ? ' wz-sort__chev--open' : ''}`} />
                                </button>
                                {sortOpen && (
                                    <div className="wz-sort__menu">
                                        {SORT_OPTIONS.map(s => (
                                            <button key={s.key} className={`wz-sort__item${sortBy === s.key ? ' wz-sort__item--on' : ''}`} onClick={() => { setSortBy(s.key); setSortOpen(false); }}>
                                                {s.icon} {s.label} {sortBy === s.key && <Check size={14} />}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Quick Technical Filter Chips on Results */}
                    <div className="wz-presets" style={{ marginBottom: '0.85rem', justifyContent: 'flex-start' }}>
                        {([
                            { key: 'ALL', label: 'Tümü' },
                            { key: 'Binek', label: 'Binek' },
                            { key: 'Ticari', label: 'Hafif Ticari' },
                        ] as const).map(cat => (
                            <button
                                key={cat.key}
                                type="button"
                                className={`wz-preset${vehicleCategory === cat.key ? ' wz-preset--on' : ''}`}
                                onClick={() => setVehicleCategory(cat.key)}
                            >
                                {cat.label}
                            </button>
                        ))}
                        {BODY_FILTER_OPTIONS.slice(0, 5).map(b => (
                            <button
                                key={b.key}
                                type="button"
                                className={`wz-preset${selectedBodies.includes(b.key) ? ' wz-preset--on' : ''}`}
                                onClick={() => setSelectedBodies(prev => toggle(prev, b.key))}
                            >
                                {b.label}
                            </button>
                        ))}
                        <button
                            type="button"
                            className={`wz-preset${minTrunk === 450 ? ' wz-preset--on' : ''}`}
                            onClick={() => setMinTrunk(minTrunk === 450 ? 0 : 450)}
                        >
                            450+ L Bagaj
                        </button>
                        <button
                            type="button"
                            className={`wz-preset${minRange === 450 ? ' wz-preset--on' : ''}`}
                            onClick={() => setMinRange(minRange === 450 ? 0 : 450)}
                        >
                            450+ km Menzil
                        </button>
                        <button
                            type="button"
                            className={`wz-preset${onlyOtvExempt ? ' wz-preset--on' : ''}`}
                            onClick={() => setOnlyOtvExempt(v => !v)}
                        >
                            ÖTV Muaf
                        </button>
                        <button
                            type="button"
                            className={`wz-preset${minSeats === 7 ? ' wz-preset--on' : ''}`}
                            onClick={() => setMinSeats(minSeats === 7 ? 0 : 7)}
                        >
                            7+ Koltuk
                        </button>
                        <button
                            type="button"
                            className={`wz-preset${onlyAwd ? ' wz-preset--on' : ''}`}
                            onClick={() => setOnlyAwd(v => !v)}
                        >
                            4x4 / AWD
                        </button>
                        <button
                            type="button"
                            className={`wz-preset${minNcap === 5 ? ' wz-preset--on' : ''}`}
                            onClick={() => setMinNcap(minNcap === 5 ? 0 : 5)}
                        >
                            5★ NCAP
                        </button>
                        <button
                            type="button"
                            className={`wz-preset${minWarranty === 5 ? ' wz-preset--on' : ''}`}
                            onClick={() => setMinWarranty(minWarranty === 5 ? 0 : 5)}
                        >
                            5+ Yıl Garanti
                        </button>
                    </div>

                    {/* Active filters */}
                    {stepsCompleted > 0 && (
                        <div className="wz-filter-tags">
                            {usageType && (
                                <span className="wz-ftag wz-ftag--usage" onClick={() => setUsageType(null)}>
                                    {USAGE_TYPES.find(u => u.key === usageType)?.label} <X size={12} />
                                </span>
                            )}
                            {(priceRange[0] !== 500000 || priceRange[1] !== 10000000) && (
                                <span className="wz-ftag" onClick={() => setPriceRange([500000, 10000000])}>
                                    {formatMoney(priceRange[0])} – {priceRange[1] >= 10000000 ? '10M+' : formatMoney(priceRange[1])} <X size={12} />
                                </span>
                            )}
                            {selectedFuels.map(f => (
                                <span key={f} className="wz-ftag" onClick={() => setSelectedFuels(p => toggle(p, f))}>
                                    {FUEL_OPTIONS.find(o => o.key === f)?.label} <X size={12} />
                                </span>
                            ))}
                            {selectedGears.map(g => (
                                <span key={g} className="wz-ftag" onClick={() => setSelectedGears(p => toggle(p, g))}>
                                    {GEAR_OPTIONS.find(o => o.key === g)?.label} <X size={12} />
                                </span>
                            ))}
                            {selectedBrands.map(b => (
                                <span key={b} className="wz-ftag" onClick={() => setSelectedBrands(p => toggle(p, b))}>
                                    {b} <X size={12} />
                                </span>
                            ))}
                        </div>
                    )}

                    {/* Grid */}
                    {results.length === 0 ? (
                        <div className="wz-empty">
                            <Car size={48} strokeWidth={1} />
                            <h3>Araç Bulunamadı</h3>
                            <p>Kriterlerinize uygun araç yok. Filtreleri esnetmeyi deneyin.</p>
                            <button className="wz-empty__btn" onClick={resetAll}><RotateCcw size={14} /> Filtreleri Sıfırla</button>
                        </div>
                    ) : (
                        <>
                        <div className="mk-grid mk-grid--models">
                            {visibleResults.map((model, i) => {
                                const isTop = top3.indexOf(model.id);
                                const isCompare = compareIds.includes(model.id);
                                return (
                                    <div key={model.id} className={`mk-model${isTop >= 0 ? ' wz-top-pick' : ''}`} style={{ animationDelay: `${Math.min(i * 30, 400)}ms` }}>
                                        <div className="mk-model__row" onClick={() => router.push(`/fiyatlar/${model.brand.slug}/${model.slug}`)} role="button" tabIndex={0}>
                                            {/* Top-left badge stack */}
                                            {(isTop >= 0 || (model.avgPriceChange !== null && model.avgPriceChange !== 0)) && (
                                                <div className="wz-top-badges">
                                                    {isTop >= 0 && <span className="wz-recommend-badge">{MEDAL_ICONS[isTop]} Önerilen</span>}
                                                    {model.avgPriceChange !== null && model.avgPriceChange !== 0 && (
                                                        <span className={`wz-trend-badge${model.avgPriceChange < 0 ? ' wz-trend-badge--down' : ' wz-trend-badge--up'}`}>
                                                            {model.avgPriceChange < 0 ? <TrendingDown size={11} /> : <TrendingUp size={11} />}
                                                            {Math.abs(model.avgPriceChange).toFixed(1)}%
                                                        </span>
                                                    )}
                                                </div>
                                            )}
                                            <div className="mk-model__fav" onClick={e => e.stopPropagation()}>
                                                <FavoriteButton modelId={model.id} isInitialFavorite={!!favMap[model.id]} />
                                            </div>
                                            <div className="mk-model__actions" onClick={e => e.stopPropagation()}>
                                                {/* Compare checkbox */}
                                                <button className={`wz-compare-btn${isCompare ? ' wz-compare-btn--on' : ''}`} title="Karşılaştır" onClick={() => toggleCompare(model.id)}>
                                                    {isCompare ? <CheckSquare size={15} /> : <Square size={15} />}
                                                </button>
                                                <button className="wz-qv-btn" title="Hızlı Önizleme" onClick={() => setQuickViewId(model.id)}>
                                                    <Eye size={15} />
                                                </button>
                                                {/* Price alert */}
                                                <button className="wz-alert-btn" title="Fiyat Alarmı" onClick={() => setAlertModelId(model.id)}>
                                                    <Bell size={15} />
                                                </button>
                                            </div>
                                            <div className="mk-model__img" style={{ position: 'relative' }}>
                                                {model.imageUrl && !brokenImages[model.id] ? (
                                                    <Image src={toCardThumbUrl(model.imageUrl) ?? model.imageUrl} alt={model.name} fill sizes="(max-width: 768px) 100vw, 320px" loading={i < 4 ? 'eager' : 'lazy'} style={{ objectFit: 'contain' }} unoptimized onError={() => setBrokenImages(prev => ({ ...prev, [model.id]: true }))} />
                                                ) : (
                                                    <Car size={48} strokeWidth={1} opacity={0.3} />
                                                )}
                                            </div>
                                            <div className="mk-model__bottom">
                                                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                                    <span className="mk-model__name" style={{ fontSize: '0.82rem', color: 'var(--fg-muted)' }}>{model.brand.name}</span>
                                                    <span className="mk-model__name">{model.name}</span>
                                                    <span className="wz-trim-badge">
                                                        {model.matchingTrims.length} paket
                                                        {model.segment ? ` · ${model.segment}` : model.bodyType ? ` · ${BODY_TYPE_LABELS[model.bodyType as keyof typeof BODY_TYPE_LABELS] ?? model.bodyType}` : ''}
                                                        {model.matchingTrims[0]?.powerHp ? ` · ${model.matchingTrims[0].powerHp} BG` : ''}
                                                        {model.matchingTrims[0]?.wltpRangeKm ? ` · ${model.matchingTrims[0].wltpRangeKm} km` : model.trunkVolumeL ? ` · ${model.trunkVolumeL} L` : ''}
                                                        {model.euroNcapStars ? ` · ${model.euroNcapStars}★` : ''}
                                                        {(() => {
                                                            const lt = model.matchingTrims[0];
                                                            if (!lt?.fuelConsumption) return '';
                                                            const unit = lt.fuel === 'Elektrik' ? DEFAULT_ENERGY_PRICES_2026.homeKwh : lt.fuel === 'Dizel' ? DEFAULT_ENERGY_PRICES_2026.dizelPerLiter : DEFAULT_ENERGY_PRICES_2026.benzinPerLiter;
                                                            return ` · ~${formatMoney(Math.round(lt.fuelConsumption * unit))}/100km`;
                                                        })()}
                                                    </span>
                                                </div>
                                                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 'auto', paddingTop: '6px' }}>
                                                    <span className="mk-model__price">{formatMoney(model.minPrice)}&apos;den</span>
                                                    <span className="mk-model__cta">İncele <ArrowRight size={13} /></span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                        {hasMoreResults && (
                            <div style={{ display: 'flex', justifyContent: 'center', marginTop: '2rem' }}>
                                <button
                                    type="button"
                                    className="wz-nav__btn wz-nav__btn--next"
                                    onClick={() => setVisibleCount(c => c + 24)}
                                >
                                    Daha Fazla Göster ({results.length - visibleCount} model daha)
                                </button>
                            </div>
                        )}
                        </>
                    )}
                </div>
            )}

            {/* ── Save Search Panel (inline) ── */}
            {showSavedPanel && showResults && (
                <div className="wz-save-inline">
                    <div className="wz-save-inline__box">
                        <h4><Bookmark size={14} /> Bu Aramayı Kaydet</h4>
                        <div className="wz-save-inline__form">
                            <input type="text" placeholder="Arama adı (opsiyonel)" value={saveName} onChange={e => setSaveName(e.target.value)} />
                            <button onClick={saveCurrentSearch}><BookmarkCheck size={14} /> Kaydet</button>
                        </div>
                        {savedSearches.length > 0 && (
                            <div className="wz-save-inline__list">
                                <h5>Kayıtlı Aramalar</h5>
                                {savedSearches.map(s => (
                                    <div key={s.id} className="wz-saved-item">
                                        <div className="wz-saved-item__info" onClick={() => loadSearch(s)}>
                                            <strong>{s.name}</strong><span>{s.date}</span>
                                        </div>
                                        <button className="wz-saved-item__del" onClick={() => deleteSearch(s.id)}><X size={12} /></button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* ── Quick View Modal ── */}
            {quickModel && (
                <div className="wz-qv" onClick={() => setQuickViewId(null)}>
                    <div className="wz-qv__box" onClick={e => e.stopPropagation()}>
                        <button className="wz-qv__close" onClick={() => setQuickViewId(null)}><X size={18} /></button>
                        <div className="wz-qv__header">
                            <div className="wz-qv__img">
                                {quickModel.imageUrl && !brokenImages[quickModel.id] ? (
                                    <Image src={quickModel.imageUrl} alt={quickModel.name} fill style={{ objectFit: 'contain' }} unoptimized onError={() => setBrokenImages(prev => ({ ...prev, [quickModel.id]: true }))} />
                                ) : (
                                    <Car size={48} strokeWidth={1} opacity={0.3} />
                                )}
                            </div>
                            <div>
                                <span className="wz-qv__brand">{quickModel.brand.name}</span>
                                <h3 className="wz-qv__name">{quickModel.name}</h3>
                                <span className="wz-qv__price">{formatMoney(quickModel.minPrice)}&apos;den başlayan fiyatlarla</span>
                            </div>
                        </div>
                        <div className="wz-qv__trims">
                            <h4>{quickModel.matchingTrims.length} Uygun Paket</h4>
                            <div className="wz-qv__list">
                                {quickModel.matchingTrims.slice(0, 8).map(t => (
                                    <div key={t.id} className="wz-qv__trim">
                                        <span className="wz-qv__trim-name">{t.name}</span>
                                        <div className="wz-qv__trim-tags">
                                            {t.fuel && <span className="wz-qv__ttag">{t.fuel}</span>}
                                            {t.gear && <span className="wz-qv__ttag">{t.gear}</span>}
                                            {t.powerHp && <span className="wz-qv__ttag">{t.powerHp} BG</span>}
                                            {t.torqueNm && <span className="wz-qv__ttag">{t.torqueNm} Nm</span>}
                                            {t.otvExempt && <span className="wz-qv__ttag wz-qv__ttag--down">ÖTV Muaf</span>}
                                            {t.priceChange !== null && t.priceChange !== 0 && (
                                                <span className={`wz-qv__ttag ${t.priceChange < 0 ? 'wz-qv__ttag--down' : 'wz-qv__ttag--up'}`}>
                                                    {t.priceChange < 0 ? '↓' : '↑'}{Math.abs(t.priceChange).toFixed(1)}%
                                                </span>
                                            )}
                                        </div>
                                        <span className="wz-qv__trim-price">{formatMoney(t.price)}</span>
                                    </div>
                                ))}
                                {quickModel.matchingTrims.length > 8 && <p className="wz-qv__more">+{quickModel.matchingTrims.length - 8} daha fazla</p>}
                            </div>
                        </div>
                        <button className="wz-qv__go" onClick={() => router.push(`/fiyatlar/${quickModel.brand.slug}/${quickModel.slug}`)}>
                            Detaylı İncele <ArrowRight size={16} />
                        </button>
                    </div>
                </div>
            )}

            {/* ── Real Price Alert Modal ── */}
            {(() => {
                if (!alertModelId) return null;
                const targetModel = results.find(r => r.id === alertModelId) || initialData.find(r => r.id === alertModelId);
                if (!targetModel) return null;
                const currentPrice = 'minPrice' in targetModel && typeof targetModel.minPrice === 'number'
                    ? targetModel.minPrice
                    : Math.min(...targetModel.trims.map(t => t.price));
                return (
                    <PriceAlertModal
                        open={true}
                        onClose={() => setAlertModelId(null)}
                        modelId={targetModel.id}
                        modelLabel={`${targetModel.brand.name} ${targetModel.name}`}
                        currentPrice={Number.isFinite(currentPrice) ? currentPrice : 0}
                        existingAlert={alertMap[targetModel.id] ?? null}
                        isAuthenticated={Boolean(alertData?.authenticated)}
                    />
                );
            })()}


        </div>
    );
}

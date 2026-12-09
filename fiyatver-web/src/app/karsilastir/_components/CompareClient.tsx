'use client';

/* Hallmark · pre-emit critique: P5 H5 E5 S5 R5 V5
 * genre: editorial · macrostructure: Masthead + Quick Matchup Presets + Dual-Mode Garage Bar + 2/3-Slot Showroom Picker + Algorithmic Scorecard + Tax/Spec/TCO Ledger
 * theme: FiyatVer system tokens (Obsidian #0a0a0a / Limestone #f3f2ee + restrained Emerald win ink)
 */

import { Fragment, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import Image from 'next/image';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeftRight,
  ArrowUpRight,
  Car,
  Check,
  ChevronDown,
  Copy,
  Heart,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trophy,
  X,
} from 'lucide-react';
import useSWR from 'swr';
import { BrandLogo } from '@/components/BrandLogo';
import { useToast } from '@/components/Toast';
import { FAVORITES_CHANGED_EVENT, getGuestFavoriteIds } from '@/lib/guest-favorites';
import { calculateTurkeyTaxBreakdown } from '@/lib/turkey-tax';
import { calculateTco, DEFAULT_ENERGY_PRICES_2026 } from '@/lib/turkey-tco';
import { BODY_TYPE_LABELS } from '@/lib/vehicle-specs';

interface Brand {
  id: string;
  name: string;
  slug: string;
}

interface Model {
  id: string;
  name: string;
  slug: string;
  imageUrl?: string | null;
  vehicleCategory?: string;
  bodyType?: string | null;
  trunkVolumeL?: number | null;
}

interface Price {
  amount: number;
  campaignAmount?: number | null;
  date: string;
}

interface Trim {
  id: string;
  name: string;
  engine?: string | null;
  fuel?: string | null;
  gear?: string | null;
  powerHp?: number | null;
  torqueNm?: number | null;
  topSpeedKmh?: number | null;
  drivetrain?: string | null;
  gearboxLabel?: string | null;
  wltpRangeKm?: number | null;
  batteryKwh?: number | null;
  dcChargeKw?: number | null;
  dcChargeTimeMin?: number | null;
  acChargeKw?: number | null;
  fuelConsumption?: number | null;
  acceleration0to100?: number | null;
  highlights?: string[];
  vehicleCategory?: string;
  bodyType?: string | null;
  trunkVolumeL?: number | null;
  segment?: string | null;
  seats?: number | null;
  warrantyYears?: number | null;
  warrantyKm?: number | null;
  batteryWarrantyYears?: number | null;
  batteryWarrantyKm?: number | null;
  euroNcapStars?: number | null;
  lengthMm?: number | null;
  widthMm?: number | null;
  wheelbaseMm?: number | null;
  groundClearanceMm?: number | null;
  prices: Price[];
}

interface CarSelection {
  brand: Brand | null;
  model: Model | null;
  trim: Trim | null;
}

interface FavoriteItem {
  id: string;
  modelId?: string;
  model: {
    id: string;
    name: string;
    slug: string;
    brand: { name: string; slug: string };
    _count?: { trims: number };
  };
}

interface MatchupPreset {
  label: string;
  pairs: [string, string];
}

const POPULAR_MATCHUPS: MatchupPreset[] = [
  { label: 'Togg T10X vs Tesla Model Y', pairs: ['togg/t10x', 'tesla/model-y'] },
  { label: 'Fiat Egea vs Renault Megane', pairs: ['fiat/egea-sedan', 'renault/megane-sedan'] },
  { label: 'Renault Clio vs Opel Corsa', pairs: ['renault/clio', 'opel/corsa'] },
  { label: 'Hyundai Tucson vs Kia Sportage', pairs: ['hyundai/tucson', 'kia/sportage'] },
  { label: 'Toyota Corolla vs Honda Civic', pairs: ['toyota/corolla', 'honda/civic'] },
];

const TL_FMT = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 });
const money = (n: number) => `${TL_FMT.format(Math.round(n))} ₺`;
const parseDate = (s?: string) => (s ? new Date(s).toLocaleDateString('tr-TR') : '—');

const effectivePriceOf = (sel: CarSelection): number | null => {
  const p = sel.trim?.prices?.[0];
  if (!p || !p.amount) return null;
  return p.campaignAmount && p.campaignAmount > 0 && p.campaignAmount < p.amount
    ? p.campaignAmount
    : p.amount;
};

const pickCheapestTrim = (trims: Trim[]): Trim | null => {
  const priceOf = (t: Trim) => {
    const p = t.prices?.[0];
    const eff = p?.campaignAmount && p.campaignAmount > 0 && p.campaignAmount < p.amount
      ? p.campaignAmount
      : p?.amount ?? 0;
    return eff > 0 ? eff : Infinity;
  };
  return [...trims].sort((a, b) => priceOf(a) - priceOf(b))[0] ?? null;
};

/* ── Searchable Dropdown ── */
function ComboSelect({
  label,
  options,
  value,
  onChange,
  disabled,
  loading,
}: {
  label: string;
  options: { label: string; value: string }[];
  value?: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  loading?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 20);
  }, [open]);

  useEffect(() => {
    const fn = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', fn);
    return () => document.removeEventListener('mousedown', fn);
  }, []);

  const selected = options.find((o) => o.value === value);
  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    if (!q) return options;
    return options.filter((o) => o.label.toLocaleLowerCase('tr-TR').includes(q));
  }, [options, query]);

  return (
    <div className="cmp-sel" ref={ref}>
      <span className="cmp-sel__lbl">{label}</span>
      <button
        type="button"
        className={`cmp-sel__btn${open ? ' is-open' : ''}`}
        onClick={() => !disabled && setOpen((v) => !v)}
        disabled={disabled}
      >
        <span className="cmp-sel__val">
          {loading ? 'Yükleniyor…' : selected?.label || `${label} seçin`}
        </span>
        <ChevronDown size={14} className={`cmp-sel__ico${open ? ' is-open' : ''}`} />
      </button>

      {open && !disabled && (
        <div className="cmp-sel__dd">
          {options.length > 6 && (
            <div className="cmp-sel__search">
              <Search size={13} />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`${label} ara…`}
                aria-label={`${label} ara`}
              />
            </div>
          )}
          <div className="cmp-sel__list">
            {filtered.length === 0 ? (
              <div className="cmp-sel__empty">Eşleşme bulunamadı</div>
            ) : (
              filtered.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  className={`cmp-sel__opt${value === o.value ? ' is-on' : ''}`}
                  onClick={() => {
                    onChange(o.value);
                    setOpen(false);
                    setQuery('');
                  }}
                >
                  <span>{o.label}</span>
                  {value === o.value && <Check size={13} />}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Vehicle Slot Card ── */
function VehicleSlot({
  idx,
  brands,
  sel,
  models,
  trims,
  trimsLoading,
  onBrand,
  onModel,
  onTrim,
  onClear,
  onRemoveSlot,
}: {
  idx: 1 | 2 | 3;
  brands: Brand[];
  sel: CarSelection;
  models: Model[];
  trims: Trim[];
  trimsLoading: boolean;
  onBrand: (b: Brand | null) => void;
  onModel: (m: Model | null) => void;
  onTrim: (t: Trim | null) => void;
  onClear: () => void;
  onRemoveSlot?: () => void;
}) {
  const [imgErr, setImgErr] = useState(false);
  const price = effectivePriceOf(sel);
  const listPrice = sel.trim?.prices?.[0]?.amount ?? null;
  const hasCampaign = Boolean(price && listPrice && price < listPrice);

  return (
    <article className={`cmp-slot${sel.trim ? ' is-ready' : ''}`}>
      <div className="cmp-slot__head">
        <div className="cmp-slot__head-l">
          <span className="cmp-slot__num">0{idx}</span>
          <strong>
            {sel.brand && sel.model ? `${sel.brand.name} ${sel.model.name}` : `Araç ${idx}`}
          </strong>
        </div>
        <div className="cmp-slot__head-r">
          {sel.brand && (
            <button
              type="button"
              className="cmp-slot__ico-btn"
              onClick={onClear}
              title="Seçimi temizle"
              aria-label={`Araç ${idx} seçimini temizle`}
            >
              <RefreshCw size={13} />
            </button>
          )}
          {onRemoveSlot && (
            <button
              type="button"
              className="cmp-slot__ico-btn"
              onClick={onRemoveSlot}
              title="3. slotu kapat"
              aria-label="3. slotu kapat"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      <div className="cmp-slot__stage">
        {sel.model?.imageUrl && !imgErr ? (
          <Image
            key={sel.model.imageUrl}
            src={sel.model.imageUrl}
            alt={`${sel.brand?.name ?? ''} ${sel.model.name}`}
            fill
            sizes="(max-width: 900px) 100vw, 380px"
            style={{ objectFit: 'contain' }}
            unoptimized
            onError={() => setImgErr(true)}
          />
        ) : (
          <div className="cmp-slot__placeholder">
            <Car size={38} strokeWidth={1.15} />
            <span>{sel.brand ? 'Model seçin' : 'Marka ve model seçin'}</span>
          </div>
        )}
      </div>

      <div className="cmp-slot__fields">
        <ComboSelect
          label="Marka"
          options={brands.map((b) => ({ label: b.name, value: b.slug }))}
          value={sel.brand?.slug}
          onChange={(slug) => {
            setImgErr(false);
            onBrand(brands.find((b) => b.slug === slug) ?? null);
          }}
        />
        <ComboSelect
          label="Model"
          options={models.map((m) => ({ label: m.name, value: m.slug }))}
          value={sel.model?.slug}
          disabled={!sel.brand}
          onChange={(slug) => {
            setImgErr(false);
            onModel(models.find((m) => m.slug === slug) ?? null);
          }}
        />
        <ComboSelect
          label="Donanım"
          options={trims.map((t) => {
            const p = t.prices?.[0];
            const eff =
              p?.campaignAmount && p.campaignAmount > 0 && p.campaignAmount < p.amount
                ? p.campaignAmount
                : p?.amount;
            return {
              label: eff ? `${t.name} (${money(eff)})` : t.name,
              value: t.id,
            };
          })}
          value={sel.trim?.id}
          disabled={!sel.model}
          loading={trimsLoading}
          onChange={(id) => onTrim(trims.find((t) => t.id === id) ?? null)}
        />
      </div>

      {price && sel.brand && sel.model && (
        <div className="cmp-slot__foot">
          <div>
            {hasCampaign && listPrice && (
              <span className="cmp-old">{money(listPrice)}</span>
            )}
            <strong className="cmp-slot__price">{money(price)}</strong>
          </div>
          <Link
            href={`/fiyatlar/${sel.brand.slug}/${sel.model.slug}`}
            className="cmp-slot__detail"
          >
            Detay <ArrowUpRight size={13} />
          </Link>
        </div>
      )}
    </article>
  );
}

/* ── Main Comparison Workspace ── */
function CompareWorkspace() {
  const { showToast } = useToast();
  const searchParams = useSearchParams();

  const [car1, setCar1] = useState<CarSelection>({ brand: null, model: null, trim: null });
  const [car2, setCar2] = useState<CarSelection>({ brand: null, model: null, trim: null });
  const [car3, setCar3] = useState<CarSelection>({ brand: null, model: null, trim: null });
  const [showThird, setShowThird] = useState(() => {
    const raw = searchParams.get('models');
    return raw ? raw.split(',').map((s) => s.trim()).filter(Boolean).length >= 3 : false;
  });

  const [diffOnly, setDiffOnly] = useState(false);
  const [loadingPreset, setLoadingPreset] = useState<string | null>(null);
  const [favLoadId, setFavLoadId] = useState<string | null>(null);
  const [guestFavs, setGuestFavs] = useState<FavoriteItem[]>([]);
  const [copiedKey, setCopiedKey] = useState<'link' | 'text' | null>(null);

  const hydratedRef = useRef<string | null>(null);
  const hasHydratedOnceRef = useRef(false);

  const { isAuthenticated } = useAuth();
  const isGuestAuth = !isAuthenticated;

  const { data: brands = [] } = useSWR<Brand[]>(
    '/api/brands',
    (url: string) =>
      fetch(url)
        .then((r) => r.json())
        .then((d) => (Array.isArray(d) ? d : [])),
    { revalidateOnFocus: false, dedupingInterval: 60_000 }
  );

  const { data: cloudFavorites = [] } = useSWR<FavoriteItem[]>(
    isAuthenticated ? '/api/favorites?lite=1' : null,
    async (url: string) => {
      const r = await fetch(url);
      if (!r.ok) return [];
      const d = await r.json();
      return Array.isArray(d) ? d : [];
    },
    { revalidateOnFocus: false, dedupingInterval: 30_000 }
  );

  // Also load guest favorites from localStorage when not authenticated
  const loadGuestFavorites = useCallback(async () => {
    if (!isGuestAuth) return;
    const ids = getGuestFavoriteIds();
    if (ids.length === 0) {
      setGuestFavs([]);
      return;
    }
    try {
      const res = await fetch(`/api/favorites/resolve?ids=${encodeURIComponent(ids.join(','))}`);
      if (res.ok) {
        const items = (await res.json()) as FavoriteItem[];
        setGuestFavs(Array.isArray(items) ? items : []);
      }
    } catch {
      // silent
    }
  }, [isGuestAuth]);

  useEffect(() => {
    if (!isGuestAuth) return;
    const timer = window.setTimeout(() => {
      void loadGuestFavorites();
    }, 0);
    const onChanged = () => void loadGuestFavorites();
    window.addEventListener(FAVORITES_CHANGED_EVENT, onChanged);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(FAVORITES_CHANGED_EVENT, onChanged);
    };
  }, [isGuestAuth, loadGuestFavorites]);

  const favorites = isGuestAuth ? guestFavs : cloudFavorites;

  const { data: m1 = [] } = useSWR<Model[]>(
    car1.brand ? `/api/models/${car1.brand.slug}` : null,
    (u: string) => fetch(u).then((r) => r.json()).then((d) => (Array.isArray(d) ? d : [])),
    { revalidateOnFocus: false, dedupingInterval: 60_000 }
  );
  const { data: m2 = [] } = useSWR<Model[]>(
    car2.brand ? `/api/models/${car2.brand.slug}` : null,
    (u: string) => fetch(u).then((r) => r.json()).then((d) => (Array.isArray(d) ? d : [])),
    { revalidateOnFocus: false, dedupingInterval: 60_000 }
  );
  const { data: m3 = [] } = useSWR<Model[]>(
    showThird && car3.brand ? `/api/models/${car3.brand.slug}` : null,
    (u: string) => fetch(u).then((r) => r.json()).then((d) => (Array.isArray(d) ? d : [])),
    { revalidateOnFocus: false, dedupingInterval: 60_000 }
  );

  const { data: t1 = [], isLoading: t1Loading } = useSWR<Trim[]>(
    car1.model && car1.brand
      ? `/api/trims/${car1.model.slug}?brand=${encodeURIComponent(car1.brand.slug)}`
      : null,
    (u: string) => fetch(u).then((r) => r.json()).then((d) => (Array.isArray(d?.trims) ? d.trims : [])),
    { revalidateOnFocus: false, dedupingInterval: 60_000 }
  );
  const { data: t2 = [], isLoading: t2Loading } = useSWR<Trim[]>(
    car2.model && car2.brand
      ? `/api/trims/${car2.model.slug}?brand=${encodeURIComponent(car2.brand.slug)}`
      : null,
    (u: string) => fetch(u).then((r) => r.json()).then((d) => (Array.isArray(d?.trims) ? d.trims : [])),
    { revalidateOnFocus: false, dedupingInterval: 60_000 }
  );
  const { data: t3 = [], isLoading: t3Loading } = useSWR<Trim[]>(
    showThird && car3.model && car3.brand
      ? `/api/trims/${car3.model.slug}?brand=${encodeURIComponent(car3.brand.slug)}`
      : null,
    (u: string) => fetch(u).then((r) => r.json()).then((d) => (Array.isArray(d?.trims) ? d.trims : [])),
    { revalidateOnFocus: false, dedupingInterval: 60_000 }
  );

  // Auto-select cheapest trim when a user picks a model so comparison loads immediately
  useEffect(() => {
    if (car1.model && !car1.trim && t1.length > 0) {
      const pick = pickCheapestTrim(t1);
      if (pick) {
        const timer = window.setTimeout(() => {
          setCar1((prev) => (prev.model?.slug === car1.model?.slug && !prev.trim ? { ...prev, trim: pick } : prev));
        }, 0);
        return () => window.clearTimeout(timer);
      }
    }
  }, [car1.model, car1.trim, t1]);

  useEffect(() => {
    if (car2.model && !car2.trim && t2.length > 0) {
      const pick = pickCheapestTrim(t2);
      if (pick) {
        const timer = window.setTimeout(() => {
          setCar2((prev) => (prev.model?.slug === car2.model?.slug && !prev.trim ? { ...prev, trim: pick } : prev));
        }, 0);
        return () => window.clearTimeout(timer);
      }
    }
  }, [car2.model, car2.trim, t2]);

  useEffect(() => {
    if (showThird && car3.model && !car3.trim && t3.length > 0) {
      const pick = pickCheapestTrim(t3);
      if (pick) {
        const timer = window.setTimeout(() => {
          setCar3((prev) => (prev.model?.slug === car3.model?.slug && !prev.trim ? { ...prev, trim: pick } : prev));
        }, 0);
        return () => window.clearTimeout(timer);
      }
    }
  }, [showThird, car3.model, car3.trim, t3]);

  const loadPairs = useCallback(
    async (pairs: string[], presetLabel?: string) => {
      if (brands.length === 0 || pairs.length === 0) return;
      if (presetLabel) setLoadingPreset(presetLabel);

      try {
        const loaded = await Promise.all(
          pairs.slice(0, 3).map(async (pair) => {
            const [brandSlug, modelSlug] = pair.split('/');
            if (!brandSlug || !modelSlug) return null;
            const brand = brands.find((b) => b.slug === brandSlug);
            if (!brand) return null;
            const ms: Model[] = await fetch(`/api/models/${brand.slug}`)
              .then((r) => r.json())
              .then((d) => (Array.isArray(d) ? d : []));
            const model = ms.find((x) => x.slug === modelSlug);
            if (!model) return null;
            const ts: Trim[] = await fetch(
              `/api/trims/${model.slug}?brand=${encodeURIComponent(brand.slug)}`
            )
              .then((r) => r.json())
              .then((d) => (Array.isArray(d?.trims) ? d.trims : []));
            return { brand, model, trim: pickCheapestTrim(ts) };
          })
        );

        const valid = loaded.filter((x): x is { brand: Brand; model: Model; trim: Trim | null } =>
          Boolean(x)
        );
        if (valid[0]) setCar1(valid[0]);
        if (valid[1]) setCar2(valid[1]);
        if (valid[2]) {
          setShowThird(true);
          setCar3(valid[2]);
        } else if (presetLabel) {
          setShowThird(false);
          setCar3({ brand: null, model: null, trim: null });
        }
      } catch {
        showToast('Karşılaştırma araçları yüklenirken bir hata oluştu.', 'error');
      } finally {
        if (presetLabel) setLoadingPreset(null);
      }
    },
    [brands, showToast]
  );

  // Hydrate from URL query parameters (?models=a/b,c/d or ?a=...&b=...)
  useEffect(() => {
    const rawModels = searchParams.get('models');
    const fallback = [searchParams.get('a'), searchParams.get('b'), searchParams.get('c')]
      .filter(Boolean)
      .join(',');
    const param = (rawModels || fallback).trim();
    if (!param || brands.length === 0 || hydratedRef.current === param) return;
    hydratedRef.current = param;
    hasHydratedOnceRef.current = true;
    void loadPairs(
      param
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    );
  }, [searchParams, brands, loadPairs]);

  // Sync live selections back into URL bar seamlessly
  const modelsQueryString = useMemo(() => {
    const slots = showThird ? [car1, car2, car3] : [car1, car2];
    return slots
      .filter((c) => c.brand && c.model)
      .map((c) => `${c.brand!.slug}/${c.model!.slug}`)
      .join(',');
  }, [car1, car2, car3, showThird]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!modelsQueryString && !hasHydratedOnceRef.current) return;
    hasHydratedOnceRef.current = true;
    const nextUrl = modelsQueryString
      ? `${window.location.pathname}?models=${encodeURIComponent(modelsQueryString)}`
      : window.location.pathname;
    window.history.replaceState(window.history.state, '', nextUrl);
  }, [modelsQueryString]);

  const activeCars = useMemo(() => {
    const raw = (showThird ? [car1, car2, car3] : [car1, car2])
      .map((car, i) => ({
        slotIndex: (i + 1) as 1 | 2 | 3,
        car,
        price: effectivePriceOf(car),
      }))
      .filter((x) => x.car.trim && x.price);

    return raw.map((item) => {
      const price = item.price!;
      const tax = calculateTurkeyTaxBreakdown({
        grossPrice: price,
        fuel: item.car.trim!.fuel,
        engine: item.car.trim!.engine,
        trimName: item.car.trim!.name,
        brandSlug: item.car.brand?.slug,
        modelSlug: item.car.model?.slug,
      });
      const tco = calculateTco({
        grossPrice: price,
        fuel: item.car.trim!.fuel,
        engine: item.car.trim!.engine,
        trimName: item.car.trim!.name,
        annualKm: 15_000,
        years: 3,
        customConsumption: item.car.trim!.fuelConsumption ?? undefined,
      });
      return { ...item, tax, tco };
    });
  }, [car1, car2, car3, showThird]);

  const canCompare = activeCars.length >= 2;

  const findUniqueWinner = useCallback(
    (getter: (c: (typeof activeCars)[number]) => number | null, mode: 'min' | 'max'): number => {
      const valid = activeCars
        .map((c) => ({ slot: c.slotIndex, val: getter(c) }))
        .filter((x): x is { slot: 1 | 2 | 3; val: number } => typeof x.val === 'number' && x.val > 0);
      if (valid.length < 2) return 0;
      const target =
        mode === 'min'
          ? Math.min(...valid.map((v) => v.val))
          : Math.max(...valid.map((v) => v.val));
      const winners = valid.filter((v) => v.val === target);
      return winners.length === 1 ? winners[0].slot : 0;
    },
    [activeCars]
  );

  const comparisonGroups = useMemo(() => {
    if (!canCompare) return [];
    const hasRange = activeCars.some((c) => (c.car.trim?.wltpRangeKm ?? 0) > 0);

    const groups: Array<{
      title: string;
      rows: Array<{
        key: string;
        label: string;
        winSlot: number;
        winBadge: string;
        vals: string[];
      }>;
    }> = [
      {
        title: 'Fiyat & 2026 Vergi Yapısı',
        rows: [
          {
            key: 'price',
            label: 'Anahtar Teslim Fiyat',
            winSlot: findUniqueWinner((c) => c.price, 'min'),
            winBadge: 'En Uygun',
            vals: activeCars.map((c) => (c.price ? money(c.price) : '—')),
          },
          {
            key: 'tax',
            label: 'Vergisiz Matrah & ÖTV Oranı',
            winSlot: findUniqueWinner((c) => c.tax.taxSharePct, 'min'),
            winBadge: 'Düşük Vergi',
            vals: activeCars.map(
              (c) =>
                `${money(c.tax.basePrice)} · %${Math.round(c.tax.otvRate * 100)} ÖTV (%${c.tax.taxSharePct.toFixed(0)} vergi)`
            ),
          },
          {
            key: 'otvExempt',
            label: '2026 Engelli ÖTV Muafiyeti',
            winSlot:
              activeCars.filter((c) => c.tax.otvExemptEligible).length === 1
                ? activeCars.find((c) => c.tax.otvExemptEligible)!.slotIndex
                : 0,
            winBadge: 'Muafiyete Uygun',
            vals: activeCars.map((c) =>
              c.tax.otvExemptEligible && c.tax.otvExemptEstimatedPrice
                ? `Uygun (~${money(c.tax.otvExemptEstimatedPrice)})`
                : c.tax.isLocalContentEligible
                  ? 'Limit üstü'
                  : 'İthal / kapsam dışı'
            ),
          },
        ],
      },
      {
        title: 'Performans, Gövde & Teknik',
        rows: [
          {
            key: 'body',
            label: 'Segment & Gövde',
            winSlot: 0,
            winBadge: '',
            vals: activeCars.map((c) => {
              const bt = c.car.trim?.bodyType ?? c.car.model?.bodyType;
              const seg = c.car.trim?.segment;
              const cat = c.car.trim?.vehicleCategory ?? c.car.model?.vehicleCategory;
              const lbl = bt ? BODY_TYPE_LABELS[bt as keyof typeof BODY_TYPE_LABELS] ?? bt : '—';
              const full = seg ? `${seg} (${lbl})` : lbl;
              return cat === 'Ticari' ? `${full} · Ticari` : full;
            }),
          },
          {
            key: 'power',
            label: 'Motor Gücü & Tork',
            winSlot: findUniqueWinner((c) => c.car.trim?.powerHp ?? null, 'max'),
            winBadge: 'En Güçlü',
            vals: activeCars.map((c) => {
              const hp = c.car.trim?.powerHp;
              const nm = c.car.trim?.torqueNm;
              if (!hp && !nm) return '—';
              return [hp ? `${hp} BG` : null, nm ? `${nm} Nm` : null].filter(Boolean).join(' · ');
            }),
          },
          {
            key: 'tlPerHp',
            label: 'Güç / Fiyat Oranı',
            winSlot: findUniqueWinner(
              (c) => (c.price && c.car.trim?.powerHp ? Math.round(c.price / c.car.trim.powerHp) : null),
              'min'
            ),
            winBadge: 'En Verimli',
            vals: activeCars.map((c) =>
              c.price && c.car.trim?.powerHp
                ? `${money(Math.round(c.price / c.car.trim.powerHp))} / BG`
                : '—'
            ),
          },
          ...(hasRange
            ? [
                {
                  key: 'range',
                  label: 'WLTP Menzil & Batarya',
                  winSlot: findUniqueWinner((c) => c.car.trim?.wltpRangeKm ?? null, 'max'),
                  winBadge: 'Uzun Menzil',
                  vals: activeCars.map((c) => {
                    const r = c.car.trim?.wltpRangeKm;
                    if (!r) return '—';
                    const bat = c.car.trim?.batteryKwh ? ` · ${c.car.trim.batteryKwh} kWh` : '';
                    return `${r} km${bat}`;
                  }),
                },
                {
                  key: 'charging',
                  label: 'DC (%10–80) & AC Şarj',
                  winSlot: findUniqueWinner((c) => c.car.trim?.dcChargeKw ?? null, 'max'),
                  winBadge: 'Hızlı Şarj',
                  vals: activeCars.map((c) => {
                    const dc = c.car.trim?.dcChargeKw;
                    const dcMin = c.car.trim?.dcChargeTimeMin;
                    const ac = c.car.trim?.acChargeKw;
                    if (!dc && !ac) return '—';
                    const dcStr = dc ? `${dc} kW DC${dcMin ? ` (~${dcMin} dk)` : ''}` : null;
                    const acStr = ac ? `${ac} kW AC` : null;
                    return [dcStr, acStr].filter(Boolean).join(' · ');
                  }),
                },
              ]
            : []),
          {
            key: 'accel',
            label: '0–100 km/s & Azami Hız',
            winSlot: findUniqueWinner((c) => c.car.trim?.acceleration0to100 ?? null, 'min'),
            winBadge: 'En Hızlı',
            vals: activeCars.map((c) => {
              const acc = c.car.trim?.acceleration0to100;
              const top = c.car.trim?.topSpeedKmh;
              if (!acc && !top) return '—';
              return [acc ? `${acc} sn` : null, top ? `${top} km/s` : null].filter(Boolean).join(' · ');
            }),
          },
          {
            key: 'trunk',
            label: 'Bagaj / Yük Hacmi',
            winSlot: findUniqueWinner(
              (c) => c.car.trim?.trunkVolumeL ?? c.car.model?.trunkVolumeL ?? null,
              'max'
            ),
            winBadge: 'En Geniş',
            vals: activeCars.map((c) => {
              const v = c.car.trim?.trunkVolumeL ?? c.car.model?.trunkVolumeL;
              return v ? `${v.toLocaleString('tr-TR')} L` : '—';
            }),
          },
          {
            key: 'dimensions',
            label: 'Boyutlar & Koltuk',
            winSlot: findUniqueWinner((c) => c.car.trim?.wheelbaseMm ?? null, 'max'),
            winBadge: 'Geniş Aks',
            vals: activeCars.map((c) => {
              const l = c.car.trim?.lengthMm;
              const w = c.car.trim?.widthMm;
              const wb = c.car.trim?.wheelbaseMm;
              const s = c.car.trim?.seats;
              if (!l && !wb && !s) return '—';
              const dim = l && w ? `${l}×${w} mm` : null;
              const wbStr = wb ? `Aks ${wb} mm` : null;
              const sStr = s ? `${s} koltuk` : null;
              return [dim, wbStr, sStr].filter(Boolean).join(' · ');
            }),
          },
          {
            key: 'drivetrain',
            label: 'Yakıt / Çekiş / Şanzıman',
            winSlot: 0,
            winBadge: '',
            vals: activeCars.map((c) => {
              const f = c.car.trim?.fuel === 'Hybrid' ? 'Hibrit' : c.car.trim?.fuel;
              const gb = c.car.trim?.gearboxLabel || c.car.trim?.gear;
              const dt = c.car.trim?.drivetrain;
              return [f, gb, dt].filter(Boolean).join(' · ') || '—';
            }),
          },
          {
            key: 'safety',
            label: 'Euro NCAP & Garanti',
            winSlot: findUniqueWinner((c) => c.car.trim?.euroNcapStars ?? null, 'max'),
            winBadge: 'Güvenlik Lideri',
            vals: activeCars.map((c) => {
              const ncap = c.car.trim?.euroNcapStars;
              const wy = c.car.trim?.warrantyYears;
              const wk = c.car.trim?.warrantyKm;
              const bw = c.car.trim?.batteryWarrantyYears;
              const ncapStr = ncap ? `${ncap}★ Euro NCAP` : 'Ticari Standart';
              const warStr = wy
                ? wk && wk > 0
                  ? `${wy} yıl/${Math.round(wk / 1000)}K km`
                  : `${wy} yıl sınırsız`
                : null;
              const batStr = bw ? `Pil ${bw} yıl` : null;
              return [ncapStr, warStr, batStr].filter(Boolean).join(' · ');
            }),
          },
          {
            key: 'cost100km',
            label: 'Tüketim (100 km)',
            winSlot: findUniqueWinner((c) => {
              const fc = c.car.trim?.fuelConsumption;
              if (!fc) return null;
              const f = c.car.trim?.fuel;
              const unit =
                f === 'Elektrik'
                  ? DEFAULT_ENERGY_PRICES_2026.homeKwh
                  : f === 'Dizel'
                    ? DEFAULT_ENERGY_PRICES_2026.dizelPerLiter
                    : DEFAULT_ENERGY_PRICES_2026.benzinPerLiter;
              return Math.round(fc * unit);
            }, 'min'),
            winBadge: 'Düşük Tüketim',
            vals: activeCars.map((c) => {
              const fc = c.car.trim?.fuelConsumption;
              if (!fc) return '—';
              const f = c.car.trim?.fuel;
              const isEv = f === 'Elektrik';
              const unit = isEv
                ? DEFAULT_ENERGY_PRICES_2026.homeKwh
                : f === 'Dizel'
                  ? DEFAULT_ENERGY_PRICES_2026.dizelPerLiter
                  : DEFAULT_ENERGY_PRICES_2026.benzinPerLiter;
              const tl = Math.round(fc * unit);
              return `${fc.toString().replace('.', ',')} ${isEv ? 'kWh' : 'L'} (~${money(tl)})`;
            }),
          },
        ],
      },
      {
        title: '3 Yıllık İşletme & Sahip Olma (15.000 km / yıl)',
        rows: [
          {
            key: 'mtv',
            label: '2026 Yıllık MTV',
            winSlot: findUniqueWinner((c) => c.tco.annualMtv, 'min'),
            winBadge: 'Düşük MTV',
            vals: activeCars.map(
              (c) => `${money(c.tco.annualMtv)}${c.tco.isElectricDiscounted ? ' (%25 EV)' : ''}`
            ),
          },
          {
            key: 'perKm',
            label: 'Yakıt / Şarj (₺ / km)',
            winSlot: findUniqueWinner((c) => c.tco.costPerKm, 'min'),
            winBadge: 'Ekonomik',
            vals: activeCars.map((c) => `${c.tco.costPerKm.toFixed(2).replace('.', ',')} ₺ / km`),
          },
          {
            key: 'annualRun',
            label: 'Yıllık İşletme Maliyeti',
            winSlot: findUniqueWinner((c) => c.tco.annualRunningCost, 'min'),
            winBadge: 'Düşük Gider',
            vals: activeCars.map((c) => `${money(c.tco.annualRunningCost)} / yıl`),
          },
          {
            key: 'tco3',
            label: '3 Yıllık Toplam Maliyet (TCO)',
            winSlot: findUniqueWinner((c) => c.tco.totalOwnershipCost, 'min'),
            winBadge: 'TCO Lideri',
            vals: activeCars.map((c) => money(c.tco.totalOwnershipCost)),
          },
          {
            key: 'updated',
            label: 'Son Liste Güncellemesi',
            winSlot: 0,
            winBadge: '',
            vals: activeCars.map((c) => parseDate(c.car.trim?.prices?.[0]?.date)),
          },
        ],
      },
    ];

    if (!diffOnly) return groups;
    return groups
      .map((g) => ({
        ...g,
        rows: g.rows.filter((r) => new Set(r.vals).size > 1),
      }))
      .filter((g) => g.rows.length > 0);
  }, [activeCars, canCompare, diffOnly, findUniqueWinner]);

  // Real category win scorecard
  const scorecard = useMemo(() => {
    if (!canCompare) return [];
    const allRows = comparisonGroups.flatMap((g) => g.rows);
    return activeCars.map((c) => {
      const won = allRows.filter((r) => r.winSlot === c.slotIndex);
      return {
        slotIndex: c.slotIndex,
        name: `${c.car.brand?.name} ${c.car.model?.name}`,
        trim: c.car.trim?.name ?? '',
        wins: won.length,
        badges: won.map((w) => w.winBadge).filter(Boolean),
      };
    });
  }, [activeCars, canCompare, comparisonGroups]);

  const priceSpread = useMemo(() => {
    if (!canCompare) return null;
    const prices = activeCars.map((c) => c.price!);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const tcos = activeCars.map((c) => c.tco.totalOwnershipCost);
    return {
      priceDiff: max - min,
      priceDiffPct: min > 0 ? (((max - min) / min) * 100).toFixed(1) : '0.0',
      tcoDiff: Math.max(...tcos) - Math.min(...tcos),
      cheapest: activeCars.find((c) => c.price === min)!,
      lowestTco: activeCars.find((c) => c.tco.totalOwnershipCost === Math.min(...tcos))!,
    };
  }, [activeCars, canCompare]);

  const setFavSlot = async (fav: FavoriteItem, slot: 1 | 2 | 3) => {
    const pair = `${fav.model.brand.slug}/${fav.model.slug}`;
    setFavLoadId(`${fav.id}-${slot}`);
    try {
      const brand = brands.find((b) => b.slug === fav.model.brand.slug) ?? {
        id: fav.model.brand.slug,
        name: fav.model.brand.name,
        slug: fav.model.brand.slug,
      };
      const ms: Model[] = await fetch(`/api/models/${brand.slug}`)
        .then((r) => r.json())
        .then((d) => (Array.isArray(d) ? d : []));
      const model = ms.find((x) => x.slug === fav.model.slug) ?? ms[0];
      if (!model) return;
      const ts: Trim[] = await fetch(
        `/api/trims/${model.slug}?brand=${encodeURIComponent(brand.slug)}`
      )
        .then((r) => r.json())
        .then((d) => (Array.isArray(d?.trims) ? d.trims : []));
      const selection = { brand, model, trim: pickCheapestTrim(ts) };
      if (slot === 1) setCar1(selection);
      else if (slot === 2) setCar2(selection);
      else {
        setShowThird(true);
        setCar3(selection);
      }
      showToast(`${fav.model.brand.name} ${fav.model.name} Araç ${slot} slotuna yüklendi.`, 'success');
      void pair;
    } finally {
      setFavLoadId(null);
    }
  };

  const handleSwap = () => {
    const tmp = car1;
    setCar1(car2);
    setCar2(tmp);
  };

  const handleReset = () => {
    setCar1({ brand: null, model: null, trim: null });
    setCar2({ brand: null, model: null, trim: null });
    setCar3({ brand: null, model: null, trim: null });
    setShowThird(false);
    setDiffOnly(false);
  };

  const copyShareUrl = async () => {
    if (!modelsQueryString) return;
    try {
      const url = `${window.location.origin}/karsilastir?models=${encodeURIComponent(modelsQueryString)}`;
      await navigator.clipboard.writeText(url);
      setCopiedKey('link');
      setTimeout(() => setCopiedKey(null), 2000);
      showToast('Karşılaştırma linki kopyalandı.', 'success');
    } catch {
      showToast('Link kopyalanamadı.', 'error');
    }
  };

  const copySummaryText = async () => {
    if (!canCompare || !priceSpread) return;
    const lines = activeCars.map(
      (c) =>
        `- ${c.car.brand?.name} ${c.car.model?.name} (${c.car.trim?.name}): ${money(c.price!)} | 3Y TCO: ${money(c.tco.totalOwnershipCost)}`
    );
    const summary = `FiyatVer Karşılaştırma\n${lines.join('\n')}\nFiyat farkı: ${money(priceSpread.priceDiff)} (%${priceSpread.priceDiffPct})`;
    try {
      await navigator.clipboard.writeText(summary);
      setCopiedKey('text');
      setTimeout(() => setCopiedKey(null), 2000);
      showToast('Karşılaştırma özeti kopyalandı.', 'success');
    } catch {
      showToast('Kopyalama başarısız.', 'error');
    }
  };

  return (
    <main className="cmp-page">
      <div className="cmp-shell">
        {/* ── 1. EDITORIAL MASTHEAD ── */}
        <header className="cmp-masthead">
          <div className="cmp-masthead__bar">
            <nav className="cmp-crumbs" aria-label="Sayfa konumu">
              <Link href="/">Ana Sayfa</Link>
              <span aria-hidden="true">/</span>
              <span>Karşılaştırma Masası</span>
            </nav>
            <div className="cmp-toolbar-acts">
              <button
                type="button"
                className="cmp-btn cmp-btn--ghost"
                onClick={handleSwap}
                disabled={!car1.brand && !car2.brand}
              >
                <ArrowLeftRight size={14} />
                <span>1 ↔ 2 Değiştir</span>
              </button>
              {!showThird && (
                <button
                  type="button"
                  className="cmp-btn cmp-btn--ghost"
                  onClick={() => setShowThird(true)}
                >
                  <Plus size={14} />
                  <span>3. Araç Ekle</span>
                </button>
              )}
              <button
                type="button"
                className="cmp-btn cmp-btn--ghost"
                onClick={copyShareUrl}
                disabled={!modelsQueryString}
              >
                {copiedKey === 'link' ? <Check size={14} /> : <Link2 size={14} />}
                <span>{copiedKey === 'link' ? 'Kopyalandı' : 'Linki Paylaş'}</span>
              </button>
              <button
                type="button"
                className="cmp-btn cmp-btn--primary"
                onClick={copySummaryText}
                disabled={!canCompare}
              >
                {copiedKey === 'text' ? <Check size={14} /> : <Copy size={14} />}
                <span>{copiedKey === 'text' ? 'Kopyalandı' : 'Özeti Kopyala'}</span>
              </button>
              {(car1.brand || car2.brand || car3.brand) && (
                <button type="button" className="cmp-btn cmp-btn--ghost" onClick={handleReset}>
                  <RefreshCw size={14} />
                  <span>Sıfırla</span>
                </button>
              )}
            </div>
          </div>

          <div className="cmp-masthead__main">
            <h1 className="cmp-title">Yan Yana Araç &amp; Maliyet Karşılaştırma</h1>
            <p className="cmp-sub">
              En fazla 3 sıfır kilometre aracı anahtar teslim fiyat, 2026 ÖTV/KDV vergi yükü,
              teknik veriler ve 3 yıllık işletme maliyetiyle (TCO) ölçün.
            </p>
          </div>

          {/* Quick Matchup Presets */}
          <div className="cmp-presets">
            <span className="cmp-presets__lbl">Hızlı eşleştirmeler:</span>
            {POPULAR_MATCHUPS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                className="cmp-preset-btn"
                disabled={brands.length === 0 || Boolean(loadingPreset)}
                onClick={() => void loadPairs(preset.pairs, preset.label)}
              >
                {loadingPreset === preset.label ? (
                  <Loader2 size={12} className="cmp-spin" />
                ) : null}
                <span>{preset.label}</span>
              </button>
            ))}
          </div>
        </header>

        {/* ── 2. DUAL-MODE GARAGE QUICK-PICK BAR ── */}
        {favorites.length > 0 && (
          <section className="cmp-favbar" aria-label="Garajınızdan hızlı ekle">
            <div className="cmp-favbar__head">
              <Heart size={14} />
              <span>
                Garajınızdan tek tıkla ekleyin ({favorites.length} kayıtlı araç)
              </span>
            </div>
            <div className="cmp-favbar__list">
              {favorites.slice(0, 8).map((fav) => (
                <div key={fav.id} className="cmp-favchip">
                  <span className="cmp-favchip__name">
                    {fav.model.brand.name} {fav.model.name}
                  </span>
                  <div className="cmp-favchip__btns">
                    {([1, 2, ...(showThird ? [3] : [])] as Array<1 | 2 | 3>).map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => void setFavSlot(fav, slot)}
                        disabled={favLoadId === `${fav.id}-${slot}`}
                        title={`Araç ${slot} olarak yükle`}
                      >
                        {slot}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ── 3. SHOWROOM SELECTOR SLOTS ── */}
        <section className={`cmp-slots${showThird ? ' is-three' : ''}`}>
          <VehicleSlot
            idx={1}
            brands={brands}
            sel={car1}
            models={m1}
            trims={t1}
            trimsLoading={t1Loading}
            onBrand={(b) => setCar1({ brand: b, model: null, trim: null })}
            onModel={(m) => setCar1((v) => ({ ...v, model: m, trim: null }))}
            onTrim={(t) => setCar1((v) => ({ ...v, trim: t }))}
            onClear={() => setCar1({ brand: null, model: null, trim: null })}
          />
          <VehicleSlot
            idx={2}
            brands={brands}
            sel={car2}
            models={m2}
            trims={t2}
            trimsLoading={t2Loading}
            onBrand={(b) => setCar2({ brand: b, model: null, trim: null })}
            onModel={(m) => setCar2((v) => ({ ...v, model: m, trim: null }))}
            onTrim={(t) => setCar2((v) => ({ ...v, trim: t }))}
            onClear={() => setCar2({ brand: null, model: null, trim: null })}
          />
          {showThird && (
            <VehicleSlot
              idx={3}
              brands={brands}
              sel={car3}
              models={m3}
              trims={t3}
              trimsLoading={t3Loading}
              onBrand={(b) => setCar3({ brand: b, model: null, trim: null })}
              onModel={(m) => setCar3((v) => ({ ...v, model: m, trim: null }))}
              onTrim={(t) => setCar3((v) => ({ ...v, trim: t }))}
              onClear={() => setCar3({ brand: null, model: null, trim: null })}
              onRemoveSlot={() => {
                setShowThird(false);
                setCar3({ brand: null, model: null, trim: null });
              }}
            />
          )}
        </section>

        {/* ── 4. SCORECARD + COMPARISON MATRIX ── */}
        {canCompare && priceSpread ? (
          <>
            <section className="cmp-verdict" aria-label="Karşılaştırma özeti ve karnesi">
              <div className="cmp-verdict__ledger">
                <div className="cmp-vcell">
                  <span className="cmp-vcell__lbl">Liste Fiyat Farkı</span>
                  <strong>{money(priceSpread.priceDiff)}</strong>
                  <span>
                    En uygun: {priceSpread.cheapest.car.brand?.name}{' '}
                    {priceSpread.cheapest.car.model?.name} (%+{priceSpread.priceDiffPct} makas)
                  </span>
                </div>
                <div className="cmp-vcell">
                  <span className="cmp-vcell__lbl">3 Yıllık TCO Farkı (15.000 km/yıl)</span>
                  <strong className="cmp-ink-ok">{money(priceSpread.tcoDiff)}</strong>
                  <span>
                    TCO lideri: {priceSpread.lowestTco.car.brand?.name}{' '}
                    {priceSpread.lowestTco.car.model?.name}
                  </span>
                </div>
                <div className="cmp-vcell cmp-vcell--cta">
                  <span className="cmp-vcell__lbl">Detaylı Kilometre &amp; Enerji Simülasyonu</span>
                  <Link
                    href={`/maliyet?models=${encodeURIComponent(modelsQueryString)}`}
                    className="cmp-btn cmp-btn--primary"
                  >
                    <span>MTV &amp; TCO Hesaplayıcıda Aç</span>
                    <ArrowUpRight size={14} />
                  </Link>
                </div>
              </div>

              <div className={`cmp-scorecard${activeCars.length === 3 ? ' is-three' : ''}`}>
                {scorecard.map((sc) => (
                  <div key={sc.slotIndex} className="cmp-score-item">
                    <div className="cmp-score-item__top">
                      <span className="cmp-slot__num">0{sc.slotIndex}</span>
                      <strong>{sc.name}</strong>
                      <span className="cmp-score-count">
                        <Trophy size={13} /> {sc.wins} kategori lideri
                      </span>
                    </div>
                    <div className="cmp-score-badges">
                      {sc.badges.length > 0 ? (
                        sc.badges.map((b) => (
                          <span key={b} className="cmp-win-tag">
                            {b}
                          </span>
                        ))
                      ) : (
                        <span className="cmp-muted-sm">Kategorilerde eşit veya ikinci sırada</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="cmp-matrix-sec" aria-label="Teknik ve maliyet karşılaştırma tablosu">
              <div className="cmp-matrix-head">
                <h2>Detaylı Karşılaştırma Tablosu</h2>
                <button
                  type="button"
                  className={`cmp-diff-btn${diffOnly ? ' is-on' : ''}`}
                  onClick={() => setDiffOnly((v) => !v)}
                  aria-pressed={diffOnly}
                >
                  {diffOnly ? 'Tüm satırları göster' : 'Yalnızca farklı olanlar'}
                </button>
              </div>

              <div className="cmp-table-wrap">
                <table className="cmp-table">
                  <thead>
                    <tr>
                      <th className="cmp-th-label">Kriter</th>
                      {activeCars.map((c) => (
                        <th key={c.slotIndex}>
                          <div className="cmp-th-car">
                            <span className="cmp-brand-ico">
                              <BrandLogo
                                name={c.car.brand!.name}
                                slug={c.car.brand!.slug}
                              />
                            </span>
                            <div>
                              <strong>
                                {c.car.brand!.name} {c.car.model!.name}
                              </strong>
                              <span>{c.car.trim!.name}</span>
                            </div>
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {comparisonGroups.map((group) => (
                      <Fragment key={`grp-${group.title}`}>
                        <tr className="cmp-group-row">
                          <td colSpan={activeCars.length + 1}>{group.title}</td>
                        </tr>
                        {group.rows.map((row) => (
                          <tr key={row.key}>
                            <td className="cmp-td-label">{row.label}</td>
                            {row.vals.map((val, idx) => {
                              const slot = activeCars[idx].slotIndex;
                              const isWin = row.winSlot === slot;
                              return (
                                <td key={slot} className={isWin ? 'is-win' : ''}>
                                  <span className="cmp-td-val">{val}</span>
                                  {isWin && row.winBadge && (
                                    <span className="cmp-td-badge">{row.winBadge}</span>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Highlights Diff Grid */}
            {activeCars.some((c) => (c.car.trim?.highlights?.length ?? 0) > 0) && (
              <section className="cmp-matrix-sec" aria-label="Paket donanım ve teknoloji öne çıkanları">
                <div className="cmp-matrix-head">
                  <h2>Donanım &amp; Teknoloji Öne Çıkanları</h2>
                  <span className="cmp-muted-sm">Seçili paketlerde öne çıkan standart ekipmanlar</span>
                </div>
                <div className={`cmp-hl-grid${activeCars.length === 3 ? ' is-three' : ''}`}>
                  {activeCars.map((c) => {
                    const hlList = c.car.trim?.highlights ?? [];
                    const otherHls = new Set(
                      activeCars
                        .filter((o) => o.slotIndex !== c.slotIndex)
                        .flatMap((o) => (o.car.trim?.highlights ?? []).map((s) => s.toLowerCase()))
                    );
                    return (
                      <div key={c.slotIndex} className="cmp-hl-card">
                        <div className="cmp-hl-card__head">
                          <span className="cmp-slot__num">0{c.slotIndex}</span>
                          <div>
                            <strong>
                              {c.car.brand?.name} {c.car.model?.name}
                            </strong>
                            <span>{c.car.trim?.name}</span>
                          </div>
                        </div>
                        {hlList.length > 0 ? (
                          <ul className="cmp-hl-list">
                            {hlList.map((hl) => {
                              const isUnique = !otherHls.has(hl.toLowerCase());
                              return (
                                <li key={hl}>
                                  <Check size={13} />
                                  <span>{hl}</span>
                                  {isUnique && <em className="cmp-hl-uniq">Öne Çıkan</em>}
                                </li>
                              );
                            })}
                          </ul>
                        ) : (
                          <p className="cmp-muted-sm">Bu paket için standart donanım verisi yok.</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </>
        ) : (
          <div className="cmp-empty">
            Karşılaştırma tablosu, 2026 ÖTV/KDV analizi ve 3 yıllık TCO karnesi için yukarıdan en
            az <strong>2 araç</strong> seçin veya hazır eşleştirmelerden birine tıklayın.
          </div>
        )}
      </div>

      <style jsx global>{`
        .cmp-page {
          --cmp-panel: var(--bg-card);
          --cmp-soft: var(--bg-glass);
          --cmp-hover: var(--bg-glass-strong);
          --cmp-rule: var(--border-subtle);
          --cmp-rule-strong: var(--border-highlight);
          --cmp-ink: var(--fg-primary);
          --cmp-ink-2: var(--fg-secondary);
          --cmp-muted: var(--fg-muted);
          --cmp-ok: var(--accent-success);
          --cmp-btn-bg: #f5f5f5;
          --cmp-btn-fg: #0a0a0a;

          min-height: 100vh;
          padding: 7.25rem 1.5rem 5.5rem;
          color: var(--cmp-ink);
          font-variant-numeric: tabular-nums;
          overflow-x: clip;
        }

        [data-theme='light'] .cmp-page {
          --cmp-btn-bg: #141412;
          --cmp-btn-fg: #ffffff;
        }

        .cmp-shell {
          max-width: 1240px;
          margin: 0 auto;
          display: flex;
          flex-direction: column;
          gap: 28px;
        }

        .cmp-masthead {
          border-bottom: 1px solid var(--cmp-rule-strong);
          padding-bottom: 24px;
          display: flex;
          flex-direction: column;
          gap: 18px;
        }

        .cmp-masthead__bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          flex-wrap: wrap;
          padding-bottom: 14px;
          border-bottom: 1px solid var(--cmp-rule);
        }

        .cmp-crumbs {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 0.78rem;
          color: var(--cmp-muted);
        }

        .cmp-crumbs a {
          color: var(--cmp-ink-2);
          text-decoration: none;
        }

        .cmp-toolbar-acts {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }

        .cmp-title {
          margin: 0;
          font-family: var(--font-display);
          font-style: normal;
          font-size: clamp(1.9rem, 3.6vw, 2.85rem);
          font-weight: 800;
          line-height: 1.08;
          letter-spacing: -0.03em;
        }

        .cmp-sub {
          margin: 8px 0 0;
          font-size: 0.94rem;
          color: var(--cmp-ink-2);
          max-width: 64ch;
          line-height: 1.55;
        }

        .cmp-presets {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }

        .cmp-presets__lbl {
          font-family: var(--font-mono);
          font-size: 0.72rem;
          text-transform: uppercase;
          letter-spacing: 0.04em;
          color: var(--cmp-muted);
        }

        .cmp-preset-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 6px 12px;
          border-radius: 99px;
          border: 1px solid var(--cmp-rule-strong);
          background: var(--cmp-soft);
          color: var(--cmp-ink-2);
          font-size: 0.78rem;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
          transition: color 0.15s, border-color 0.15s, background-color 0.15s;
        }

        .cmp-preset-btn:hover:not(:disabled) {
          color: var(--cmp-ink);
          border-color: var(--cmp-ok);
          background: var(--cmp-hover);
        }

        .cmp-spin {
          animation: cmpSpin 0.8s linear infinite;
        }

        @keyframes cmpSpin {
          to {
            transform: rotate(360deg);
          }
        }

        .cmp-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          height: 36px;
          padding: 0 14px;
          border-radius: 99px;
          font-size: 0.8rem;
          font-weight: 600;
          text-decoration: none;
          cursor: pointer;
          white-space: nowrap;
          transition: opacity 0.15s, background-color 0.15s;
        }

        .cmp-btn:disabled {
          opacity: 0.45;
          cursor: not-allowed;
        }

        .cmp-btn--primary {
          background: var(--cmp-btn-bg);
          color: var(--cmp-btn-fg);
          border: 1px solid transparent;
        }

        .cmp-btn--ghost {
          background: transparent;
          color: var(--cmp-ink);
          border: 1px solid var(--cmp-rule-strong);
        }

        .cmp-btn--ghost:hover:not(:disabled) {
          background: var(--cmp-hover);
        }

        .cmp-favbar {
          padding: 14px 18px;
          border: 1px solid var(--cmp-rule-strong);
          border-radius: 14px;
          background: var(--cmp-soft);
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .cmp-favbar__head {
          display: flex;
          align-items: center;
          gap: 7px;
          font-size: 0.8rem;
          font-weight: 700;
          color: var(--cmp-ink-2);
        }

        .cmp-favbar__list {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }

        .cmp-favchip {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 5px 6px 5px 12px;
          border-radius: 99px;
          border: 1px solid var(--cmp-rule-strong);
          background: var(--cmp-panel);
          font-size: 0.78rem;
        }

        .cmp-favchip__name {
          font-weight: 600;
          color: var(--cmp-ink);
        }

        .cmp-favchip__btns {
          display: flex;
          gap: 3px;
        }

        .cmp-favchip__btns button {
          width: 22px;
          height: 22px;
          border-radius: 50%;
          border: 1px solid var(--cmp-rule-strong);
          background: var(--cmp-soft);
          color: var(--cmp-ink);
          font-family: var(--font-mono);
          font-size: 0.7rem;
          font-weight: 700;
          cursor: pointer;
        }

        .cmp-favchip__btns button:hover {
          background: var(--cmp-ok);
          border-color: var(--cmp-ok);
          color: #ffffff;
        }

        .cmp-slots {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 18px;
        }

        .cmp-slots.is-three {
          grid-template-columns: repeat(3, minmax(0, 1fr));
        }

        .cmp-slot {
          border: 1px solid var(--cmp-rule-strong);
          border-radius: 18px;
          background: var(--cmp-panel);
          padding: 18px 20px;
          display: flex;
          flex-direction: column;
          gap: 14px;
        }

        .cmp-slot.is-ready {
          border-color: rgba(16, 185, 129, 0.4);
        }

        .cmp-slot__head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }

        .cmp-slot__head-l {
          display: flex;
          align-items: center;
          gap: 9px;
          min-width: 0;
        }

        .cmp-slot__head-l strong {
          font-size: 0.96rem;
          font-weight: 750;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .cmp-slot__num {
          font-family: var(--font-mono);
          font-size: 0.72rem;
          font-weight: 800;
          padding: 3px 7px;
          border-radius: 6px;
          background: var(--cmp-hover);
          color: var(--cmp-ink);
          flex-shrink: 0;
        }

        .cmp-slot__head-r {
          display: flex;
          align-items: center;
          gap: 5px;
        }

        .cmp-slot__ico-btn {
          width: 28px;
          height: 28px;
          border-radius: 8px;
          border: 1px solid var(--cmp-rule);
          background: transparent;
          color: var(--cmp-muted);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
        }

        .cmp-slot__ico-btn:hover {
          color: var(--cmp-ink);
          border-color: var(--cmp-rule-strong);
        }

        .cmp-slot__stage {
          position: relative;
          height: 170px;
          display: flex;
          align-items: center;
          justify-content: center;
          border-bottom: 1px solid var(--cmp-rule);
          padding-bottom: 8px;
        }

        .cmp-slot__placeholder {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
          color: var(--cmp-muted);
          font-size: 0.8rem;
        }

        .cmp-slot__fields {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .cmp-sel {
          position: relative;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .cmp-sel__lbl {
          font-family: var(--font-mono);
          font-size: 0.68rem;
          text-transform: uppercase;
          letter-spacing: 0.04em;
          color: var(--cmp-muted);
        }

        .cmp-sel__btn {
          width: 100%;
          height: 38px;
          padding: 0 12px;
          border-radius: 10px;
          border: 1px solid var(--cmp-rule-strong);
          background: var(--cmp-soft);
          color: var(--cmp-ink);
          font-size: 0.84rem;
          font-weight: 600;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          cursor: pointer;
          text-align: left;
        }

        .cmp-sel__btn:disabled {
          opacity: 0.45;
          cursor: not-allowed;
        }

        .cmp-sel__val {
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .cmp-sel__ico {
          flex-shrink: 0;
          color: var(--cmp-muted);
          transition: transform 0.15s;
        }

        .cmp-sel__ico.is-open {
          transform: rotate(180deg);
        }

        .cmp-sel__dd {
          position: absolute;
          top: calc(100% + 6px);
          left: 0;
          right: 0;
          z-index: 40;
          border-radius: 12px;
          border: 1px solid var(--cmp-rule-strong);
          background: var(--sr-dropdown-bg, var(--cmp-panel));
          box-shadow: var(--shadow-xl);
          padding: 6px;
        }

        .cmp-sel__search {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 6px 8px;
          border-bottom: 1px solid var(--cmp-rule);
          margin-bottom: 4px;
          color: var(--cmp-muted);
        }

        .cmp-sel__search input {
          border: none;
          outline: none;
          background: transparent;
          color: var(--cmp-ink);
          font-size: 0.82rem;
          width: 100%;
        }

        .cmp-sel__list {
          max-height: 220px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .cmp-sel__opt {
          width: 100%;
          padding: 8px 10px;
          border: none;
          border-radius: 8px;
          background: transparent;
          color: var(--cmp-ink-2);
          font-size: 0.82rem;
          font-weight: 500;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          cursor: pointer;
          text-align: left;
        }

        .cmp-sel__opt:hover,
        .cmp-sel__opt.is-on {
          background: var(--cmp-hover);
          color: var(--cmp-ink);
          font-weight: 700;
        }

        .cmp-sel__empty {
          padding: 12px;
          text-align: center;
          font-size: 0.8rem;
          color: var(--cmp-muted);
        }

        .cmp-slot__foot {
          padding-top: 10px;
          border-top: 1px solid var(--cmp-rule);
          display: flex;
          align-items: baseline;
          justify-content: space-between;
          gap: 8px;
        }

        .cmp-old {
          display: inline-block;
          margin-right: 6px;
          font-size: 0.78rem;
          color: var(--cmp-muted);
          text-decoration: line-through;
        }

        .cmp-slot__price {
          font-family: var(--font-display);
          font-size: 1.28rem;
          font-weight: 800;
          color: var(--cmp-ink);
        }

        .cmp-slot__detail {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          font-size: 0.8rem;
          font-weight: 600;
          color: var(--cmp-ink-2);
          text-decoration: none;
        }

        .cmp-slot__detail:hover {
          color: var(--cmp-ink);
        }

        /* ── Verdict & Scorecard ── */
        .cmp-verdict {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .cmp-verdict__ledger {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          border: 1px solid var(--cmp-rule-strong);
          border-radius: 16px;
          background: var(--cmp-soft);
          overflow: hidden;
        }

        .cmp-vcell {
          padding: 18px 20px;
          border-right: 1px solid var(--cmp-rule);
          display: flex;
          flex-direction: column;
          gap: 5px;
        }

        .cmp-vcell:last-child {
          border-right: none;
        }

        .cmp-vcell--cta {
          justify-content: center;
          align-items: flex-start;
        }

        .cmp-vcell__lbl {
          font-family: var(--font-mono);
          font-size: 0.7rem;
          text-transform: uppercase;
          letter-spacing: 0.04em;
          color: var(--cmp-muted);
        }

        .cmp-vcell strong {
          font-family: var(--font-display);
          font-size: 1.38rem;
          font-weight: 800;
        }

        .cmp-vcell span:last-child {
          font-size: 0.8rem;
          color: var(--cmp-ink-2);
        }

        .cmp-ink-ok {
          color: var(--cmp-ok);
        }

        .cmp-scorecard {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 14px;
        }

        .cmp-scorecard.is-three {
          grid-template-columns: repeat(3, minmax(0, 1fr));
        }

        .cmp-score-item {
          padding: 16px 18px;
          border: 1px solid var(--cmp-rule-strong);
          border-radius: 14px;
          background: var(--cmp-panel);
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .cmp-score-item__top {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }

        .cmp-score-item__top strong {
          font-size: 0.94rem;
          font-weight: 750;
        }

        .cmp-score-count {
          margin-left: auto;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          font-family: var(--font-mono);
          font-size: 0.74rem;
          font-weight: 700;
          color: var(--cmp-ok);
        }

        .cmp-score-badges {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
        }

        .cmp-win-tag {
          font-size: 0.72rem;
          font-weight: 650;
          padding: 3px 9px;
          border-radius: 99px;
          border: 1px solid rgba(16, 185, 129, 0.35);
          background: rgba(16, 185, 129, 0.08);
          color: var(--cmp-ok);
        }

        .cmp-muted-sm {
          font-size: 0.78rem;
          color: var(--cmp-muted);
        }

        /* ── Comparison Table ── */
        .cmp-matrix-sec {
          display: flex;
          flex-direction: column;
          gap: 14px;
        }

        .cmp-matrix-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          flex-wrap: wrap;
        }

        .cmp-matrix-head h2 {
          margin: 0;
          font-family: var(--font-display);
          font-size: 1.35rem;
          font-weight: 800;
          letter-spacing: -0.02em;
        }

        .cmp-diff-btn {
          padding: 7px 14px;
          border-radius: 99px;
          border: 1px solid var(--cmp-rule-strong);
          background: transparent;
          color: var(--cmp-ink-2);
          font-size: 0.8rem;
          font-weight: 600;
          cursor: pointer;
        }

        .cmp-diff-btn.is-on {
          background: var(--cmp-btn-bg);
          color: var(--cmp-btn-fg);
          border-color: transparent;
        }

        .cmp-table-wrap {
          width: 100%;
          overflow-x: auto;
          border-top: 1px solid var(--cmp-rule-strong);
          border-bottom: 1px solid var(--cmp-rule-strong);
        }

        .cmp-table {
          width: 100%;
          border-collapse: collapse;
          text-align: left;
          min-width: 640px;
        }

        .cmp-table th,
        .cmp-table td {
          padding: 13px 14px;
          border-bottom: 1px solid var(--cmp-rule);
          vertical-align: middle;
        }

        .cmp-table thead th {
          border-bottom: 1px solid var(--cmp-rule-strong);
        }

        .cmp-th-label {
          width: 240px;
          font-family: var(--font-mono);
          font-size: 0.72rem;
          text-transform: uppercase;
          letter-spacing: 0.04em;
          color: var(--cmp-muted);
        }

        .cmp-th-car {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .cmp-th-car strong {
          display: block;
          font-size: 0.92rem;
          font-weight: 750;
          color: var(--cmp-ink);
        }

        .cmp-th-car span {
          display: block;
          font-size: 0.74rem;
          font-weight: 500;
          color: var(--cmp-muted);
        }

        .cmp-brand-ico .card-icon {
          width: 28px;
          height: 20px;
          padding: 0;
          border: none;
          background: transparent;
          box-shadow: none;
        }

        .cmp-brand-ico .card-icon.brand-logo-box--wide {
          width: 38px;
          height: 18px;
        }

        .cmp-group-row td {
          padding: 10px 14px;
          background: var(--cmp-soft);
          font-family: var(--font-mono);
          font-size: 0.7rem;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          color: var(--cmp-muted);
        }

        .cmp-td-label {
          font-size: 0.84rem;
          font-weight: 600;
          color: var(--cmp-ink-2);
        }

        .cmp-td-val {
          font-size: 0.88rem;
          font-weight: 600;
          color: var(--cmp-ink);
        }

        .cmp-table td.is-win {
          background: rgba(16, 185, 129, 0.06);
        }

        .cmp-td-badge {
          display: inline-block;
          margin-left: 8px;
          font-family: var(--font-mono);
          font-size: 0.68rem;
          font-weight: 700;
          color: var(--cmp-ok);
        }

        .cmp-empty {
          padding: 36px 20px;
          border: 1px dashed var(--cmp-rule-strong);
          border-radius: 16px;
          text-align: center;
          font-size: 0.92rem;
          color: var(--cmp-ink-2);
        }

        .cmp-hl-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 14px;
        }

        .cmp-hl-grid.is-three {
          grid-template-columns: repeat(3, minmax(0, 1fr));
        }

        .cmp-hl-card {
          border: 1px solid var(--cmp-rule);
          border-radius: 14px;
          background: var(--cmp-panel);
          padding: 16px;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .cmp-hl-card__head {
          display: flex;
          align-items: center;
          gap: 10px;
          padding-bottom: 10px;
          border-bottom: 1px solid var(--cmp-rule);
        }

        .cmp-hl-card__head strong {
          display: block;
          font-size: 0.92rem;
          font-weight: 800;
          color: var(--cmp-ink);
        }

        .cmp-hl-card__head span {
          display: block;
          font-size: 0.76rem;
          color: var(--cmp-muted);
        }

        .cmp-hl-list {
          list-style: none;
          margin: 0;
          padding: 0;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .cmp-hl-list li {
          display: flex;
          align-items: flex-start;
          gap: 7px;
          font-size: 0.82rem;
          color: var(--cmp-ink-2);
          line-height: 1.4;
        }

        .cmp-hl-list li svg {
          flex-shrink: 0;
          color: var(--cmp-ok);
          margin-top: 2px;
        }

        .cmp-hl-uniq {
          margin-left: auto;
          font-style: normal;
          font-size: 0.68rem;
          font-weight: 700;
          padding: 1px 6px;
          border-radius: 99px;
          background: rgba(16, 185, 129, 0.12);
          color: var(--cmp-ok);
          white-space: nowrap;
        }

        @media (max-width: 960px) {
          .cmp-slots,
          .cmp-slots.is-three,
          .cmp-hl-grid,
          .cmp-hl-grid.is-three,
          .cmp-verdict__ledger,
          .cmp-scorecard,
          .cmp-scorecard.is-three {
            grid-template-columns: minmax(0, 1fr);
          }

          .cmp-vcell {
            border-right: none;
            border-bottom: 1px solid var(--cmp-rule);
          }

          .cmp-vcell:last-child {
            border-bottom: none;
          }
        }

        @media (max-width: 680px) {
          .cmp-page {
            padding: 6.25rem 1rem 4rem;
          }
        }
      `}</style>
    </main>
  );
}

export default function ComparePage() {
  return (
    <Suspense
      fallback={
        <main style={{ minHeight: '100vh', paddingTop: '8rem', textAlign: 'center' }}>
          Karşılaştırma masası yükleniyor…
        </main>
      }
    >
      <CompareWorkspace />
    </Suspense>
  );
}

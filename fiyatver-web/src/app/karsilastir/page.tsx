'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { BrandLogo } from '@/components/BrandLogo';
import { useToast } from '@/components/Toast';
import { calculateTco } from '@/lib/turkey-tco';
import { BODY_TYPE_LABELS } from '@/lib/vehicle-specs';
import {
  ArrowLeftRight, Check, ChevronDown, Copy, Loader2, Search,
  Sparkles, TrendingDown, Zap, BarChart3, Gauge,
  Fuel, Settings2, Calendar, Award, RefreshCw, Heart, X,
  ArrowRight, Scale, Plus, Link2, Car, Calculator, Wallet,
  BatteryCharging, Luggage, Timer
} from 'lucide-react';
import useSWR from 'swr';

/* ── Types ── */
interface Brand { id: string; name: string; slug: string; }
interface Model {
  id: string;
  name: string;
  slug: string;
  imageUrl?: string | null;
  vehicleCategory?: string;
  bodyType?: string | null;
  trunkVolumeL?: number | null;
}
interface Price { amount: number; campaignAmount?: number; date: string; }
interface Trim {
  id: string;
  name: string;
  engine?: string;
  fuel?: string;
  gear?: string;
  powerHp?: number | null;
  wltpRangeKm?: number | null;
  batteryKwh?: number | null;
  dcChargeKw?: number | null;
  fuelConsumption?: number | null;
  acceleration0to100?: number | null;
  vehicleCategory?: string;
  bodyType?: string | null;
  trunkVolumeL?: number | null;
  prices: Price[];
}
interface CarSelection { brand: Brand | null; model: Model | null; trim: Trim | null; }
interface FavoriteItem {
  id: string;
  model: {
    id: string; name: string; slug: string;
    brand: { name: string; slug: string };
    _count?: { trims: number };
  };
}

const money = (n: number) =>
  new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 }).format(n);
const parseDate = (s?: string) => (s ? new Date(s).toLocaleDateString('tr-TR') : '-');
const effectivePriceOf = (sel: CarSelection): number | null => {
  const p = sel.trim?.prices?.[0];
  if (!p || !p.amount) return null;
  return p.campaignAmount && p.campaignAmount > 0 && p.campaignAmount < p.amount ? p.campaignAmount : p.amount;
};

/* ═══════════════════════════════════════════════════
   ANIMATED COUNTER
   ═══════════════════════════════════════════════════ */
function AnimatedNumber({ value, prefix = '', suffix = '' }: { value: number; prefix?: string; suffix?: string }) {
  const [display, setDisplay] = useState(0);
  const prevRef = useRef(0);
  useEffect(() => {
    const from = prevRef.current; const to = value;
    prevRef.current = value;
    if (from === to) {
      const timer = setTimeout(() => setDisplay(to), 0);
      return () => clearTimeout(timer);
    }
    const dur = 900; const start = performance.now();
    let rId: number;
    const tick = (now: number) => {
      const t = Math.min((now - start) / dur, 1);
      setDisplay(Math.round(from + (to - from) * (1 - Math.pow(1 - t, 3))));
      if (t < 1) {
        rId = requestAnimationFrame(tick);
      }
    };
    rId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rId);
  }, [value]);
  return <>{prefix}{new Intl.NumberFormat('tr-TR').format(display)}{suffix}</>;
}

/* ═══════════════════════════════════════════════════
   SELECT
   ═══════════════════════════════════════════════════ */
function Select({ label, icon, options, value, onChange, disabled }: {
  label: string; icon?: React.ReactNode;
  options: { label: string; value: string }[];
  value?: string; onChange: (v: string) => void; disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    const fn = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', fn);
    return () => document.removeEventListener('mousedown', fn);
  }, []);

  const selected = options.find((o) => o.value === value);
  const filtered = options.filter((o) => o.label.toLocaleLowerCase('tr-TR').includes(query.toLocaleLowerCase('tr-TR')));

  return (
    <div className="cp-sel" ref={ref}>
      <span className="cp-sel__label">{icon}{label}</span>
      <motion.button
        type="button"
        className={`cp-sel__trigger${open ? ' cp-sel__trigger--open' : ''}`}
        onClick={() => !disabled && setOpen(v => !v)}
        disabled={disabled}
        whileTap={{ scale: 0.98 }}
      >
        <span>{selected?.label || 'Seçiniz'}</span>
        <motion.span animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.2 }}>
          <ChevronDown size={14} />
        </motion.span>
      </motion.button>
      <AnimatePresence>
        {open && !disabled && (
          <motion.div
            className="cp-sel__dd"
            initial={{ opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          >
            {options.length > 6 && (
              <div className="cp-sel__search">
                <Search size={12} />
                <input ref={inputRef} value={query} onChange={e => setQuery(e.target.value)} placeholder={`${label} ara...`} aria-label={`${label} ara`} />
              </div>
            )}
            <div className="cp-sel__list">
              {filtered.length === 0 && <div className="cp-sel__empty">Sonuç bulunamadı</div>}
              {filtered.map((o, i) => (
                <motion.button
                  key={o.value}
                  type="button"
                  className={`cp-sel__item${value === o.value ? ' cp-sel__item--on' : ''}`}
                  onClick={() => { onChange(o.value); setOpen(false); setQuery(''); }}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.015, duration: 0.14 }}
                >
                  <span>{o.label}</span>
                  {value === o.value && <Check size={12} />}
                </motion.button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   SLOT CARD (with transparent studio car preview)
   ═══════════════════════════════════════════════════ */
function SlotCard({ title, idx, brands, sel, models, trims, onBrand, onModel, onTrim, onClear, onRemoveSlot }: {
  title: string; idx: 1 | 2 | 3; brands: Brand[]; sel: CarSelection;
  models: Model[]; trims: Trim[];
  onBrand: (v: Brand | null) => void; onModel: (v: Model | null) => void;
  onTrim: (v: Trim | null) => void; onClear: () => void;
  onRemoveSlot?: () => void;
}) {
  const done = !!sel.trim;
  const steps = [sel.brand, sel.model, sel.trim].filter(Boolean).length;
  const price = effectivePriceOf(sel);

  return (
    <div
      className={`cp-slot cp-anim${done ? ' cp-slot--done' : ''}`}
      style={{ animationDelay: `${idx * 0.08}s` }}
    >
      {/* header */}
      <div className="cp-slot__top">
        <div className="cp-slot__top-l">
          <div className={`cp-slot__num${done ? ' cp-slot__num--ok' : ''}`}>
            {done ? <Check size={16} /> : idx}
          </div>
          <div>
            <strong className="cp-slot__title">{title}</strong>
            <p className="cp-slot__hint">{done ? 'Hazır' : `${3 - steps} adım kaldı`}</p>
          </div>
        </div>
        <div className="cp-slot__top-r">
          {sel.brand && (
            <motion.button
              type="button"
              className="cp-slot__x"
              onClick={onClear}
              title="Seçimi temizle"
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              whileHover={{ scale: 1.12 }}
              whileTap={{ scale: 0.88 }}
            >
              <RefreshCw size={13} />
            </motion.button>
          )}
          {onRemoveSlot && (
            <motion.button
              type="button"
              className="cp-slot__x cp-slot__x--rm"
              onClick={onRemoveSlot}
              title="3. aracı kaldır"
              whileHover={{ scale: 1.12 }}
              whileTap={{ scale: 0.88 }}
            >
              <X size={14} />
            </motion.button>
          )}
        </div>
      </div>

      {/* progress */}
      <div className="cp-slot__bar">
        <div className="cp-slot__bar-fill" style={{ width: `${(steps / 3) * 100}%` }} />
      </div>

      {/* studio car preview when model is selected */}
      {sel.model && (
        <div className="cp-slot__stage">
          {sel.model.imageUrl ? (
            <Image
              src={sel.model.imageUrl}
              alt={`${sel.brand?.name || ''} ${sel.model.name}`}
              width={320}
              height={180}
              unoptimized
              className="cp-slot__car-img"
            />
          ) : (
            <Car size={46} strokeWidth={1.1} opacity={0.28} />
          )}
        </div>
      )}

      {/* summary */}
      <AnimatePresence>
        {done && (
          <motion.div
            className="cp-slot__sum"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3 }}
          >
            <div className="cp-slot__sum-inner">
              <div className="cp-slot__logo">
                <BrandLogo name={sel.brand?.name || ''} slug={sel.brand?.slug || ''} />
              </div>
              <div className="cp-slot__sum-info">
                <span className="cp-slot__sum-name">{sel.brand?.name} {sel.model?.name}</span>
                <span className="cp-slot__sum-trim">{sel.trim?.name}</span>
              </div>
              {price && (
                <motion.div
                  className="cp-slot__sum-price"
                  initial={{ scale: 0.85, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.1, type: 'spring', stiffness: 200 }}
                >
                  {money(price)}
                </motion.div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* selects */}
      <div className="cp-slot__fields">
        <Select label="Marka" icon={<Award size={11} />} value={sel.brand?.slug} options={brands.map(b => ({ label: b.name, value: b.slug }))} onChange={slug => onBrand(brands.find(b => b.slug === slug) || null)} />
        <Select label="Model" icon={<Gauge size={11} />} value={sel.model?.slug} options={models.map(m => ({ label: m.name, value: m.slug }))} onChange={slug => onModel(models.find(m => m.slug === slug) || null)} disabled={!sel.brand} />
        <Select label="Paket" icon={<Settings2 size={11} />} value={sel.trim?.id} options={trims.map(t => ({ label: t.name, value: t.id }))} onChange={id => onTrim(trims.find(t => t.id === id) || null)} disabled={!sel.model} />
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   MAIN PAGE
   ═══════════════════════════════════════════════════ */
function ComparePageInner() {
  const { showToast } = useToast();
  const searchParams = useSearchParams();
  const [favLogin, setFavLogin] = useState(false);
  const [favLoadId, setFavLoadId] = useState<string | null>(null);
  const hydratedModelsRef = useRef<string | null>(null);

  const [car1, setCar1] = useState<CarSelection>({ brand: null, model: null, trim: null });
  const [car2, setCar2] = useState<CarSelection>({ brand: null, model: null, trim: null });
  const [car3, setCar3] = useState<CarSelection>({ brand: null, model: null, trim: null });
  const [showThird, setShowThird] = useState(() => {
    const raw = searchParams.get('models');
    return raw ? raw.split(',').map((s) => s.trim()).filter(Boolean).length >= 3 : false;
  });

  const [diffOnly, setDiffOnly] = useState(false);
  const [copied, setCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const copiedRef = useRef<number | null>(null);
  const linkCopiedRef = useRef<number | null>(null);

  const { data: brands = [] } = useSWR<Brand[]>('/api/brands', (url: string) =>
    fetch(url).then(r => r.json()).then(d => Array.isArray(d) ? d : [])
  );
  const { data: favorites = [], isLoading: favLoading } = useSWR<FavoriteItem[]>('/api/favorites?lite=1', async (url: string) => {
    const r = await fetch(url);
    if (r.status === 401) { setFavLogin(true); return []; }
    const d = await r.json(); return Array.isArray(d) ? d : [];
  });

  const { data: m1 = [] } = useSWR<Model[]>(car1.brand ? `/api/models/${car1.brand.slug}` : null, (url: string) => fetch(url).then(r => r.json()).then(d => Array.isArray(d) ? d : []));
  const { data: m2 = [] } = useSWR<Model[]>(car2.brand ? `/api/models/${car2.brand.slug}` : null, (url: string) => fetch(url).then(r => r.json()).then(d => Array.isArray(d) ? d : []));
  const { data: m3 = [] } = useSWR<Model[]>(showThird && car3.brand ? `/api/models/${car3.brand.slug}` : null, (url: string) => fetch(url).then(r => r.json()).then(d => Array.isArray(d) ? d : []));

  const { data: t1 = [] } = useSWR<Trim[]>(
    car1.model && car1.brand ? `/api/trims/${car1.model.slug}?brand=${encodeURIComponent(car1.brand.slug)}` : null,
    (url: string) => fetch(url).then(r => r.json()).then(d => Array.isArray(d?.trims) ? d.trims : [])
  );
  const { data: t2 = [] } = useSWR<Trim[]>(
    car2.model && car2.brand ? `/api/trims/${car2.model.slug}?brand=${encodeURIComponent(car2.brand.slug)}` : null,
    (url: string) => fetch(url).then(r => r.json()).then(d => Array.isArray(d?.trims) ? d.trims : [])
  );
  const { data: t3 = [] } = useSWR<Trim[]>(
    showThird && car3.model && car3.brand ? `/api/trims/${car3.model.slug}?brand=${encodeURIComponent(car3.brand.slug)}` : null,
    (url: string) => fetch(url).then(r => r.json()).then(d => Array.isArray(d?.trims) ? d.trims : [])
  );

  const pickCheapestTrim = (trims: Trim[]) => {
    const priceOf = (t: Trim) => {
      const p = t.prices?.[0]?.campaignAmount ?? t.prices?.[0]?.amount ?? 0;
      return p > 0 ? p : Infinity;
    };
    return [...trims].sort((a, b) => priceOf(a) - priceOf(b))[0] || null;
  };

  // Pre-populate up to 3 slots via ?models=brand1/model1,brand2/model2 or ?a=brand1/model1&b=brand2/model2
  useEffect(() => {
    const rawModels = searchParams.get('models');
    const aParam = searchParams.get('a');
    const bParam = searchParams.get('b');
    const cParam = searchParams.get('c');
    const modelsParam =
      rawModels || [aParam, bParam, cParam].filter(Boolean).join(',');
    if (!modelsParam || brands.length === 0 || hydratedModelsRef.current === modelsParam) return;
    hydratedModelsRef.current = modelsParam;

    const pairs = modelsParam
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
      .slice(0, 3);

    let alive = true;
    (async () => {
      const loaded = await Promise.all(
        pairs.map(async (pair) => {
          const [brandSlug, modelSlug] = pair.split('/');
          if (!brandSlug || !modelSlug) return null;
          const brand = brands.find(b => b.slug === brandSlug);
          if (!brand) return null;
          try {
            const ms: Model[] = await fetch(`/api/models/${brand.slug}`).then(r => r.json()).then(d => Array.isArray(d) ? d : []);
            const model = ms.find(x => x.slug === modelSlug);
            if (!model) return null;
            const ts: Trim[] = await fetch(`/api/trims/${model.slug}?brand=${encodeURIComponent(brand.slug)}`).then(r => r.json()).then(d => Array.isArray(d?.trims) ? d.trims : []);
            const trim = pickCheapestTrim(ts);
            return { brand, model, trim };
          } catch {
            return null;
          }
        })
      );
      if (!alive) return;
      if (pairs.length === 3 || loaded[2]) setShowThird(true);
      if (loaded[0]) setCar1(loaded[0]);
      if (loaded[1]) setCar2(loaded[1]);
      if (loaded[2]) setCar3(loaded[2]);
    })();
    return () => { alive = false; };
  }, [searchParams, brands]);

  const activeCars = useMemo(() => {
    const slots = showThird ? [car1, car2, car3] : [car1, car2];
    return slots
      .map((car, index) => {
        const price = effectivePriceOf(car);
        const tco =
          car.trim && price
            ? calculateTco({
                grossPrice: price,
                fuel: car.trim.fuel ?? null,
                engine: car.trim.engine ?? null,
                trimName: car.trim.name,
                annualKm: 15_000,
                years: 3,
              })
            : null;
        return { slotIndex: (index + 1) as 1 | 2 | 3, car, price, tco };
      })
      .filter((x) => x.car.trim !== null);
  }, [car1, car2, car3, showThird]);

  const readyCount = activeCars.length;
  const canCompare = readyCount >= 2;

  const car1ModelId = car1.model?.id;
  const car2ModelId = car2.model?.id;

  // Track when a compare happens
  useEffect(() => {
    if (car1.trim && car2.trim && car1ModelId && car2ModelId) {
      import('@/actions/logs').then(m => m.logUserComparison(car1ModelId, car2ModelId));
    }
  }, [car1.trim, car2.trim, car1ModelId, car2ModelId]);

  useEffect(() => {
    return () => {
      if (copiedRef.current) clearTimeout(copiedRef.current);
      if (linkCopiedRef.current) clearTimeout(linkCopiedRef.current);
    };
  }, []);

  const pricedCars = useMemo(
    () => activeCars.filter((c) => Number.isFinite(c.price ?? NaN)),
    [activeCars]
  );

  const cheapestPriceSlot = useMemo(() => {
    if (pricedCars.length < 2) return 0;
    const min = Math.min(...pricedCars.map((c) => c.price!));
    const winners = pricedCars.filter((c) => c.price === min);
    return winners.length === 1 ? winners[0].slotIndex : 0;
  }, [pricedCars]);

  const lowestMtvSlot = useMemo(() => {
    const withTco = activeCars.filter((c) => c.tco);
    if (withTco.length < 2) return 0;
    const min = Math.min(...withTco.map((c) => c.tco!.annualMtv));
    const winners = withTco.filter((c) => c.tco!.annualMtv === min);
    return winners.length === 1 ? winners[0].slotIndex : 0;
  }, [activeCars]);

  const lowestTcoSlot = useMemo(() => {
    const withTco = activeCars.filter((c) => c.tco);
    if (withTco.length < 2) return 0;
    const min = Math.min(...withTco.map((c) => c.tco!.totalOwnershipCost));
    const winners = withTco.filter((c) => c.tco!.totalOwnershipCost === min);
    return winners.length === 1 ? winners[0].slotIndex : 0;
  }, [activeCars]);

  const spread = useMemo(() => {
    if (pricedCars.length < 2) return null;
    const prices = pricedCars.map((c) => c.price!);
    const hi = Math.max(...prices);
    const lo = Math.min(...prices);
    return { value: hi - lo, pct: hi > 0 ? ((hi - lo) / hi) * 100 : 0, monthly: (hi - lo) / 48 };
  }, [pricedCars]);

  const maxPrice = useMemo(
    () => Math.max(1, ...pricedCars.map((c) => c.price ?? 0)),
    [pricedCars]
  );

  const similarity = useMemo(() => {
    if (activeCars.length < 2) return null;
    const base = activeCars[0].car.trim!;
    const allSameEngine = activeCars.every((c) => c.car.trim?.engine === base.engine);
    const allSameFuel = activeCars.every((c) => c.car.trim?.fuel === base.fuel);
    const allSameGear = activeCars.every((c) => c.car.trim?.gear === base.gear);
    return Math.round(([allSameEngine, allSameFuel, allSameGear].filter(Boolean).length / 3) * 100);
  }, [activeCars]);

  const modelsQueryString = useMemo(() => {
    const slugs = (showThird ? [car1, car2, car3] : [car1, car2])
      .filter((c) => c.brand && c.model)
      .map((c) => `${c.brand!.slug}/${c.model!.slug}`);
    return slugs.join(',');
  }, [car1, car2, car3, showThird]);

  const highestHpSlot = useMemo(() => {
    const withHp = activeCars.filter((c) => (c.car.trim?.powerHp ?? 0) > 0);
    if (withHp.length < 2) return 0;
    const max = Math.max(...withHp.map((c) => c.car.trim!.powerHp!));
    const winners = withHp.filter((c) => c.car.trim!.powerHp === max);
    return winners.length === 1 ? winners[0].slotIndex : 0;
  }, [activeCars]);

  const bestRangeSlot = useMemo(() => {
    const withRange = activeCars.filter((c) => (c.car.trim?.wltpRangeKm ?? 0) > 0);
    if (withRange.length < 2) return 0;
    const max = Math.max(...withRange.map((c) => c.car.trim!.wltpRangeKm!));
    const winners = withRange.filter((c) => c.car.trim!.wltpRangeKm === max);
    return winners.length === 1 ? winners[0].slotIndex : 0;
  }, [activeCars]);

  const fastestAccelSlot = useMemo(() => {
    const withAcc = activeCars.filter((c) => (c.car.trim?.acceleration0to100 ?? 0) > 0);
    if (withAcc.length < 2) return 0;
    const min = Math.min(...withAcc.map((c) => c.car.trim!.acceleration0to100!));
    const winners = withAcc.filter((c) => c.car.trim!.acceleration0to100 === min);
    return winners.length === 1 ? winners[0].slotIndex : 0;
  }, [activeCars]);

  const largestTrunkSlot = useMemo(() => {
    const getTrunk = (c: (typeof activeCars)[number]) =>
      c.car.trim?.trunkVolumeL ?? c.car.model?.trunkVolumeL ?? 0;
    const withTrunk = activeCars.filter((c) => getTrunk(c) > 0);
    if (withTrunk.length < 2) return 0;
    const max = Math.max(...withTrunk.map((c) => getTrunk(c)));
    const winners = withTrunk.filter((c) => getTrunk(c) === max);
    return winners.length === 1 ? winners[0].slotIndex : 0;
  }, [activeCars]);

  const bestTlPerHpSlot = useMemo(() => {
    const withBoth = activeCars.filter((c) => (c.price ?? 0) > 0 && (c.car.trim?.powerHp ?? 0) > 0);
    if (withBoth.length < 2) return 0;
    const ratio = (c: (typeof activeCars)[number]) => Math.round(c.price! / c.car.trim!.powerHp!);
    const min = Math.min(...withBoth.map(ratio));
    const winners = withBoth.filter((c) => ratio(c) === min);
    return winners.length === 1 ? winners[0].slotIndex : 0;
  }, [activeCars]);

  const rows = useMemo(() => {
    if (!canCompare) return [];
    const hasAnyRange = activeCars.some((c) => (c.car.trim?.wltpRangeKm ?? 0) > 0);
    const items = [
      {
        k: 'price',
        l: 'Anahtar Teslim Fiyat',
        icon: <BarChart3 size={15} />,
        winSlot: cheapestPriceSlot,
        winLabel: 'En Uygun',
        vals: activeCars.map((c) => (c.price ? money(c.price) : '-')),
      },
      {
        k: 'bodyType',
        l: 'Sınıf / Gövde Tipi',
        icon: <Car size={15} />,
        winSlot: 0,
        winLabel: '',
        vals: activeCars.map((c) => {
          const bt = c.car.trim?.bodyType ?? c.car.model?.bodyType;
          const cat = c.car.trim?.vehicleCategory ?? c.car.model?.vehicleCategory;
          const btLabel = bt ? (BODY_TYPE_LABELS[bt as keyof typeof BODY_TYPE_LABELS] ?? bt) : '-';
          return cat === 'Ticari' ? `${btLabel} (Ticari)` : btLabel;
        }),
      },
      {
        k: 'powerHp',
        l: 'Motor Gücü',
        icon: <Gauge size={15} />,
        winSlot: highestHpSlot,
        winLabel: 'En Güçlü',
        vals: activeCars.map((c) => (c.car.trim?.powerHp ? `${c.car.trim.powerHp} BG` : '-')),
      },
      {
        k: 'tlPerHp',
        l: 'Güç / Fiyat Oranı (₺ / BG)',
        icon: <Scale size={15} />,
        winSlot: bestTlPerHpSlot,
        winLabel: 'En Verimli',
        vals: activeCars.map((c) =>
          c.price && c.car.trim?.powerHp
            ? `${money(Math.round(c.price / c.car.trim.powerHp))} / BG`
            : '-'
        ),
      },
      ...(hasAnyRange
        ? [
            {
              k: 'wltpRange',
              l: 'WLTP Menzil & Batarya',
              icon: <BatteryCharging size={15} />,
              winSlot: bestRangeSlot,
              winLabel: 'En Uzun Menzil',
              vals: activeCars.map((c) => {
                const r = c.car.trim?.wltpRangeKm;
                if (!r) return '-';
                const bat = c.car.trim?.batteryKwh ? ` · ${c.car.trim.batteryKwh} kWh` : '';
                const dc = c.car.trim?.dcChargeKw ? ` (${c.car.trim.dcChargeKw} kW DC)` : '';
                return `${r} km${bat}${dc}`;
              }),
            },
          ]
        : []),
      {
        k: 'accel',
        l: '0–100 km/s Hızlanma',
        icon: <Timer size={15} />,
        winSlot: fastestAccelSlot,
        winLabel: 'En Hızlı',
        vals: activeCars.map((c) =>
          c.car.trim?.acceleration0to100 ? `${c.car.trim.acceleration0to100} sn` : '-'
        ),
      },
      {
        k: 'trunk',
        l: 'Bagaj / Yük Hacmi',
        icon: <Luggage size={15} />,
        winSlot: largestTrunkSlot,
        winLabel: 'En Geniş',
        vals: activeCars.map((c) => {
          const vol = c.car.trim?.trunkVolumeL ?? c.car.model?.trunkVolumeL;
          return vol ? `${vol.toLocaleString('tr-TR')} L` : '-';
        }),
      },
      {
        k: 'mtv',
        l: '2026 Yıllık MTV',
        icon: <Wallet size={15} />,
        winSlot: lowestMtvSlot,
        winLabel: 'Avantajlı',
        vals: activeCars.map((c) =>
          c.tco
            ? `${money(c.tco.annualMtv)}${c.tco.isElectricDiscounted ? ' (%25 EV)' : ''}`
            : '-'
        ),
      },
      {
        k: 'perKm',
        l: 'Yakıt / Şarj (₺ / km)',
        icon: <Fuel size={15} />,
        winSlot: 0,
        winLabel: '',
        vals: activeCars.map((c) =>
          c.tco ? `${c.tco.costPerKm.toFixed(2).replace('.', ',')} ₺ / km` : '-'
        ),
      },
      {
        k: 'annualRun',
        l: 'Yıllık İşletme (15.000 km)',
        icon: <Calculator size={15} />,
        winSlot: 0,
        winLabel: '',
        vals: activeCars.map((c) =>
          c.tco ? `${money(c.tco.annualRunningCost)} / yıl` : '-'
        ),
      },
      {
        k: 'tco3',
        l: '3 Yıllık Toplam Maliyet',
        icon: <TrendingDown size={15} />,
        winSlot: lowestTcoSlot,
        winLabel: 'En Ekonomik',
        vals: activeCars.map((c) =>
          c.tco ? money(c.tco.totalOwnershipCost) : '-'
        ),
      },
      {
        k: 'engine',
        l: 'Motor',
        icon: <Gauge size={15} />,
        winSlot: 0,
        winLabel: '',
        vals: activeCars.map((c) => c.car.trim?.engine || '-'),
      },
      {
        k: 'fuel',
        l: 'Yakıt Tipi',
        icon: <Zap size={15} />,
        winSlot: 0,
        winLabel: '',
        vals: activeCars.map((c) =>
          c.car.trim?.fuel === 'Hybrid' ? 'Hibrit' : c.car.trim?.fuel || '-'
        ),
      },
      {
        k: 'gear',
        l: 'Vites',
        icon: <Settings2 size={15} />,
        winSlot: 0,
        winLabel: '',
        vals: activeCars.map((c) => c.car.trim?.gear || '-'),
      },
      {
        k: 'trim',
        l: 'Donanım Paketi',
        icon: <Sparkles size={15} />,
        winSlot: 0,
        winLabel: '',
        vals: activeCars.map((c) => c.car.trim?.name || '-'),
      },
      {
        k: 'date',
        l: 'Son Güncelleme',
        icon: <Calendar size={15} />,
        winSlot: 0,
        winLabel: '',
        vals: activeCars.map((c) => parseDate(c.car.trim?.prices?.[0]?.date)),
      },
    ];
    return diffOnly ? items.filter((i) => new Set(i.vals).size > 1) : items;
  }, [
    activeCars,
    canCompare,
    cheapestPriceSlot,
    highestHpSlot,
    bestTlPerHpSlot,
    bestRangeSlot,
    fastestAccelSlot,
    largestTrunkSlot,
    lowestMtvSlot,
    lowestTcoSlot,
    diffOnly,
  ]);

  const setFavSlot = async (fav: FavoriteItem, slot: 1 | 2 | 3) => {
    const others = [
      slot !== 1 ? car1 : null,
      slot !== 2 ? car2 : null,
      showThird && slot !== 3 ? car3 : null,
    ].filter(Boolean) as CarSelection[];

    if (others.some((o) => o.brand?.slug === fav.model.brand.slug && o.model?.slug === fav.model.slug)) {
      showToast('Bu araç zaten başka bir slotta seçili.', 'error');
      return;
    }

    setFavLoadId(`${fav.id}-${slot}`);
    try {
      const brand = brands.find(b => b.slug === fav.model.brand.slug) || {
        id: `f-${fav.model.brand.slug}`,
        name: fav.model.brand.name,
        slug: fav.model.brand.slug,
      };
      const ms = await fetch(`/api/models/${brand.slug}`).then(r => r.json()).then(d => Array.isArray(d) ? d : []);
      const model = ms.find((x: Model) => x.id === fav.model.id || x.slug === fav.model.slug) || ms[0];
      if (!model) { showToast('Model bulunamadı.', 'error'); return; }
      const ts: Trim[] = await fetch(`/api/trims/${model.slug}?brand=${encodeURIComponent(brand.slug)}`).then(r => r.json()).then(d => Array.isArray(d?.trims) ? d.trims : []);
      const trim = pickCheapestTrim(ts);
      if (slot === 1) setCar1({ brand, model, trim });
      else if (slot === 2) setCar2({ brand, model, trim });
      else {
        setShowThird(true);
        setCar3({ brand, model, trim });
      }
      showToast(`${fav.model.brand.name} ${fav.model.name} Araç ${slot}'e yüklendi.`, 'success');
    } catch {
      showToast('Araç yüklenirken bir hata oluştu.', 'error');
    } finally {
      setFavLoadId(null);
    }
  };

  const copyText = async () => {
    if (!canCompare || !spread) return;
    try {
      const names = activeCars.map((c) => `${c.car.brand?.name} ${c.car.model?.name}`).join(' vs ');
      const prices = activeCars.map((c) => (c.price ? money(c.price) : '-')).join(' | ');
      const mtvs = activeCars.map((c) => (c.tco ? money(c.tco.annualMtv) : '-')).join(' | ');
      await navigator.clipboard.writeText(
        `FiyatVer Karşılaştırma: ${names}\nFiyatlar: ${prices}\n2026 MTV: ${mtvs}\nMaksimum Fark: ${money(spread.value)} (%${spread.pct.toFixed(1)})`
      );
      setCopied(true);
      showToast('Karşılaştırma özeti kopyalandı!', 'success');
      if (copiedRef.current) clearTimeout(copiedRef.current);
      copiedRef.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
      showToast('Kopyalama başarısız oldu.', 'error');
    }
  };

  const copyShareUrl = async () => {
    if (!modelsQueryString) return;
    try {
      const url = `${window.location.origin}/karsilastir?models=${encodeURIComponent(modelsQueryString)}`;
      await navigator.clipboard.writeText(url);
      setLinkCopied(true);
      showToast('Paylaşılabilir karşılaştırma linki kopyalandı!', 'success');
      if (linkCopiedRef.current) clearTimeout(linkCopiedRef.current);
      linkCopiedRef.current = window.setTimeout(() => setLinkCopied(false), 1800);
    } catch {
      showToast('Link kopyalanamadı.', 'error');
    }
  };

  const swap = () => {
    const a = car1;
    setCar1(car2);
    setCar2(a);
  };

  const reset = () => {
    setCar1({ brand: null, model: null, trim: null });
    setCar2({ brand: null, model: null, trim: null });
    setCar3({ brand: null, model: null, trim: null });
    setShowThird(false);
    setDiffOnly(false);
  };

  const isThreeColTable = activeCars.length === 3;

  return (
    <div className="cp">
      {/* ── Background ── */}
      <div className="cp-bg">
        <div className="cp-orb cp-orb-1" />
        <div className="cp-orb cp-orb-2" />
        <div className="cp-orb cp-orb-3" />
      </div>

      <div className="cp-content">
        {/* ══════════ HERO ══════════ */}
        <header className="cp-hero cp-anim">
          <div className="cp-badge">
            <Scale size={14} />
            <span>Araç Karşılaştırma 2.0</span>
          </div>
          <h1 className="cp-title">
            {showThird ? 'Üç Aracı' : 'Araçları'} <span className="cp-accent">Yan Yana Kıyasla</span>
          </h1>
          <p className="cp-sub">
            2 veya 3 aracı seç — stüdyo görselleri, anahtar teslim fiyat, 2026 MTV ve 3 yıllık toplam sahip olma maliyetini anında karşılaştır.
          </p>
          <div className="cp-actions cp-anim" style={{ animationDelay: '0.15s' }}>
            {!showThird && (
              <motion.button
                type="button"
                className="cp-btn cp-btn-add3"
                onClick={() => setShowThird(true)}
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.96 }}
              >
                <Plus size={15} /> 3. Araç Ekle
              </motion.button>
            )}
            <motion.button type="button" className="cp-btn" onClick={swap} disabled={!car1.trim || !car2.trim} whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }}>
              <ArrowLeftRight size={16} /> 1 ↔ 2 Değiştir
            </motion.button>
            <motion.button type="button" className="cp-btn" onClick={reset} whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }}>
              <RefreshCw size={15} /> Sıfırla
            </motion.button>
            <motion.button
              type="button"
              className={`cp-btn${linkCopied ? ' cp-btn-ok' : ''}`}
              onClick={copyShareUrl}
              disabled={!modelsQueryString}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
            >
              {linkCopied ? <><Check size={15} /> Link Kopyalandı!</> : <><Link2 size={15} /> Linki Paylaş</>}
            </motion.button>
            <motion.button type="button" className={`cp-btn cp-btn-primary${copied ? ' cp-btn-ok' : ''}`} onClick={copyText} disabled={!canCompare} whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }}>
              {copied ? <><Check size={16} /> Kopyalandı!</> : <><Copy size={15} /> Özeti Kopyala</>}
            </motion.button>
          </div>
        </header>

        {/* ══════════ SELECTORS ══════════ */}
        <section className={`cp-selectors${showThird ? ' cp-selectors--3' : ''}`}>
          <SlotCard title="Araç 1" idx={1} brands={brands} sel={car1} models={m1} trims={t1}
            onBrand={b => setCar1({ brand: b, model: null, trim: null })}
            onModel={m => setCar1(v => ({ ...v, model: m, trim: null }))}
            onTrim={t => setCar1(v => ({ ...v, trim: t }))}
            onClear={() => setCar1({ brand: null, model: null, trim: null })}
          />
          {!showThird && (
            <motion.div className="cp-vs" animate={canCompare ? { scale: [1, 1.12, 1] } : {}} transition={{ repeat: canCompare ? Infinity : 0, duration: 2.5, ease: 'easeInOut' }}>
              VS
            </motion.div>
          )}
          <SlotCard title="Araç 2" idx={2} brands={brands} sel={car2} models={m2} trims={t2}
            onBrand={b => setCar2({ brand: b, model: null, trim: null })}
            onModel={m => setCar2(v => ({ ...v, model: m, trim: null }))}
            onTrim={t => setCar2(v => ({ ...v, trim: t }))}
            onClear={() => setCar2({ brand: null, model: null, trim: null })}
          />
          {showThird && (
            <SlotCard title="Araç 3" idx={3} brands={brands} sel={car3} models={m3} trims={t3}
              onBrand={b => setCar3({ brand: b, model: null, trim: null })}
              onModel={m => setCar3(v => ({ ...v, model: m, trim: null }))}
              onTrim={t => setCar3(v => ({ ...v, trim: t }))}
              onClear={() => setCar3({ brand: null, model: null, trim: null })}
              onRemoveSlot={() => {
                setCar3({ brand: null, model: null, trim: null });
                setShowThird(false);
              }}
            />
          )}
        </section>

        {/* ══════════ FAVORITES ══════════ */}
        <section className="cp-panel cp-anim" style={{ animationDelay: '0.25s' }}>
          <div className="cp-panel__top">
            <div className="cp-panel__tl"><Heart size={16} /><h2>Favorilerden Ekle</h2></div>
            <small>Model + en uygun paket otomatik seçilir</small>
          </div>
          {favLoading ? (
            <div className="cp-note"><Loader2 size={14} className="cp-spin" /> Favoriler yükleniyor...</div>
          ) : favLogin ? (
            <div className="cp-note">Favoriler için <Link href="/login">giriş yap</Link>.</div>
          ) : favorites.length === 0 ? (
            <div className="cp-note">Henüz favorin yok. <Link href="/markalar">Markalardan ekle</Link>.</div>
          ) : (
            <div className="cp-fav-grid">
              {favorites.slice(0, 8).map((f, i) => (
                <div key={f.id} className="cp-fav cp-anim" style={{ animationDelay: `${i * 80}ms` }}>
                  <div className="cp-fav__logo"><BrandLogo name={f.model.brand.name} slug={f.model.brand.slug} /></div>
                  <div className="cp-fav__info"><strong>{f.model.brand.name} {f.model.name}</strong><small>{f.model._count?.trims ?? 0} paket</small></div>
                  <div className="cp-fav__btns">
                    <motion.button type="button" whileTap={{ scale: 0.93 }} onClick={() => setFavSlot(f, 1)} disabled={favLoadId === `${f.id}-1`}>
                      {favLoadId === `${f.id}-1` ? <Loader2 size={12} className="cp-spin" /> : <>Araç 1 <ArrowRight size={11} /></>}
                    </motion.button>
                    <motion.button type="button" whileTap={{ scale: 0.93 }} onClick={() => setFavSlot(f, 2)} disabled={favLoadId === `${f.id}-2`}>
                      {favLoadId === `${f.id}-2` ? <Loader2 size={12} className="cp-spin" /> : <>Araç 2 <ArrowRight size={11} /></>}
                    </motion.button>
                    {showThird && (
                      <motion.button type="button" whileTap={{ scale: 0.93 }} onClick={() => setFavSlot(f, 3)} disabled={favLoadId === `${f.id}-3`}>
                        {favLoadId === `${f.id}-3` ? <Loader2 size={12} className="cp-spin" /> : <>Araç 3 <ArrowRight size={11} /></>}
                      </motion.button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ══════════ INSIGHTS ══════════ */}
        <AnimatePresence>
          {canCompare && spread && (
            <motion.section className="cp-insights" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}>
              <div className="cp-ins cp-ins--hl">
                <div className="cp-ins__icon cp-ins__icon--g"><Zap size={22} /></div>
                <span className="cp-ins__lbl">Maksimum Fiyat Farkı</span>
                <strong className="cp-ins__val cp-ins__val--g"><AnimatedNumber value={spread.value} prefix="₺" /></strong>
                <small className="cp-ins__sub">%{spread.pct.toFixed(1)} avantaj</small>
              </div>
              <div className="cp-ins">
                <div className="cp-ins__icon"><BarChart3 size={22} /></div>
                <span className="cp-ins__lbl">48 Ay Fark</span>
                <strong className="cp-ins__val"><AnimatedNumber value={Math.round(spread.monthly)} prefix="₺" suffix=" / ay" /></strong>
                <small className="cp-ins__sub">Tahmini aylık fark</small>
              </div>
              <div className="cp-ins">
                <div className="cp-ins__icon"><Gauge size={22} /></div>
                <span className="cp-ins__lbl">Teknik Benzerlik</span>
                <strong className="cp-ins__val">{similarity ?? 0}%</strong>
                <div className="cp-sim-bar"><div className="cp-sim-fill" style={{ width: `${similarity ?? 0}%` }} /></div>
                <small className="cp-ins__sub">Motor + yakıt + vites</small>
              </div>

              {/* price bar */}
              <div className="cp-ins cp-ins--wide">
                <span className="cp-ins__lbl">Anahtar Teslim Fiyat Karşılaştırma</span>
                <div className="cp-pricebar">
                  {activeCars.map((item) => (
                    <div key={item.slotIndex} className="cp-pb-row">
                      <span className="cp-pb-name">{item.car.brand?.name} {item.car.model?.name}</span>
                      <div className="cp-pb-track">
                        <div
                          className={`cp-pb-fill${cheapestPriceSlot === item.slotIndex ? ' cp-pb-fill--win' : ''}`}
                          style={{ width: `${item.price ? (item.price / maxPrice) * 100 : 50}%` }}
                        />
                      </div>
                      <span className="cp-pb-price">{item.price ? money(item.price) : '-'}</span>
                    </div>
                  ))}
                </div>
              </div>
            </motion.section>
          )}
        </AnimatePresence>

        {/* ══════════ TABLE ══════════ */}
        <section className="cp-panel cp-anim" style={{ animationDelay: '0.35s' }}>
          <div className="cp-panel__top">
            <div className="cp-panel__tl">
              <BarChart3 size={16} />
              <h2>Detaylı Karşılaştırma &amp; 2026 MTV / TCO</h2>
            </div>
            <label className="cp-toggle">
              <input type="checkbox" checked={diffOnly} onChange={e => setDiffOnly(e.target.checked)} disabled={!canCompare} aria-label="Sadece farklılar" />
              <span className="cp-tg-track"><span className="cp-tg-thumb" /></span> Sadece farklılar
            </label>
          </div>
          {!canCompare ? (
            <div className="cp-empty">
              <motion.div className="cp-empty__icon" animate={{ y: [0, -10, 0] }} transition={{ repeat: Infinity, duration: 2.5, ease: 'easeInOut' }}>
                <Scale size={40} strokeWidth={1} />
                <div className="cp-empty__ring" />
              </motion.div>
              <p>En az iki aracı seç, fiyat + 2026 MTV + 3 yıllık toplam maliyet tablosu burada görünsün.</p>
            </div>
          ) : (
            <>
              <div className="cp-table">
                <div className={`cp-thead${isThreeColTable ? ' cp-thead--3' : ''}`}>
                  <div>Özellik</div>
                  {activeCars.map((c) => (
                    <div key={c.slotIndex}>
                      {c.car.brand?.name} {c.car.model?.name}
                    </div>
                  ))}
                </div>
                {rows.map((r, i) => (
                  <motion.div
                    key={r.k}
                    className={`cp-row${isThreeColTable ? ' cp-row--3' : ''}`}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.04, duration: 0.25 }}
                  >
                    <div className="cp-row__label"><span className="cp-row__ic">{r.icon}</span>{r.l}</div>
                    {activeCars.map((c, idx) => {
                      const isWinner = r.winSlot > 0 && r.winSlot === c.slotIndex;
                      return (
                        <div key={c.slotIndex} className={`cp-row__val${isWinner ? ' cp-row__val--win' : ''}`}>
                          <span>{r.vals[idx]}</span>
                          {isWinner && r.winLabel && (
                            <span className="cp-row__badge">
                              <TrendingDown size={11} /> {r.winLabel}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </motion.div>
                ))}
              </div>

              {modelsQueryString && (
                <div className="cp-tco-banner">
                  <div className="cp-tco-banner__text">
                    <Calculator size={18} />
                    <div>
                      <strong>5 Yıllık Amortisman &amp; Evde Şarj Kıyaslaması</strong>
                      <span>Yıllık km ve yakıt/elektrik fiyatlarını özelleştirerek hangisinin daha ucuza geldiğini görün.</span>
                    </div>
                  </div>
                  <Link
                    href={`/maliyet?models=${encodeURIComponent(modelsQueryString.split(',').slice(0, 2).join(','))}`}
                    className="cp-tco-banner__btn"
                  >
                    MTV &amp; TCO Hesaplayıcıda Aç <ArrowRight size={14} />
                  </Link>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      <style jsx global>{`
        .cp-selectors--3 {
          grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
          gap: 1rem !important;
        }
        .cp-slot__top-r {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .cp-slot__x--rm:hover {
          background: rgba(239, 68, 68, 0.16) !important;
          color: #ef4444 !important;
        }
        .cp-slot__stage {
          display: flex;
          align-items: center;
          justify-content: center;
          height: 112px;
          margin: 0.75rem 0 0.25rem;
          border-radius: 16px;
          background: radial-gradient(circle at 50% 68%, rgba(16, 185, 129, 0.1), transparent 72%);
          padding: 8px;
        }
        .cp-slot__car-img {
          max-width: 90%;
          max-height: 98px;
          object-fit: contain;
          filter: drop-shadow(0 10px 14px rgba(0, 0, 0, 0.26));
        }
        .cp-btn-add3 {
          border-color: rgba(16, 185, 129, 0.4) !important;
          color: #10b981 !important;
        }
        .cp-thead--3,
        .cp-row--3 {
          grid-template-columns: 0.95fr 1fr 1fr 1fr !important;
        }
        .cp-tco-banner {
          margin-top: 1.25rem;
          padding: 1rem 1.25rem;
          border-radius: 16px;
          background: rgba(16, 185, 129, 0.08);
          border: 1px solid rgba(16, 185, 129, 0.24);
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 1rem;
          flex-wrap: wrap;
        }
        .cp-tco-banner__text {
          display: flex;
          align-items: center;
          gap: 0.75rem;
          color: var(--fg-primary);
        }
        .cp-tco-banner__text svg {
          color: #10b981;
          flex-shrink: 0;
        }
        .cp-tco-banner__text strong {
          display: block;
          font-size: 0.92rem;
          font-weight: 800;
        }
        .cp-tco-banner__text span {
          display: block;
          font-size: 0.8rem;
          color: var(--fg-secondary);
        }
        .cp-tco-banner__btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 0.6rem 1rem;
          border-radius: 12px;
          background: #10b981;
          color: #052e16;
          font-size: 0.82rem;
          font-weight: 800;
          text-decoration: none;
          white-space: nowrap;
        }
        .cp-tco-banner__btn:hover {
          opacity: 0.92;
        }
        [data-theme='light'] .cp-slot__stage {
          background: #f5f4f0;
        }
        [data-theme='light'] .cp-slot__car-img {
          filter: none;
        }
        [data-theme='light'] .cp-btn-add3 {
          background: #e6f4ee !important;
          border-color: rgba(4, 120, 87, 0.34) !important;
          color: #047857 !important;
        }
        [data-theme='light'] .cp-btn-add3:hover {
          background: #d5ece2 !important;
        }
        [data-theme='light'] .cp-tco-banner {
          background: #e6f4ee;
          border-color: rgba(4, 120, 87, 0.28);
        }
        [data-theme='light'] .cp-tco-banner__text svg {
          color: #047857;
        }
        [data-theme='light'] .cp-tco-banner__btn {
          background: #047857;
          color: #ffffff;
        }
        @media (max-width: 1000px) {
          .cp-selectors--3 {
            grid-template-columns: 1fr !important;
          }
          .cp-thead--3 {
            display: none !important;
          }
          .cp-row--3 {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </div>
  );
}

export default function ComparePage() {
  return (
    <Suspense fallback={<div style={{ minHeight: '60vh' }} />}>
      <ComparePageInner />
    </Suspense>
  );
}

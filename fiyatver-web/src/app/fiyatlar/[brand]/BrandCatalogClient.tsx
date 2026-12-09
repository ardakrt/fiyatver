'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Car, GitCompareArrows, ShieldCheck, TrendingDown, TrendingUp } from 'lucide-react';
import { CustomSelect } from '@/components/ui/custom-select';
import { toCardThumbUrl } from '@/lib/media-thumb';

export interface BrandShowroomModel {
  id: string;
  name: string;
  slug: string;
  imageUrl: string | null;
  vehicleCategory: string;
  bodyLabel: string;
  segment: string | null;
  trunkVolumeL: number | null;
  euroNcapStars: number | null;
  trimCount: number;
  entryTrimName: string;
  minPrice: number;
  entryListPrice: number;
  entryCampaignPrice: number | null;
  maxPrice: number;
  hasCampaign: boolean;
  otvEligible: boolean;
  otvPct: number;
  fuels: string[];
  fuelsLabel: string;
  maxHp: number | null;
  maxRangeKm: number | null;
  priceChangePct: number | null;
}

type SortKey = 'price-asc' | 'price-desc' | 'name-asc' | 'utility-desc';

const TL_FMT = new Intl.NumberFormat('tr-TR', {
  style: 'currency',
  currency: 'TRY',
  maximumFractionDigits: 0,
});

export default function BrandCatalogClient({
  brandName,
  brandSlug,
  models,
}: {
  brandName: string;
  brandSlug: string;
  models: BrandShowroomModel[];
}) {
  const [bodyFilter, setBodyFilter] = useState<string>('ALL');
  const [fuelFilter, setFuelFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<SortKey>('price-asc');

  const bodyOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of models) {
      const label = m.vehicleCategory === 'Ticari' ? 'Hafif Ticari' : m.bodyLabel;
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return Array.from(counts.entries());
  }, [models]);

  const fuelOptions = useMemo(() => {
    const set = new Set<string>();
    for (const m of models) {
      for (const f of m.fuels) set.add(f);
    }
    return Array.from(set);
  }, [models]);

  const filtered = useMemo(() => {
    const list = models.filter((m) => {
      if (bodyFilter !== 'ALL') {
        const label = m.vehicleCategory === 'Ticari' ? 'Hafif Ticari' : m.bodyLabel;
        if (label !== bodyFilter) return false;
      }
      if (fuelFilter !== 'ALL' && !m.fuels.includes(fuelFilter)) return false;
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'price-desc') return b.minPrice - a.minPrice;
      if (sortBy === 'name-asc') return a.name.localeCompare(b.name, 'tr');
      if (sortBy === 'utility-desc') {
        const scoreA = a.maxRangeKm ?? a.trunkVolumeL ?? 0;
        const scoreB = b.maxRangeKm ?? b.trunkVolumeL ?? 0;
        return scoreB - scoreA || a.minPrice - b.minPrice;
      }
      return a.minPrice - b.minPrice;
    });
  }, [models, bodyFilter, fuelFilter, sortBy]);

  return (
    <section className="seo-section" aria-label={`${brandName} modelleri`}>
      <div className="seo-sec-head">
        <h2 className="seo-section-title">
          Satıştaki {brandName} Modelleri ({filtered.length}
          {filtered.length !== models.length ? ` / ${models.length}` : ''})
        </h2>

        <div className="seo-sort-wrap">
          <CustomSelect
            ariaLabel="Modelleri sırala"
            value={sortBy}
            onChange={(v) => setSortBy(v as SortKey)}
            options={[
              { value: 'price-asc', label: 'Fiyat: En Uygun' },
              { value: 'price-desc', label: 'Fiyat: En Yüksek' },
              { value: 'utility-desc', label: 'Menzil / Bagaj Kapasitesi' },
              { value: 'name-asc', label: 'İsim: A–Z' },
            ]}
          />
        </div>
      </div>

      {(bodyOptions.length > 1 || fuelOptions.length > 1) && (
        <div className="seo-toolbar">
          {bodyOptions.length > 1 && (
            <div className="seo-filter-group">
              <button
                type="button"
                className={`seo-pill${bodyFilter === 'ALL' ? ' is-active' : ''}`}
                onClick={() => setBodyFilter('ALL')}
              >
                Tüm Gövdeler ({models.length})
              </button>
              {bodyOptions.map(([lbl, cnt]) => (
                <button
                  key={lbl}
                  type="button"
                  className={`seo-pill${bodyFilter === lbl ? ' is-active' : ''}`}
                  onClick={() => setBodyFilter(lbl)}
                >
                  {lbl} ({cnt})
                </button>
              ))}
            </div>
          )}

          {fuelOptions.length > 1 && (
            <div className="seo-filter-group">
              <button
                type="button"
                className={`seo-pill${fuelFilter === 'ALL' ? ' is-active' : ''}`}
                onClick={() => setFuelFilter('ALL')}
              >
                Tüm Yakıtlar
              </button>
              {fuelOptions.map((f) => (
                <button
                  key={f}
                  type="button"
                  className={`seo-pill${fuelFilter === f ? ' is-active' : ''}`}
                  onClick={() => setFuelFilter(f)}
                >
                  {f}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="seo-grid">
        {filtered.map((m, idx) => (
          <article key={m.id} className="seo-card">
            <Link
              href={`/fiyatlar/${brandSlug}/${m.slug}`}
              prefetch={idx < 6}
              className="seo-card__stage"
            >
              <div className="seo-card__badges">
                <div className="seo-card__badge-col">
                  {m.hasCampaign && <span className="seo-badge">Kampanyalı</span>}
                  {m.priceChangePct !== null && (
                    <span
                      className={`seo-trend ${m.priceChangePct < 0 ? 'is-down' : 'is-up'}`}
                    >
                      {m.priceChangePct < 0 ? <TrendingDown size={11} /> : <TrendingUp size={11} />}
                      {m.priceChangePct < 0 ? '' : '+'}
                      {m.priceChangePct.toFixed(1).replace('.', ',')}%
                    </span>
                  )}
                </div>
                <div className="seo-card__badge-col">
                  <span className="seo-badge seo-badge--tax">%{m.otvPct} ÖTV</span>
                  {m.otvEligible && (
                    <span className="seo-badge seo-badge--otv">ÖTV Muaf</span>
                  )}
                </div>
              </div>

              {m.imageUrl ? (
                <Image
                  src={toCardThumbUrl(m.imageUrl) ?? m.imageUrl}
                  alt={`${brandName} ${m.name}`}
                  fill
                  sizes="(max-width: 620px) 100vw, (max-width: 960px) 50vw, 360px"
                  loading={idx < 3 ? 'eager' : 'lazy'}
                  style={{ objectFit: 'contain', padding: '14px' }}
                  unoptimized
                />
              ) : (
                <Car size={44} strokeWidth={1.1} opacity={0.28} />
              )}
            </Link>

            <div className="seo-card__body">
              <div className="seo-card__meta">
                {[m.segment || m.bodyLabel, m.fuelsLabel, `${m.trimCount} paket`]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
              <Link href={`/fiyatlar/${brandSlug}/${m.slug}`} className="seo-card__title">
                {brandName} {m.name}
              </Link>
              <div className="seo-card__trim">Başlangıç: {m.entryTrimName}</div>

              <div className="seo-spec-row">
                {m.maxHp && <span>{m.maxHp} BG&apos;ye kadar</span>}
                {m.maxRangeKm ? (
                  <span>{m.maxRangeKm} km WLTP</span>
                ) : m.trunkVolumeL ? (
                  <span>{m.trunkVolumeL.toLocaleString('tr-TR')} L bagaj</span>
                ) : null}
                {m.euroNcapStars && (
                  <span className="seo-ncap">
                    <ShieldCheck size={11} /> {m.euroNcapStars}★ NCAP
                  </span>
                )}
              </div>

              <div className="seo-card__foot">
                <div>
                  <span className="seo-card__price">{TL_FMT.format(m.minPrice)}</span>
                  {m.entryCampaignPrice && (
                    <span className="seo-card__old">{TL_FMT.format(m.entryListPrice)}</span>
                  )}
                </div>
                <div className="seo-card__actions">
                  <Link
                    href={`/karsilastir?models=${encodeURIComponent(`${brandSlug}/${m.slug}`)}`}
                    className="seo-card__cmp"
                    title={`${brandName} ${m.name} karşılaştır`}
                  >
                    <GitCompareArrows size={13} />
                  </Link>
                  <Link href={`/fiyatlar/${brandSlug}/${m.slug}`} className="seo-card__cta">
                    Paketler →
                  </Link>
                </div>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

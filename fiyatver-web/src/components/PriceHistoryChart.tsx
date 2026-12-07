'use client';

import { useState, useCallback, useRef, useMemo } from 'react';
import { TrendingUp, TrendingDown, Minus, Loader2, BarChart3 } from 'lucide-react';
import useSWR from 'swr';

interface PricePoint {
  date: string;
  amount: number;
}

interface FxRates {
  eurTry: number;
  usdTry: number;
  updatedAt: string;
  source: 'live' | 'reference';
}

type CurrencyView = 'TRY' | 'EUR' | 'USD';

interface PriceHistoryChartProps {
  modelId?: string;
  trimId?: string;
  compact?: boolean;
}

const formatCurrency = (n: number, currency: CurrencyView) =>
  new Intl.NumberFormat('tr-TR', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(n);

const formatDate = (d: string) =>
  new Date(d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });

const formatDateFull = (d: string) =>
  new Date(d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });

export default function PriceHistoryChart({
  modelId,
  trimId,
  compact = true,
}: PriceHistoryChartProps) {
  const [currency, setCurrency] = useState<CurrencyView>('TRY');

  const endpoint = trimId
    ? `/api/trim-history/${trimId}`
    : modelId
      ? `/api/price-history/${modelId}`
      : null;

  const { data: resData, error, isLoading: loading } = useSWR<{ history: PricePoint[] }>(
    endpoint,
    (url: string) =>
      fetch(url).then((r) => {
        if (!r.ok) throw new Error('fetch failed');
        return r.json();
      }),
    {
      revalidateOnFocus: false,
      revalidateIfStale: false,
      dedupingInterval: 300_000,
    }
  );

  const { data: fxData } = useSWR<FxRates>(
    currency !== 'TRY' ? '/api/fx' : null,
    (url: string) => fetch(url).then((r) => r.json()),
    { revalidateOnFocus: false, dedupingInterval: 600_000 }
  );

  const divisor = useMemo(() => {
    if (currency === 'EUR') return fxData?.eurTry || 41.5;
    if (currency === 'USD') return fxData?.usdTry || 38.8;
    return 1;
  }, [currency, fxData]);

  const data = useMemo<PricePoint[]>(() => {
    const raw = resData?.history ?? [];
    if (divisor === 1) return raw;
    return raw.map((pt) => ({ date: pt.date, amount: Math.round(pt.amount / divisor) }));
  }, [resData, divisor]);

  const [tooltip, setTooltip] = useState<{ x: number; y: number; point: PricePoint } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const W = 280;
  const H = compact ? 80 : 120;
  const padTop = 10;
  const padBot = 20;
  const padLeft = W * 0.05;
  const padRight = W * 0.05;

  const chartData = useMemo(() => {
    if (data.length < 2) return null;

    const firstPrice = data[0].amount;
    const lastPrice = data[data.length - 1].amount;
    const change = lastPrice - firstPrice;
    const changePercent = firstPrice > 0 ? ((change / firstPrice) * 100).toFixed(1) : '0.0';
    const isUp = change > 0;
    const isFlat = change === 0;

    const amounts = data.map((d) => d.amount);
    const min = Math.min(...amounts);
    const max = Math.max(...amounts);
    const range = max - min || 1;

    const points = data.map((d, i) => ({
      x: padLeft + (i / (data.length - 1)) * (W - padLeft - padRight),
      y: padTop + (1 - (d.amount - min) / range) * (H - padTop - padBot),
    }));

    const linePath = points
      .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(' ');

    const areaPath = `${linePath} L${points[points.length - 1].x.toFixed(1)},${H} L${points[0].x.toFixed(1)},${H} Z`;
    const trend = isFlat ? 'flat' : isUp ? 'up' : 'down';

    return { points, linePath, areaPath, changePercent, trend, min, max, range };
  }, [data, W, H, padTop, padBot, padLeft, padRight]);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if (!svgRef.current || !chartData) return;
      const rect = svgRef.current.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const ratio = mouseX / rect.width;

      const padL = 0.05;
      const padR = 0.05;
      const normalizedRatio = Math.max(0, Math.min(1, (ratio - padL) / (1 - padL - padR)));

      const index = Math.round(normalizedRatio * (data.length - 1));
      const clampedIndex = Math.max(0, Math.min(data.length - 1, index));
      const point = data[clampedIndex];

      setTooltip({
        x: chartData.points[clampedIndex].x,
        y: chartData.points[clampedIndex].y,
        point,
      });
    },
    [data, chartData]
  );

  const handleMouseLeave = useCallback(() => setTooltip(null), []);

  if (loading) {
    return (
      <div className="ph-chart ph-chart--loading">
        <Loader2 size={14} className="ph-chart__spinner" />
        <span>Grafik yükleniyor...</span>
      </div>
    );
  }

  if (error || !chartData) {
    return (
      <div className="ph-chart ph-chart--empty">
        <BarChart3 size={14} />
        <span>{error ? 'Grafik yüklenemedi' : 'Yeterli fiyat geçmişi yok'}</span>
      </div>
    );
  }

  const { points, linePath, areaPath, changePercent, trend } = chartData;
  const gradientId = `ph-grad-${(modelId || trimId || '').replace(/[^a-zA-Z0-9]/g, '')}`;

  return (
    <div className={`ph-chart ph-chart--${trend}`}>
      <div className="ph-chart__header">
        <div className="ph-chart__title">
          <BarChart3 size={12} />
          <span>Fiyat Geçmişi</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div className="ph-fx-group" role="group" aria-label="Para birimi">
            {(['TRY', 'EUR', 'USD'] as const).map((cur) => (
              <button
                key={cur}
                type="button"
                className={`ph-fx-btn${currency === cur ? ' ph-fx-btn--on' : ''}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setCurrency(cur);
                }}
              >
                {cur === 'TRY' ? '₺' : cur === 'EUR' ? '€' : '$'}
              </button>
            ))}
          </div>

          <div className={`ph-chart__change ph-chart__change--${trend}`}>
            {trend === 'flat' ? (
              <Minus size={11} />
            ) : trend === 'up' ? (
              <TrendingUp size={11} />
            ) : (
              <TrendingDown size={11} />
            )}
            <span>{trend === 'flat' ? 'Sabit' : `%${changePercent}`}</span>
          </div>
        </div>
      </div>

      <svg
        ref={svgRef}
        className="ph-chart__svg"
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" className="ph-chart__grad-start" />
            <stop offset="100%" className="ph-chart__grad-end" />
          </linearGradient>
        </defs>

        {[0.25, 0.5, 0.75].map((ratio) => {
          const gy = padTop + ratio * (H - padTop - padBot);
          return (
            <line
              key={ratio}
              x1={padLeft}
              y1={gy}
              x2={W - padRight}
              y2={gy}
              className="ph-chart__grid-line"
            />
          );
        })}

        <path d={areaPath} fill={`url(#${gradientId})`} className="ph-chart__area" />
        <path
          d={linePath}
          fill="none"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="ph-chart__line"
        />

        <circle cx={points[0].x} cy={points[0].y} r="3" className="ph-chart__dot" />
        <circle
          cx={points[points.length - 1].x}
          cy={points[points.length - 1].y}
          r="3"
          className="ph-chart__dot ph-chart__dot--last"
        />

        {tooltip && (
          <>
            <line
              x1={tooltip.x}
              y1={padTop}
              x2={tooltip.x}
              y2={H - padBot}
              className="ph-chart__crosshair"
            />
            <circle cx={tooltip.x} cy={tooltip.y} r="4" className="ph-chart__dot-hover" />
          </>
        )}
      </svg>

      <div className="ph-chart__dates">
        <span>{formatDate(data[0].date)}</span>
        <span>
          {currency !== 'TRY' && fxData
            ? `1 ${currency} ≈ ${divisor.toFixed(2)} ₺ · `
            : ''}
          {formatDate(data[data.length - 1].date)}
        </span>
      </div>

      {tooltip && (
        <div
          className="ph-chart__tooltip"
          style={{
            left: `${(tooltip.x / W) * 100}%`,
            top: `${(tooltip.y / H) * 100}%`,
          }}
        >
          <span className="ph-chart__tooltip-price">
            {formatCurrency(tooltip.point.amount, currency)}
          </span>
          <span className="ph-chart__tooltip-date">{formatDateFull(tooltip.point.date)}</span>
        </div>
      )}

      <style jsx global>{`
        .ph-fx-group {
          display: inline-flex;
          border-radius: 8px;
          padding: 2px;
          background: var(--bg-glass-strong);
          border: 1px solid var(--border-subtle);
        }
        .ph-fx-btn {
          border: none;
          background: transparent;
          color: var(--fg-muted);
          font-size: 0.7rem;
          font-weight: 700;
          padding: 2px 6px;
          border-radius: 6px;
          cursor: pointer;
          transition: all 0.15s;
        }
        .ph-fx-btn--on {
          background: var(--fg-primary);
          color: var(--bg-main);
        }
      `}</style>
    </div>
  );
}

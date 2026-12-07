'use client';

import { useState } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import {
  HeartPulse,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Play,
  Loader2,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Car,
  Package,
  Building2,
  Cpu,
  MemoryStick,
  Clock,
  Server,
  Activity,
  Zap,
} from 'lucide-react';

interface BrandHealth {
  name: string;
  slug: string;
  modelCount: number;
  trimCount: number;
  latestPriceDate: string | null;
  status: 'ok' | 'warning' | 'error';
  warnings: string[];
}

interface HealthData {
  totalBrands: number;
  totalModels: number;
  totalTrims: number;
  okCount: number;
  warnCount: number;
  errCount: number;
  brands: BrandHealth[];
}

interface ServerMetrics {
  cpu: { pct: number; cores: number; model: string };
  memory: { totalMb: number; usedMb: number; freeMb: number; pct: number };
  uptime: { seconds: number };
  platform: string;
  nodeVersion: string;
  loadAvg: number[];
}

function formatUptime(sec: number) {
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (d > 0) return `${d}g ${h}s`;
  if (h > 0) return `${h}s ${m}dk`;
  return `${m}dk`;
}

function RadialGauge({
  pct,
  size = 72,
  stroke = 7,
  color,
  label,
  value,
}: {
  pct: number;
  size?: number;
  stroke?: number;
  color: string;
  label: string;
  value: string;
}) {
  const r = (size - stroke * 2) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - pct / 100);
  return (
    <div className="rg-wrap">
      <svg width={size} height={size} className="rg-svg">
        <circle cx={size / 2} cy={size / 2} r={r} className="rg-bg" strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={r}
          className="rg-fg"
          strokeWidth={stroke}
          stroke={color}
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="round"
          style={{ transform: 'rotate(-90deg)', transformOrigin: '50% 50%', transition: 'stroke-dashoffset 0.8s cubic-bezier(.4,0,.2,1)' }}
        />
        <text x="50%" y="46%" dominantBaseline="middle" textAnchor="middle" className="rg-pct-text">
          {pct}%
        </text>
        <text x="50%" y="68%" dominantBaseline="middle" textAnchor="middle" className="rg-lbl-text">
          {label}
        </text>
      </svg>
      <span className="rg-val">{value}</span>
    </div>
  );
}

export default function HealthClient({ data }: { data: HealthData }) {
  const [expandedBrand, setExpandedBrand] = useState<string | null>(null);

  const {
    data: metrics,
    error: metricsErr,
    isLoading: metricsLoading,
    mutate: refreshMetrics,
  } = useSWR<ServerMetrics>(
    '/api/server-metrics',
    async (url: string) => {
      const res = await fetch(url);
      if (!res.ok) throw new Error('Failed to load server metrics');
      return res.json();
    },
    { refreshInterval: 5000 }
  );
  const metricsError = Boolean(metricsErr);

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleDateString('tr-TR', {
      day: 'numeric', month: 'short', year: 'numeric',
    });
  };

  const StatusDot = ({ status }: { status: string }) => {
    const cls = status === 'ok' ? 'hl-dot--ok' : status === 'warning' ? 'hl-dot--warn' : 'hl-dot--err';
    return <span className={`hl-dot ${cls}`} />;
  };

  const healthPct = data.totalBrands > 0
    ? Math.round((data.okCount / data.totalBrands) * 100)
    : 0;

  const cpuColor = metrics
    ? metrics.cpu.pct >= 80 ? '#f87171' : metrics.cpu.pct >= 50 ? '#fbbf24' : '#4ade80'
    : '#4ade80';
  const memColor = metrics
    ? metrics.memory.pct >= 85 ? '#f87171' : metrics.memory.pct >= 60 ? '#fbbf24' : '#60a5fa'
    : '#60a5fa';

  return (
    <div className="hl" style={{ animation: 'fadeUp .4s ease both' }}>

      {/* ── Header ── */}
      <div className="hl-header">
        <div>
          <h1 className="page-title">Sistem Sağlığı</h1>
          <p className="hl-sub">Scraper durumu, veri bütünlüğü ve marka bazlı sağlık kontrolü.</p>
        </div>
        <Link href="/admin/scraper" className="hl-run-btn" style={{ textDecoration: 'none' }}>
          <Play size={16} /> Scraper Yönetimine Git
        </Link>
      </div>

      {/* ── Top Grid: Score | Stats | Server ── */}
      <div className="hl-top-grid">

        {/* ── Col 1: Health Score ── */}
        <div className="glass-panel hl-score-card">
          <div className="hl-score-header">
            <HeartPulse size={15} className="hl-ico--ok" />
            <span>Veri Sağlığı</span>
          </div>
          <div className="hl-score-body">
            <div className="hl-score-ring-wrap">
              <svg viewBox="0 0 100 100" className="hl-ring-svg">
                <circle cx="50" cy="50" r="42" className="hl-ring-bg" />
                <circle cx="50" cy="50" r="42" className="hl-ring-fg"
                  style={{
                    strokeDasharray: `${2 * Math.PI * 42}`,
                    strokeDashoffset: `${2 * Math.PI * 42 * (1 - healthPct / 100)}`,
                  }}
                />
              </svg>
              <div className="hl-ring-label">
                <span className="hl-ring-pct">{healthPct}%</span>
                <span className="hl-ring-txt">sağlıklı</span>
              </div>
            </div>
            <div className="hl-score-legend">
              <div className="hl-legend-row">
                <span className="hl-dot hl-dot--ok" />
                <span className="hl-legend-lbl">Sağlıklı</span>
                <span className="hl-legend-val">{data.okCount}</span>
              </div>
              <div className="hl-legend-row">
                <span className="hl-dot hl-dot--warn" />
                <span className="hl-legend-lbl">Uyarı</span>
                <span className="hl-legend-val">{data.warnCount}</span>
              </div>
              <div className="hl-legend-row">
                <span className="hl-dot hl-dot--err" />
                <span className="hl-legend-lbl">Hata</span>
                <span className="hl-legend-val">{data.errCount}</span>
              </div>
            </div>
          </div>
        </div>

        {/* ── Col 2: Data Stats ── */}
        <div className="hl-stats-col">
          {[
            { icon: <Building2 size={18} />, val: data.totalBrands, lbl: 'Toplam Marka', accent: '#a78bfa' },
            { icon: <Car size={18} />, val: data.totalModels.toLocaleString('tr-TR'), lbl: 'Toplam Model', accent: '#60a5fa' },
            { icon: <Package size={18} />, val: data.totalTrims.toLocaleString('tr-TR'), lbl: 'Toplam Paket', accent: '#34d399' },
          ].map((s, i) => (
            <div key={i} className="glass-panel hl-stat-card">
              <div className="hl-stat-icon" style={{ '--accent': s.accent } as React.CSSProperties}>
                {s.icon}
              </div>
              <div className="hl-stat-info">
                <span className="hl-stat-val">{s.val}</span>
                <span className="hl-stat-lbl">{s.lbl}</span>
              </div>
            </div>
          ))}
        </div>

        {/* ── Col 3: Server Metrics ── */}
        <div className="glass-panel hl-server-card">
          <div className="hl-server-header">
            <Server size={15} />
            <span>Sunucu Kaynakları</span>
            <button
              type="button"
              className="hl-refresh-mini"
              onClick={() => void refreshMetrics()}
              title="Yenile"
              aria-label="Sunucu metriklerini yenile"
            >
              <RefreshCw size={12} />
            </button>
          </div>

          {metricsLoading && (
            <div className="hl-server-loading">
              <Loader2 size={20} className="hl-spin" />
              <span>Yükleniyor...</span>
            </div>
          )}

          {metricsError && !metricsLoading && (
            <div className="hl-server-err">
              <XCircle size={15} className="hl-ico--err" />
              <span>Metrikler alınamadı</span>
            </div>
          )}

          {metrics && !metricsLoading && (
            <div className="hl-server-body">
              <div className="hl-gauges">
                <RadialGauge
                  pct={metrics.cpu.pct}
                  color={cpuColor}
                  label="CPU"
                  value={`${metrics.cpu.cores} çekirdek`}
                />
                <RadialGauge
                  pct={metrics.memory.pct}
                  color={memColor}
                  label="RAM"
                  value={`${metrics.memory.usedMb.toLocaleString('tr-TR')} / ${metrics.memory.totalMb.toLocaleString('tr-TR')} MB`}
                />
              </div>

              <div className="hl-bars">
                <div className="hl-bar-row">
                  <div className="hl-bar-label">
                    <Cpu size={12} />
                    <span>İşlemci</span>
                    <span className="hl-bar-pct" style={{ color: cpuColor }}>{metrics.cpu.pct}%</span>
                  </div>
                  <div className="hl-bar-track">
                    <div className="hl-bar-fill" style={{ width: `${metrics.cpu.pct}%`, background: cpuColor }} />
                  </div>
                </div>
                <div className="hl-bar-row">
                  <div className="hl-bar-label">
                    <MemoryStick size={12} />
                    <span>Bellek</span>
                    <span className="hl-bar-pct" style={{ color: memColor }}>{metrics.memory.pct}%</span>
                  </div>
                  <div className="hl-bar-track">
                    <div className="hl-bar-fill" style={{ width: `${metrics.memory.pct}%`, background: memColor }} />
                  </div>
                </div>
              </div>

              <div className="hl-chips">
                <div className="hl-chip">
                  <Clock size={11} />
                  <span>{formatUptime(metrics.uptime.seconds)}</span>
                  <span className="hl-chip-lbl">Çalışma</span>
                </div>
                <div className="hl-chip">
                  <Activity size={11} />
                  <span>{metrics.loadAvg[0]?.toFixed(2)}</span>
                  <span className="hl-chip-lbl">Yük</span>
                </div>
                <div className="hl-chip">
                  <Zap size={11} />
                  <span>{metrics.nodeVersion}</span>
                  <span className="hl-chip-lbl">Node</span>
                </div>
                <div className="hl-chip">
                  <Server size={11} />
                  <span>{metrics.platform}</span>
                  <span className="hl-chip-lbl">Platform</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Brand Table ── */}
      <div className="glass-panel hl-table-panel">
        <div className="hl-table-header">
          <div className="hl-table-title">
            <HeartPulse size={18} />
            <h2>Marka Bazlı Durum</h2>
          </div>
          <span className="hl-badge">{data.brands.length} marka</span>
        </div>

        <div className="hl-col-head">
          <span></span>
          <span>Marka</span>
          <span>Model</span>
          <span>Paket</span>
          <span>Son Fiyat</span>
          <span></span>
          <span></span>
        </div>

        <div className="hl-rows">
          {data.brands.map(brand => {
            const isExpanded = expandedBrand === brand.slug;

            return (
              <div key={brand.slug} className="hl-row-group">
                <div
                  className={`hl-row hl-row--${brand.status}`}
                  onClick={() => setExpandedBrand(isExpanded ? null : brand.slug)}
                >
                  <StatusDot status={brand.status} />
                  <span className="hl-row__name">{brand.name}</span>
                  <span className="hl-row__num">{brand.modelCount}</span>
                  <span className="hl-row__num">{brand.trimCount}</span>
                  <span className="hl-row__date">{formatDate(brand.latestPriceDate)}</span>
                  <span>
                    <Link
                      href="/admin/scraper"
                      className="hl-scrape-btn"
                      onClick={e => e.stopPropagation()}
                      title={`${brand.name} verilerini güncelle`}
                    >
                      <RefreshCw size={13} />
                    </Link>
                  </span>
                  <span className="hl-row__chevron">
                    {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                  </span>
                </div>

                {isExpanded && (
                  <div className="hl-detail">
                    <div className="hl-detail-inner">
                      {brand.warnings.length > 0 ? (
                        <div className="hl-warns">
                          {brand.warnings.map((w, i) => (
                            <div key={i} className="hl-warn-item">
                              <AlertTriangle size={12} className="hl-ico--warn" />
                              <span>{w}</span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="hl-ok-msg">
                          <CheckCircle2 size={12} className="hl-ico--ok" />
                          <span>Sorun bulunamadı</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {data.brands.length === 0 && (
            <div className="hl-empty">
              <HeartPulse size={36} strokeWidth={1} />
              <p>Henüz marka eklenmemiş</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

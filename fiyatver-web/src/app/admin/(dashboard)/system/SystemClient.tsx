'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ImageDown, Monitor, Moon, Pause, Play, RefreshCw, Sun } from 'lucide-react';
import { refreshStorefront } from '../actions';
import { ConfirmButton, useAdminAction } from '../_components/client';
import { Dot, Kpi, KpiStrip, Section } from '../_components/ui';

/* ─────────────── Server metrics ─────────────── */

interface Metrics {
  cpu: { pct: number; cores: number; model: string };
  memory: { totalMb: number; usedMb: number; freeMb: number; pct: number };
  uptime: { seconds: number };
  platform: string;
  nodeVersion: string;
  loadAvg: number[];
}

const POLL_MS = 15_000;
const PLATFORM_LABEL: Record<string, string> = { linux: 'Linux', win32: 'Windows', darwin: 'macOS' };

function fmtUptime(sec: number): string {
  const d = Math.floor(sec / 86_400);
  const h = Math.floor((sec % 86_400) / 3_600);
  const m = Math.floor((sec % 3_600) / 60);
  if (d > 0) return `${d} gün ${h} sa`;
  if (h > 0) return `${h} sa ${m} dk`;
  return `${Math.max(1, m)} dk`;
}

function gb(mb: number): string {
  return (mb / 1024).toLocaleString('tr-TR', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
}

function meterTone(pct: number): 'warn' | 'err' | undefined {
  if (pct > 90) return 'err';
  if (pct > 75) return 'warn';
  return undefined;
}

function clock(d: Date): string {
  return d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Europe/Istanbul' });
}

export function ServerMonitor() {
  const [data, setData] = useState<Metrics | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastAt, setLastAt] = useState<Date | null>(null);
  const [paused, setPaused] = useState(false);
  const [loading, setLoading] = useState(false);
  const inflight = useRef<AbortController | null>(null);

  const measure = useCallback(async () => {
    inflight.current?.abort();
    const ctrl = new AbortController();
    inflight.current = ctrl;
    setLoading(true);
    try {
      const res = await fetch('/api/server-metrics', { cache: 'no-store', signal: ctrl.signal });
      if (res.status === 401 || res.status === 403) throw new Error('Oturumunuz sona ermiş olabilir. Sayfayı yenileyip tekrar giriş yapın.');
      if (!res.ok) throw new Error(`Sunucu ölçümü alınamadı (${res.status}).`);
      const json = (await res.json()) as Metrics;
      setData(json);
      setError(null);
      setLastAt(new Date());
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      setError((e as Error).message && !(e instanceof TypeError) ? (e as Error).message : 'Sunucuya ulaşılamadı. Bağlantınızı kontrol edin.');
    } finally {
      if (inflight.current === ctrl) {
        inflight.current = null;
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (paused) return;
    const first = setTimeout(measure, 0);
    const t = setInterval(measure, POLL_MS);
    return () => {
      clearTimeout(first);
      clearInterval(t);
      inflight.current?.abort();
    };
  }, [paused, measure]);

  const cpuPct = data?.cpu.pct ?? 0;
  const memPct = data?.memory.pct ?? 0;
  const showLoad = data && data.platform !== 'win32' && data.loadAvg.length >= 3;

  return (
    <Section
      title="Sunucu"
      meta={data ? `${data.cpu.cores} çekirdek · ${PLATFORM_LABEL[data.platform] ?? data.platform}` : undefined}
      tools={
        <>
          <span className="fa-toolbar__count" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }} aria-live="polite">
            <Dot tone={error ? 'err' : paused ? 'muted' : 'ok'} live={!paused && !error} />
            {paused ? 'Duraklatıldı' : lastAt ? `Son ölçüm ${clock(lastAt)}` : 'Ölçülüyor…'}
          </span>
          <button
            type="button"
            className="fa-btn fa-btn--sm"
            onClick={() => setPaused((p) => !p)}
            aria-pressed={paused}
            aria-label={paused ? 'Canlı ölçümü sürdür' : 'Canlı ölçümü duraklat'}
          >
            {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
            {paused ? 'Sürdür' : 'Duraklat'}
          </button>
          <button
            type="button"
            className="fa-btn fa-btn--sm fa-btn--icon"
            onClick={() => void measure()}
            disabled={loading}
            data-busy={loading ? 'true' : undefined}
            aria-label="Şimdi ölç"
            title="Şimdi ölç"
          >
            <RefreshCw aria-hidden="true" />
          </button>
        </>
      }
    >
      {error ? (
        <div className="fa-notice" data-tone="err" role="alert">
          {error}
          {data ? ' Gösterilen değerler son başarılı ölçüme ait.' : ''}
        </div>
      ) : null}

      <KpiStrip label="Sunucu durumu">
        <Kpi
          label="İşlemci"
          value={data ? cpuPct.toLocaleString('tr-TR') : '—'}
          unit={data ? '%' : undefined}
          tone={data && cpuPct > 75 ? (cpuPct > 90 ? 'up' : 'warn') : undefined}
          sub={data ? data.cpu.model.replace(/\s+/g, ' ').trim() : 'Ölçülüyor'}
        />
        <Kpi
          label="Bellek"
          value={data ? `${gb(data.memory.usedMb)} / ${gb(data.memory.totalMb)}` : '—'}
          unit={data ? 'GB' : undefined}
          tone={data && memPct > 75 ? (memPct > 90 ? 'up' : 'warn') : undefined}
          sub={data ? `%${memPct} dolu · ${gb(data.memory.freeMb)} GB boş` : 'Ölçülüyor'}
        />
        <Kpi label="Çalışma süresi" value={data ? fmtUptime(data.uptime.seconds) : '—'} sub="Sunucu son açılışından beri" />
        <Kpi label="Node sürümü" value={data ? data.nodeVersion : '—'} sub={data ? PLATFORM_LABEL[data.platform] ?? data.platform : 'Ölçülüyor'} />
      </KpiStrip>

      <div className="fa-grid-2 fa-grid-2--even" style={{ gap: 20 }}>
        <div className="fa-field">
          <span className="fa-field__label" style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>İşlemci kullanımı</span>
            <span>{data ? `%${cpuPct}` : '—'}</span>
          </span>
          <div
            className="fa-meter"
            data-tone={data ? meterTone(cpuPct) : undefined}
            role="meter"
            aria-label="İşlemci kullanımı"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={cpuPct}
          >
            <span style={{ width: `${cpuPct}%` }} />
          </div>
          {showLoad ? (
            <span className="fa-field__hint">
              Yük ortalaması (1 / 5 / 15 dk): {data.loadAvg.slice(0, 3).map((v) => v.toLocaleString('tr-TR', { maximumFractionDigits: 2 })).join(' · ')}
            </span>
          ) : null}
        </div>
        <div className="fa-field">
          <span className="fa-field__label" style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Bellek kullanımı</span>
            <span>{data ? `%${memPct}` : '—'}</span>
          </span>
          <div
            className="fa-meter"
            data-tone={data ? meterTone(memPct) : undefined}
            role="meter"
            aria-label="Bellek kullanımı"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={memPct}
          >
            <span style={{ width: `${memPct}%` }} />
          </div>
          <span className="fa-field__hint">%75 üzeri sarı, %90 üzeri kırmızı gösterilir. Değerler 15 saniyede bir yenilenir.</span>
        </div>
      </div>
    </Section>
  );
}

/* ─────────────── Storefront ─────────────── */

export function StorefrontRefresh() {
  const { run, pending } = useAdminAction();
  return (
    <button
      type="button"
      className="fa-btn"
      disabled={pending}
      data-busy={pending ? 'true' : undefined}
      onClick={() => run(() => refreshStorefront(), { success: 'Vitrin yenilendi' })}
    >
      <RefreshCw aria-hidden="true" />
      {pending ? 'Yenileniyor…' : 'Vitrini şimdi yenile'}
    </button>
  );
}

/* ─────────────── Image optimisation ─────────────── */

interface OptimizeStats {
  checked: number;
  optimized: number;
  failed: number;
}

export function ImageOptimizer({ pending: waiting }: { pending: number }) {
  const router = useRouter();
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<{ tone: 'ok' | 'err' | 'warn'; text: string } | null>(null);

  const optimize = async () => {
    setRunning(true);
    setResult(null);
    try {
      const res = await fetch('/api/admin/system/optimize-images', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const body = (await res.json().catch(() => null)) as { stats?: OptimizeStats; error?: string } | null;
      if (!res.ok || !body?.stats) {
        const msg =
          res.status === 401
            ? 'Oturumunuz sona ermiş. Sayfayı yenileyip tekrar giriş yapın.'
            : res.status === 403
              ? 'İstek güvenlik kontrolünden geçemedi. Sayfayı yenileyip tekrar deneyin.'
              : body?.error && res.status === 500
                ? body.error
                : `Görseller dönüştürülemedi (${res.status}).`;
        setResult({ tone: 'err', text: msg });
        return;
      }
      const { checked, optimized, failed } = body.stats;
      if (checked === 0) {
        setResult({ tone: 'ok', text: 'Dönüştürülecek görsel kalmadı; tüm model görselleri zaten optimize.' });
      } else {
        setResult({
          tone: failed > 0 ? (optimized > 0 ? 'warn' : 'err') : 'ok',
          text: `${checked} görsel incelendi: ${optimized} dönüştürüldü${failed > 0 ? `, ${failed} dönüştürülemedi (adres erişilemez veya desteklenmeyen biçim)` : ''}.`,
        });
      }
      router.refresh();
    } catch {
      setResult({ tone: 'err', text: 'Sunucuya ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin.' });
    } finally {
      setRunning(false);
    }
  };

  return (
    <>
      {result ? (
        <div className="fa-notice" data-tone={result.tone} role="status">
          {result.text}
        </div>
      ) : null}
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        {running ? (
          <button type="button" className="fa-btn" disabled data-busy="true">
            <RefreshCw aria-hidden="true" />
            Dönüştürülüyor…
          </button>
        ) : (
          <ConfirmButton
            danger={false}
            className="fa-btn"
            title="Görseller dönüştürülsün mü?"
            description={
              <>
                Harici adresten gelen en fazla 5 model görseli indirilir, küçültülüp WebP biçimine çevrilir ve kendi sunucumuza yüklenir. Başarılı olan
                modellerin görsel adresi yeni dosyayla değiştirilir. İşlem bir dakika kadar sürebilir; sayfadan ayrılmayın.
              </>
            }
            confirmLabel="Dönüştürmeyi başlat"
            onConfirm={() => {
              void optimize();
            }}
          >
            <ImageDown aria-hidden="true" />
            {waiting > 0 ? 'Sıradaki 5 görseli dönüştür' : 'Görselleri kontrol et'}
          </ConfirmButton>
        )}
      </div>
    </>
  );
}

/* ─────────────── Theme ─────────────── */

type ThemeMode = 'dark' | 'light' | 'system';
const STORAGE_KEY = 'theme-mode';

function systemTheme(): 'dark' | 'light' {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyTheme(mode: ThemeMode) {
  document.documentElement.setAttribute('data-theme', mode === 'system' ? systemTheme() : mode);
  try {
    if (mode === 'system') localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    /* storage blocked */
  }
  window.dispatchEvent(new CustomEvent('theme-mode-change', { detail: mode }));
}

export function ThemeChoice() {
  const [mode, setMode] = useState<ThemeMode | null>(null);

  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(STORAGE_KEY);
    } catch {
      /* storage blocked */
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the stored preference after hydration
    setMode(stored === 'light' || stored === 'dark' ? stored : 'system');
  }, []);

  useEffect(() => {
    if (mode !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => document.documentElement.setAttribute('data-theme', mq.matches ? 'dark' : 'light');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [mode]);

  const choose = (next: ThemeMode) => {
    setMode(next);
    applyTheme(next);
  };

  const options: Array<{ value: ThemeMode; label: string; icon: React.ReactNode }> = [
    { value: 'dark', label: 'Koyu', icon: <Moon size={14} aria-hidden="true" /> },
    { value: 'light', label: 'Açık', icon: <Sun size={14} aria-hidden="true" /> },
    { value: 'system', label: 'Sistem', icon: <Monitor size={14} aria-hidden="true" /> },
  ];

  return (
    <div className="fa-seg" role="group" aria-label="Tema">
      {options.map((o) => (
        <button key={o.value} type="button" className="fa-seg__item" aria-pressed={mode === o.value} onClick={() => choose(o.value)}>
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}

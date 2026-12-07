'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState } from 'react';
import { CircleStop, Database, Play, RefreshCw, TerminalSquare, X } from 'lucide-react';
import { useToast } from '@/components/Toast';
import { Topbar } from '../_components/AdminShell';
import { BrandMark } from '../_components/BrandMark';
import { Badge, Dot, Empty, Kpi, KpiStrip, Section, Verdict, type Tone } from '../_components/ui';
import { fmtAgo, fmtDateShort, fmtDateTime, fmtNum, fmtTime } from '../_lib/format';
import type { ScraperRow, ScraperState, SyncRun } from '../_lib/sync';

export interface SyncBrandRow extends ScraperRow {
  brandId: string | null;
  brandName: string;
  brandSlug: string;
  activeTrims: number | null;
}

type Mode = 'all' | 'single' | 'import_only';
type Phase = 'idle' | 'scraping' | 'importing' | 'done' | 'error';

interface LogLine {
  id: number;
  text: string;
  kind?: 'ok' | 'err' | 'import';
}

const STATE_META: Record<ScraperState, { label: string; tone: 'ok' | 'err' | 'warn' | 'outline'; dot: Tone }> = {
  ok: { label: 'Güncel', tone: 'ok', dot: 'ok' },
  err: { label: 'Hata', tone: 'err', dot: 'err' },
  stale: { label: 'Güncel değil', tone: 'warn', dot: 'warn' },
  never: { label: 'Veri yok', tone: 'outline', dot: 'muted' },
};

const SOURCE_LABEL: Record<string, string> = { timer: 'Otomatik', panel: 'Panelden', manual: 'Elle' };

export function SyncWorkspace({
  rows,
  history,
  counts,
  lastDataAt,
  nextRunAt,
  scheduleLabel,
}: {
  rows: SyncBrandRow[];
  history: SyncRun[];
  counts: { total: number; ok: number; err: number; stale: number; never: number };
  lastDataAt: string | null;
  nextRunAt: string;
  scheduleLabel: string;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [filter, setFilter] = useState<'' | ScraperState>('');
  const [query, setQuery] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [runLabel, setRunLabel] = useState('');
  const [runningScript, setRunningScript] = useState<string | null>(null);
  const [total, setTotal] = useState(0);
  const [done, setDone] = useState(0);
  const [lines, setLines] = useState<LogLine[]>([]);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const consoleRef = useRef<HTMLDivElement>(null);
  const lineId = useRef(0);

  const busy = phase === 'scraping' || phase === 'importing';

  const push = (text: string, kind?: LogLine['kind']) => {
    lineId.current += 1;
    const entry = { id: lineId.current, text, kind };
    setLines((prev) => (prev.length > 600 ? [...prev.slice(-500), entry] : [...prev, entry]));
    requestAnimationFrame(() => {
      const el = consoleRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    });
  };

  const start = async (mode: Mode, script?: string, label?: string) => {
    if (busy) return;
    setLines([]);
    setDone(0);
    setTotal(mode === 'all' ? counts.total : 1);
    setPhase(mode === 'import_only' ? 'importing' : 'scraping');
    setRunLabel(label ?? (mode === 'all' ? 'Tüm markalar güncelleniyor' : 'Mevcut veriler aktarılıyor'));
    setRunningScript(script ?? null);
    setConsoleOpen(true);

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    let finalPhase: Phase = 'error';
    try {
      const res = await fetch('/api/admin/scraper/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, script }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? `Sunucu ${res.status} döndürdü.`);
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      for (;;) {
        const { value, done: streamDone } = await reader.read();
        if (streamDone) break;
        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split('\n\n');
        buffer = chunks.pop() ?? '';
        for (const chunk of chunks) {
          const ev = /^event: (.+)$/m.exec(chunk)?.[1];
          const raw = /^data: (.+)$/m.exec(chunk)?.[1];
          if (!ev || raw === undefined) continue;
          let data = '';
          try {
            data = JSON.parse(raw) as string;
          } catch {
            data = raw;
          }
          switch (ev) {
            case 'total':
              setTotal(Number(data) || 0);
              break;
            case 'progress':
              setDone((d) => d + 1);
              push(data, 'ok');
              break;
            case 'log':
              push(data, data.includes('[HATA]') ? 'err' : data.includes('[BAŞARILI]') ? 'ok' : undefined);
              if (data.includes('veritabanı') || data.includes('PostgreSQL')) setPhase('importing');
              break;
            case 'import_log':
              setPhase('importing');
              push(data, 'import');
              break;
            case 'done':
              push(data, 'ok');
              finalPhase = 'done';
              break;
            case 'error':
              push(data, 'err');
              finalPhase = 'error';
              break;
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') push((err as Error).message || 'Bağlantı kesildi.', 'err');
      else push('İşlem durduruldu.', 'err');
    } finally {
      abortRef.current = null;
      setPhase(finalPhase);
      setRunningScript(null);
      if (finalPhase === 'done') {
        showToast(label ? `${label} tamamlandı` : 'Fiyat güncellemesi tamamlandı', 'success');
      } else {
        showToast('Güncelleme tamamlanamadı. Ayrıntılar kayıt penceresinde.', 'error');
      }
      router.refresh();
    }
  };

  const stop = async () => {
    try {
      await fetch('/api/admin/scraper/stop', { method: 'POST' });
    } catch {
      /* ignore */
    }
    abortRef.current?.abort();
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    return rows.filter((r) => (!filter || r.state === filter) && (!q || r.brandName.toLocaleLowerCase('tr-TR').includes(q)));
  }, [rows, filter, query]);

  let tone: Tone = 'ok';
  let title = 'Tüm tarayıcılar çalışıyor';
  if (counts.err > 0) {
    tone = 'err';
    title = `${counts.err} marka son taramada güncellenemedi`;
  } else if (counts.stale > 0) {
    tone = 'warn';
    title = `${counts.stale} markanın verisi güncel değil`;
  } else if (!lastDataAt) {
    tone = 'muted';
    title = 'Henüz tarama yapılmadı';
  }

  const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;

  return (
    <>
      <Topbar
        title="Fiyat senkronizasyonu"
        meta={`${scheduleLabel} otomatik çalışır`}
        actions={
          busy ? (
            <button type="button" className="fa-btn fa-btn--danger" onClick={stop}>
              <CircleStop aria-hidden="true" />
              <span className="fa-btn__label">Durdur</span>
            </button>
          ) : (
            <>
              <button type="button" className="fa-btn" onClick={() => start('import_only', undefined, 'Mevcut veriler aktarıldı')} title="Tarama yapmadan son indirilen verileri veritabanına işler">
                <Database aria-hidden="true" />
                <span className="fa-btn__label">Sadece aktar</span>
              </button>
              <button type="button" className="fa-btn fa-btn--primary" onClick={() => start('all')}>
                <RefreshCw aria-hidden="true" />
                <span className="fa-btn__label">Tüm markaları güncelle</span>
              </button>
            </>
          )
        }
      />
      <div className="fa-canvas">
        {consoleOpen ? (
          <section className="fa-panel" aria-live="polite">
            <div className="fa-panel__head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                <Dot tone={phase === 'error' ? 'err' : phase === 'done' ? 'ok' : 'info'} live={busy} />
                <h2 className="fa-panel__title">
                  {busy ? runLabel : phase === 'done' ? 'Güncelleme tamamlandı' : 'Güncelleme tamamlanamadı'}
                </h2>
                {busy ? (
                  <span style={{ color: 'var(--fa-ink-3)', fontSize: 12.5 }}>
                    {phase === 'importing' ? 'Veritabanına aktarılıyor…' : `${done}/${total} tarayıcı tamamlandı`}
                  </span>
                ) : null}
              </div>
              {!busy ? (
                <button type="button" className="fa-btn fa-btn--ghost fa-btn--icon fa-btn--sm" onClick={() => setConsoleOpen(false)} aria-label="Kayıt penceresini kapat">
                  <X aria-hidden="true" />
                </button>
              ) : null}
            </div>
            <div className="fa-panel__body">
              <div className="fa-meter" data-tone={phase === 'error' ? 'err' : undefined}>
                <span style={{ width: `${phase === 'done' ? 100 : phase === 'importing' ? Math.max(pct, 92) : pct}%` }} />
              </div>
              <div className="fa-console" ref={consoleRef} role="log">
                {lines.length === 0 ? <span>Başlatılıyor…</span> : null}
                {lines.map((l) => (
                  <div key={l.id} data-k={l.kind}>
                    {l.text}
                  </div>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        <Verdict
          tone={tone}
          title={title}
          summary={[
            lastDataAt ? `Son başarılı veri ${fmtAgo(lastDataAt)}` : null,
            `Sonraki otomatik tarama ${fmtDateShort(nextRunAt)} ${fmtTime(nextRunAt)}`,
          ]
            .filter(Boolean)
            .join(' · ')}
        />

        <KpiStrip>
          <Kpi label="Marka tarayıcısı" value={fmtNum(counts.total)} sub="Resmi distribütör listeleri" />
          <Kpi label="Güncel" value={fmtNum(counts.ok)} tone={counts.ok === counts.total ? 'down' : undefined} sub="Son 30 saat içinde veri geldi" />
          <Kpi label="Hata veren" value={fmtNum(counts.err)} tone={counts.err ? 'up' : undefined} sub={counts.err ? 'Aşağıda ayrıntılar var' : 'Sorun yok'} />
          <Kpi label="Güncel olmayan" value={fmtNum(counts.stale + counts.never)} tone={counts.stale ? 'warn' : undefined} sub="30 saatten eski veya hiç veri yok" />
        </KpiStrip>

        <Section
          title="Markalar"
          meta={`${fmtNum(filtered.length)} / ${fmtNum(rows.length)}`}
          tools={
            <>
              <label className="fa-search" style={{ maxWidth: 240 }}>
                <input className="fa-input" type="search" placeholder="Marka ara…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Marka ara" />
              </label>
              <div className="fa-seg" role="group" aria-label="Duruma göre filtrele">
                {(
                  [
                    ['', 'Tümü', rows.length],
                    ['err', 'Hatalı', counts.err],
                    ['stale', 'Güncel değil', counts.stale],
                    ['ok', 'Güncel', counts.ok],
                  ] as const
                ).map(([v, label, n]) => (
                  <button key={v || 'all'} type="button" className="fa-seg__item" aria-pressed={filter === v} onClick={() => setFilter(v)}>
                    {label} <span className="fa-seg__n">{n}</span>
                  </button>
                ))}
              </div>
            </>
          }
        >
          {filtered.length === 0 ? (
            <Empty title="Bu filtreye uyan marka yok" text="Filtreyi değiştirin veya aramayı temizleyin." />
          ) : (
            <div className="fa-table-wrap">
              <table className="fa-table">
                <thead>
                  <tr>
                    <th>Marka</th>
                    <th>Durum</th>
                    <th>Son başarılı veri</th>
                    <th className="num">Listedeki satır</th>
                    <th className="num">Satıştaki paket</th>
                    <th className="num">Süre</th>
                    <th>Son hata</th>
                    <th className="actions">
                      <span className="fa-sr">İşlem</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => {
                    const meta = STATE_META[r.state];
                    const isRunning = runningScript === r.file;
                    const freshest = r.lastSuccessAt ?? r.dataUpdatedAt;
                    return (
                      <tr key={r.file}>
                        <td>
                          <span className="fa-cell-main">
                            <BrandMark name={r.brandName} slug={r.brandSlug} />
                            <span className="fa-cell-copy">
                              {r.brandId ? (
                                <a className="fa-cell-title" href={`/admin/brands/${r.brandId}`}>
                                  {r.brandName}
                                </a>
                              ) : (
                                <span className="fa-cell-title">{r.brandName}</span>
                              )}
                              <span className="fa-cell-sub" style={{ fontFamily: 'var(--fa-mono)', fontSize: 11 }}>
                                {r.file}
                              </span>
                            </span>
                          </span>
                        </td>
                        <td>
                          {isRunning ? (
                            <Badge tone="info">
                              <Dot tone="info" live /> Taranıyor
                            </Badge>
                          ) : (
                            <Badge tone={meta.tone}>{meta.label}</Badge>
                          )}
                          {r.retried && r.state === 'ok' ? (
                            <span className="fa-cell-sub" style={{ display: 'block', marginTop: 2 }}>
                              İkinci denemede başarılı
                            </span>
                          ) : null}
                        </td>
                        <td className="nowrap" title={freshest ? fmtDateTime(freshest) : undefined}>
                          {freshest ? fmtAgo(freshest) : <span className="muted">—</span>}
                        </td>
                        <td className="num">{fmtNum(r.rows)}</td>
                        <td className="num">{fmtNum(r.activeTrims)}</td>
                        <td className="num muted">{r.durationSec !== null ? `${r.durationSec.toLocaleString('tr-TR')} sn` : '—'}</td>
                        <td style={{ maxWidth: 320 }}>
                          {r.error ? (
                            <span className="fa-cell-sub" style={{ color: 'var(--fa-up)', whiteSpace: 'normal' }} title={r.error}>
                              {r.error.length > 120 ? `${r.error.slice(0, 120)}…` : r.error}
                            </span>
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                        <td className="actions">
                          <button
                            type="button"
                            className="fa-btn fa-btn--sm"
                            disabled={busy}
                            onClick={() => start('single', r.file, `${r.brandName} güncellendi`)}
                            aria-label={`${r.brandName} fiyatlarını şimdi tara`}
                          >
                            <Play aria-hidden="true" />
                            Tara
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        <Section title="Çalışma geçmişi" meta={history.length ? `Son ${history.length} çalışma` : undefined}>
          {history.length === 0 ? (
            <Empty
              icon={<TerminalSquare aria-hidden="true" />}
              title="Henüz kayıtlı çalışma yok"
              text="Otomatik tarama veya panelden başlatılan her güncelleme burada kaynağı, süresi ve sonucuyla listelenir."
            />
          ) : (
            <div className="fa-table-wrap">
              <table className="fa-table">
                <thead>
                  <tr>
                    <th>Başlangıç</th>
                    <th>Kaynak</th>
                    <th>Kapsam</th>
                    <th className="num">Süre</th>
                    <th>Sonuç</th>
                    <th>Hata verenler</th>
                  </tr>
                </thead>
                <tbody>
                  {history.slice(0, 15).map((h) => {
                    const dur = (new Date(h.finishedAt).getTime() - new Date(h.startedAt).getTime()) / 1000;
                    const allOk = h.failed.length === 0;
                    return (
                      <tr key={h.startedAt + h.scope}>
                        <td className="nowrap">{fmtDateTime(h.startedAt)}</td>
                        <td>
                          <Badge tone="outline">{SOURCE_LABEL[h.source] ?? h.source}</Badge>
                        </td>
                        <td className="muted">{h.scope === 'all' ? 'Tüm markalar' : h.scope.replace(/_scraper\.py/g, '').replace(/,/g, ', ')}</td>
                        <td className="num muted">{Number.isFinite(dur) ? `${Math.round(dur / 6) / 10} dk` : '—'}</td>
                        <td>
                          <Badge tone={allOk ? 'ok' : h.succeeded === 0 ? 'err' : 'warn'}>
                            {h.succeeded}/{h.total} başarılı
                          </Badge>
                        </td>
                        <td className="muted" style={{ maxWidth: 360 }}>
                          {allOk ? '—' : h.failed.map((f) => f.name.replace(/_scraper\.py$/, '')).join(', ')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      </div>
    </>
  );
}

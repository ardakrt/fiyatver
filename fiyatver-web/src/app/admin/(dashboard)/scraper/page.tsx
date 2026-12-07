'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import useSWR from 'swr';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Loader2,
  Play,
  RefreshCw,
  Search,
  Square,
  X,
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';

interface ScraperStreamEvent {
  event: string;
  data: string;
}

interface ScraperListPayload {
  scripts: Array<{ file: string; label: string }>;
  count: number;
}

type RunMode = 'all' | 'single' | 'import_only';

function scriptFileToSlug(file: string): string {
  const base = file.replace(/_scraper\.py$/, '').replace(/_/g, '-');
  if (base === 'mercedes') return 'mercedes-benz';
  return base;
}

function parseScraperEvents(buffer: string): { events: ScraperStreamEvent[]; rest: string } {
  const events: ScraperStreamEvent[] = [];
  let remaining = buffer;

  while (true) {
    const boundaryIndex = remaining.indexOf('\n\n');
    if (boundaryIndex === -1) break;

    const rawEvent = remaining.slice(0, boundaryIndex);
    remaining = remaining.slice(boundaryIndex + 2);

    let eventName = 'message';
    const dataLines: string[] = [];

    for (const line of rawEvent.split('\n')) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trimStart());
      }
    }

    if (dataLines.length > 0) {
      events.push({ event: eventName, data: dataLines.join('\n') });
    }
  }

  return { events, rest: remaining };
}

interface LogEntry {
  text: string;
  time: string;
  level: 'info' | 'ok' | 'db' | 'err';
}

function classifyLogLevel(text: string): LogEntry['level'] {
  if (text.includes('HATA') || text.includes('ERROR') || text.includes('KARANTİNA')) {
    return 'err';
  }
  if (text.includes('BAŞARILI') || text.includes('TAMAMLANDI')) {
    return 'ok';
  }
  if (text.includes('[DB]') || text.includes('YENİ FİYAT') || text.includes('Okunuyor:')) {
    return 'db';
  }
  return 'info';
}

function makeLogEntry(text: string): LogEntry {
  return {
    text,
    time: new Date().toTimeString().slice(0, 8),
    level: classifyLogLevel(text),
  };
}

export default function ScraperManagementPage() {
  const { data: scriptData } = useSWR<ScraperListPayload>(
    '/api/admin/scraper/run',
    (url: string) => fetch(url).then((r) => r.json()),
    { revalidateOnFocus: false }
  );

  const scripts = useMemo(() => scriptData?.scripts ?? [], [scriptData]);

  const [brandQuery, setBrandQuery] = useState('');
  const [runningLabel, setRunningLabel] = useState<string>('Tüm Markalar');
  const [activeFile, setActiveFile] = useState<string | null>(null);
  const [status, setStatus] = useState<'IDLE' | 'FETCHING' | 'IMPORTING' | 'DONE' | 'ERROR'>('IDLE');
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [onlyErrors, setOnlyErrors] = useState(false);
  const [copied, setCopied] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 42 });

  const logEndRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const stopRequestedRef = useRef(false);

  const isRunning = status === 'FETCHING' || status === 'IMPORTING';

  const filteredScripts = useMemo(() => {
    const q = brandQuery.trim().toLowerCase();
    if (!q) return scripts;
    return scripts.filter((s) => s.label.toLowerCase().includes(q));
  }, [scripts, brandQuery]);

  const appendLog = (text: string) => {
    setLogs((prev) => [...prev, makeLogEntry(text)]);
  };

  const stopSync = async () => {
    if (!isRunning) return;
    stopRequestedRef.current = true;
    abortControllerRef.current?.abort();
    setStatus('IDLE');
    setActiveFile(null);
    appendLog('İşlem yönetici tarafından durduruldu.');
    try {
      await fetch('/api/admin/scraper/stop', { method: 'POST' });
    } catch {
      // ignore
    }
  };

  const handleScraperEvent = (eventName: string, rawData: string) => {
    let data = rawData;
    try {
      data = JSON.parse(rawData) as string;
    } catch {
      data = rawData;
    }

    if (eventName === 'log') {
      appendLog(data);
      return;
    }

    if (eventName === 'total') {
      const total = Number.parseInt(data, 10);
      if (!Number.isNaN(total) && total > 0) {
        setProgress((prev) => ({ ...prev, total }));
      }
      return;
    }

    if (eventName === 'progress') {
      appendLog(data);
      setProgress((prev) => ({ ...prev, current: Math.min(prev.total, prev.current + 1) }));
      return;
    }

    if (eventName === 'import_log') {
      setStatus('IMPORTING');
      appendLog(`Katalog kaydı: ${data}`);
      return;
    }

    if (eventName === 'done') {
      setStatus('DONE');
      setActiveFile(null);
      appendLog('Fiyat listesi aktarımı ve vitrin yenilemesi tamamlandı.');
      return;
    }

    if (eventName === 'error') {
      setStatus('ERROR');
      setActiveFile(null);
      appendLog(`HATA: ${data || 'Beklenmeyen durum oluştu'}`);
    }
  };

  const readScraperStream = async (stream: ReadableStream<Uint8Array>, signal: AbortSignal) => {
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (!signal.aborted) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
        const parsed = parseScraperEvents(buffer);
        buffer = parsed.rest;

        for (const event of parsed.events) {
          handleScraperEvent(event.event, event.data);
        }
      }
    } finally {
      reader.releaseLock();
    }
  };

  const runJob = async (mode: RunMode, scriptFile?: string, label?: string) => {
    if (isRunning) return;
    if (mode === 'single' && !scriptFile) return;

    stopRequestedRef.current = false;
    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    const initialTotal = mode === 'all' ? scripts.length || 42 : 1;
    setRunningLabel(
      mode === 'all'
        ? 'Tüm Markalar'
        : mode === 'import_only'
          ? 'Son İndirilen Listelerin Yayına Alınması'
          : `${label || 'Seçili Marka'} Resmi Listesi`
    );
    setActiveFile(scriptFile ?? null);
    setStatus(mode === 'import_only' ? 'IMPORTING' : 'FETCHING');
    setLogs([
      makeLogEntry(
        mode === 'all'
          ? 'Tüm distribütörler için resmi fiyat okuma işlemi başlatıldı.'
          : mode === 'import_only'
            ? 'İndirilen fiyat tabloları veritabanına aktarılıyor.'
            : `${label} resmi fiyat listesi kontrol ediliyor.`
      ),
    ]);
    setProgress({ current: 0, total: initialTotal });

    try {
      const response = await fetch('/api/admin/scraper/run', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
        },
        body: JSON.stringify({
          mode,
          ...(mode === 'single' && scriptFile ? { script: scriptFile } : {}),
        }),
        signal: abortController.signal,
      });

      if (!response.ok) {
        let errText = `Bağlantı hatası (${response.status})`;
        try {
          const j = (await response.json()) as { error?: string };
          if (j.error) errText = j.error;
        } catch {
          // ignore
        }
        throw new Error(errText);
      }

      if (!response.body) {
        throw new Error('Canlı işlem akışı başlatılamadı.');
      }

      await readScraperStream(response.body, abortController.signal);

      if (!stopRequestedRef.current) {
        setStatus((cur) => (cur === 'ERROR' || cur === 'DONE' ? cur : 'DONE'));
      }
    } catch (error) {
      if (abortController.signal.aborted || stopRequestedRef.current) return;
      const message = error instanceof Error ? error.message : 'Bilinmeyen hata';
      setStatus('ERROR');
      appendLog(`HATA: ${message}`);
    } finally {
      setActiveFile(null);
      if (abortControllerRef.current === abortController) {
        abortControllerRef.current = null;
      }
    }
  };

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  const visibleLogs = useMemo(
    () => (onlyErrors ? logs.filter((l) => l.level === 'err') : logs),
    [logs, onlyErrors]
  );

  const progressRatio = Math.min(
    1,
    progress.total > 0 ? progress.current / progress.total : 0
  );

  const handleCopyLogs = async () => {
    if (logs.length === 0) return;
    try {
      await navigator.clipboard.writeText(
        logs.map((l) => `[${l.time}] ${l.text}`).join('\n')
      );
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="adm-page">
      {/* Header */}
      <header className="adm-page-head">
        <div>
          <h1 className="adm-title">Resmi Fiyat Listesi Güncelleme</h1>
          <p className="adm-subtitle">
            Distribütörlerin resmi web sitelerindeki güncel binek, hafif ticari ve opsiyon fiyatlarını tek tıkla çekin. Anormal fiyat farkları otomatik güvenlik süzgecinden geçerek yayına alınır.
          </p>
        </div>

        <div className="adm-head-actions">
          {isRunning ? (
            <button type="button" onClick={stopSync} className="adm-btn adm-btn--danger">
              <Square size={14} />
              <span>Güncellemeyi Durdur</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => void runJob('import_only')}
                className="adm-btn"
              >
                <Database size={15} />
                <span>İndirilen Verileri Yayına İşle</span>
              </button>
              <button
                type="button"
                onClick={() => void runJob('all')}
                className="adm-btn adm-btn--primary"
              >
                <Play size={15} />
                <span>Tüm Markaları Güncelle ({scripts.length || 42})</span>
              </button>
            </>
          )}
        </div>
      </header>

      {/* Live Status & Step Progress Sheet */}
      {(status !== 'IDLE' || logs.length > 0) && (
        <section className="adm-sheet">
          <div className="adm-sheet__head">
            <div>
              <h2 className="adm-sheet__title">
                {isRunning ? (
                  <Loader2 size={16} className="adm-spin" />
                ) : status === 'DONE' ? (
                  <CheckCircle2 size={16} style={{ color: 'var(--adm-accent)' }} />
                ) : status === 'ERROR' ? (
                  <AlertTriangle size={16} style={{ color: 'var(--adm-danger)' }} />
                ) : (
                  <RefreshCw size={16} />
                )}
                <span>{runningLabel}</span>
              </h2>
              <p className="adm-sheet__sub">
                {status === 'FETCHING' &&
                  `Adım 1/2: Resmi distribütör fiyat tablosu okunuyor (${progress.current}/${progress.total})`}
                {status === 'IMPORTING' &&
                  'Adım 2/2: Fiyatlar karşılaştırılıyor, veritabanına yazılıyor ve vitrin yenileniyor'}
                {status === 'DONE' &&
                  'İşlem başarıyla tamamlandı. Güncel fiyatlar canlı sitede yayında.'}
                {status === 'ERROR' &&
                  'İşlem sırasında uyarı veya bağlantı hatası oluştu; aşağıdaki kaydı inceleyin.'}
                {status === 'IDLE' && 'Son güncelleme özeti'}
              </p>
            </div>

            <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
              <button
                type="button"
                className={`adm-btn adm-btn--sm${onlyErrors ? ' adm-btn--danger' : ''}`}
                onClick={() => setOnlyErrors((v) => !v)}
              >
                {onlyErrors ? 'Tüm Adımları Göster' : 'Sadece Hataları Göster'}
              </button>
              <button
                type="button"
                className="adm-btn adm-btn--sm"
                onClick={() => void handleCopyLogs()}
              >
                {copied ? <Check size={13} /> : <Copy size={13} />}
                <span>{copied ? 'Kopyalandı' : 'Kaydı Kopyala'}</span>
              </button>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="sc-bar-wrap">
            <div
              className="sc-bar-fill"
              style={{
                transform: `scaleX(${status === 'DONE' ? 1 : Math.max(0.04, progressRatio)})`,
              }}
            />
          </div>

          {/* Readable Step Feed */}
          <div className="sc-feed">
            {visibleLogs.length === 0 ? (
              <div style={{ padding: '1rem', fontSize: '0.82rem', color: 'var(--adm-ink-3)' }}>
                Gösterilecek hata kaydı bulunmuyor.
              </div>
            ) : (
              visibleLogs.map((entry, idx) => (
                <div key={idx} className={`sc-feed__row sc-feed__row--${entry.level}`}>
                  <span className="sc-feed__time">{entry.time}</span>
                  <span className="sc-feed__txt">{entry.text}</span>
                </div>
              ))
            )}
            <div ref={logEndRef} />
          </div>
        </section>
      )}

      {/* Brand-by-Brand Visual Sync Grid */}
      <section className="adm-sheet">
        <div className="adm-sheet__head">
          <div>
            <h2 className="adm-sheet__title">Marka Bazlı Hızlı Fiyat Çekme</h2>
            <p className="adm-sheet__sub">
              Tüm markaları beklemek yerine yalnızca fiyat değiştirdiğini bildiğiniz markayı saniyeler içinde güncelleyin.
            </p>
          </div>

          <div className="adm-search" style={{ minWidth: 240, maxWidth: 320 }}>
            <Search size={14} />
            <input
              type="text"
              placeholder="Marka ara (örn. Renault, Togg)..."
              aria-label="Güncellenecek markayı ara"
              value={brandQuery}
              onChange={(e) => setBrandQuery(e.target.value)}
              className="adm-search__input"
            />
            {brandQuery && (
              <button
                type="button"
                className="adm-search__clear"
                onClick={() => setBrandQuery('')}
                aria-label="Aramayı temizle"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        <div className="adm-sheet__body">
          {filteredScripts.length === 0 ? (
            <div className="adm-empty">
              <p className="adm-empty__title">Eşleşen marka bulunamadı</p>
            </div>
          ) : (
            <div className="sc-brand-grid">
              {filteredScripts.map((s) => {
                const slug = scriptFileToSlug(s.file);
                const isThisRunning = isRunning && activeFile === s.file;
                return (
                  <div key={s.file} className="sc-brand-card">
                    <div className="sc-brand-card__left">
                      <div className="sc-brand-card__logo">
                        <BrandLogo name={s.label} slug={slug} />
                      </div>
                      <span className="sc-brand-card__name">{s.label}</span>
                    </div>

                    <button
                      type="button"
                      className={`adm-btn adm-btn--sm${isThisRunning ? ' adm-btn--accent' : ''}`}
                      disabled={isRunning}
                      onClick={() => void runJob('single', s.file, s.label)}
                    >
                      {isThisRunning ? (
                        <>
                          <Loader2 size={13} className="adm-spin" />
                          <span>Çekiliyor</span>
                        </>
                      ) : (
                        <>
                          <RefreshCw size={13} />
                          <span>Listeyi Çek</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <style jsx>{`
        .sc-bar-wrap {
          height: 5px;
          background: var(--adm-surface-2);
          border-bottom: 1px solid var(--adm-border);
          overflow: hidden;
        }
        .sc-bar-fill {
          width: 100%;
          height: 100%;
          background: var(--adm-accent);
          transform-origin: left center;
          transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .sc-feed {
          max-height: 280px;
          overflow-y: auto;
          padding: 0.65rem 1.25rem;
          background: var(--adm-surface-2);
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .sc-feed__row {
          display: flex;
          align-items: baseline;
          gap: 0.65rem;
          font-size: 0.8rem;
          line-height: 1.45;
          padding: 3px 0;
        }
        .sc-feed__time {
          font-family: var(--font-mono), monospace;
          font-size: 0.72rem;
          color: var(--adm-ink-3);
          flex-shrink: 0;
        }
        .sc-feed__txt {
          color: var(--adm-ink-2);
        }
        .sc-feed__row--ok .sc-feed__txt {
          color: var(--adm-accent);
          font-weight: 700;
        }
        .sc-feed__row--db .sc-feed__txt {
          color: var(--adm-ink);
          font-weight: 600;
        }
        .sc-feed__row--err .sc-feed__txt {
          color: var(--adm-danger);
          font-weight: 700;
        }
        .sc-brand-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(235px, 1fr));
          gap: 0.65rem;
        }
        .sc-brand-card {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 0.6rem;
          padding: 0.65rem 0.8rem;
          border-radius: 12px;
          border: 1px solid var(--adm-border);
          background: var(--adm-surface-2);
          transition: border-color 0.15s, background 0.15s;
        }
        .sc-brand-card:hover {
          border-color: var(--adm-border-strong);
          background: var(--adm-surface);
        }
        .sc-brand-card__left {
          display: flex;
          align-items: center;
          gap: 0.6rem;
          min-width: 0;
        }
        .sc-brand-card__logo {
          width: 32px;
          height: 32px;
          border-radius: 8px;
          background: var(--adm-surface);
          border: 1px solid var(--adm-border);
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .sc-brand-card__name {
          font-size: 0.85rem;
          font-weight: 700;
          color: var(--adm-ink);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
      `}</style>
    </div>
  );
}

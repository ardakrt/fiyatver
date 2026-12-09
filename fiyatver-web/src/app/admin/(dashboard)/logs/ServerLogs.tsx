'use client';

import { useCallback, useEffect, useState, useTransition } from 'react';
import { FileText, RefreshCw, Trash2 } from 'lucide-react';
import { useToast } from '@/components/Toast';
import { CustomSelect } from '@/components/ui/custom-select';
import { ConfirmButton } from '../_components/client';
import { Empty, Section } from '../_components/ui';
import { fmtAgo, fmtDateTime, fmtNum } from '../_lib/format';
import { clearServerLogs, fetchServerLogs, type LogKind, type LogResult } from './actions';

interface ParsedLine {
  time: string | null;
  level: string | null;
  message: string;
  isError: boolean;
}

const PLAIN = /^\[(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})[^\]]*\]\s+([A-Za-z]+):\s?([\s\S]*)$/;

function compactTime(date: string, time: string): string {
  const [, m, d] = date.split('-');
  return `${d}.${m} ${time}`;
}

/** Understands both the plain `[YYYY-MM-DD HH:mm:ss] LEVEL: message` format and winston JSON lines. */
function parseLine(raw: string): ParsedLine {
  const text = raw.trim();
  if (text.startsWith('{')) {
    try {
      const obj = JSON.parse(text) as Record<string, unknown>;
      const { timestamp, level, message, ...rest } = obj;
      let time: string | null = null;
      if (typeof timestamp === 'string') {
        const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/.exec(timestamp);
        time = m ? compactTime(m[1], m[2]) : timestamp;
      }
      const extra = Object.keys(rest).length ? ` ${JSON.stringify(rest)}` : '';
      const lvl = typeof level === 'string' ? level.toUpperCase() : null;
      const msg = (typeof message === 'string' ? message : JSON.stringify(message ?? '')) + extra;
      return { time, level: lvl, message: msg, isError: lvl === 'ERROR' || /error/i.test(msg) };
    } catch {
      /* not JSON after all */
    }
  }
  const m = PLAIN.exec(text);
  if (m) {
    const lvl = m[3].toUpperCase();
    return { time: compactTime(m[1], m[2]), level: lvl, message: m[4], isError: lvl === 'ERROR' || /error/i.test(m[4]) };
  }
  return { time: null, level: null, message: raw, isError: /error/i.test(raw) };
}

function fmtBytes(n: number | undefined): string {
  if (!n) return '0 KB';
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} MB`;
  return `${Math.max(1, Math.round(n / 1024)).toLocaleString('tr-TR')} KB`;
}

export function ServerLogs() {
  const { showToast } = useToast();
  const [kind, setKind] = useState<LogKind>('combined');
  const [limit, setLimit] = useState(300);
  const [result, setResult] = useState<LogResult | null>(null);
  const [pending, startTransition] = useTransition();

  const load = useCallback(
    (k: LogKind, n: number, notify = false) => {
      startTransition(async () => {
        let r: LogResult;
        try {
          r = await fetchServerLogs(k, n);
        } catch {
          r = { error: 'Sunucuya ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin.' };
        }
        setResult(r);
        if (r.error) showToast(r.error, 'error');
        else if (notify) showToast('Kayıtlar yenilendi', 'success');
      });
    },
    [showToast]
  );

  useEffect(() => {
    load(kind, limit);
  }, [kind, limit, load]);

  const lines = result?.lines ?? [];
  const parsed = lines.map(parseLine);
  const fileLabel = kind === 'error' ? 'hata kayıtları' : 'tüm sunucu kayıtları';

  const meta = result?.missing
    ? undefined
    : result?.total !== undefined
      ? `Son ${fmtNum(lines.length)} / ${fmtNum(result.total)} satır · ${fmtBytes(result.sizeBytes)}${result.updatedAt ? ` · son yazım ${fmtAgo(result.updatedAt)}` : ''}`
      : undefined;

  return (
    <Section
      title="Sunucu kayıtları"
      meta={meta}
      tools={
        <>
          <div className="fa-seg" role="group" aria-label="Kayıt türü">
            <button type="button" className="fa-seg__item" aria-pressed={kind === 'combined'} onClick={() => setKind('combined')}>
              Tüm kayıtlar
            </button>
            <button type="button" className="fa-seg__item" aria-pressed={kind === 'error'} onClick={() => setKind('error')}>
              Yalnızca hatalar
            </button>
          </div>
          <CustomSelect
            variant="admin"
            size="sm"
            minWidth={135}
            searchable={false}
            ariaLabel="Gösterilecek satır sayısı"
            value={String(limit)}
            onChange={(val) => setLimit(Number(val))}
            options={[
              { value: '100', label: 'Son 100 satır' },
              { value: '300', label: 'Son 300 satır' },
              { value: '1000', label: 'Son 1.000 satır' },
            ]}
          />
          <button type="button" className="fa-btn fa-btn--sm" onClick={() => load(kind, limit, true)} disabled={pending} data-busy={pending ? 'true' : undefined}>
            <RefreshCw aria-hidden="true" />
            Yenile
          </button>
          <ConfirmButton
            title="Kayıtlar temizlensin mi?"
            description={
              <>
                Sunucudaki {fileLabel} dosyası boşaltılır. Bu işlem geri alınamaz; yeni kayıtlar yazılmaya devam eder. Bir hatayı araştırıyorsanız önce ilgili satırları
                kopyalayın.
              </>
            }
            confirmLabel="Kayıtları temizle"
            onConfirm={async () => {
              let r: { ok?: boolean; error?: string };
              try {
                r = await clearServerLogs(kind);
              } catch {
                r = { error: 'Sunucuya ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin.' };
              }
              if (r.error) showToast(r.error, 'error');
              else {
                showToast('Kayıtlar temizlendi', 'success');
                load(kind, limit);
              }
            }}
          >
            <Trash2 aria-hidden="true" />
            Kayıtları temizle
          </ConfirmButton>
        </>
      }
    >
      {result === null ? (
        <div className="fa-console" style={{ height: 'min(62vh, 640px)' }} aria-busy="true">
          Kayıtlar yükleniyor…
        </div>
      ) : result.error ? (
        <div className="fa-notice" data-tone="err" role="alert">
          {result.error}
        </div>
      ) : result.missing ? (
        <Empty
          icon={<FileText aria-hidden="true" />}
          title="Henüz kayıt dosyası yok"
          text="Sunucu ilk uyarıyı veya hatayı yazdığında kayıtlar burada görünür."
        />
      ) : parsed.length === 0 ? (
        <Empty
          icon={<FileText aria-hidden="true" />}
          title={kind === 'error' ? 'Hata kaydı yok' : 'Kayıt yok'}
          text={kind === 'error' ? 'Sunucu son temizlikten bu yana hata yazmadı.' : 'Kayıt dosyası boş; yeni kayıtlar yazıldıkça burada görünür.'}
        />
      ) : (
        <>
          <div className="fa-console" role="log" aria-label="Sunucu kayıtları, en yeni üstte" style={{ height: 'min(62vh, 640px)', opacity: pending ? 0.6 : 1 }}>
            {parsed.map((l, i) => (
              <div key={`${i}-${lines[i].length}`} data-k={l.isError ? 'err' : undefined}>
                {l.time ? <span style={{ color: 'var(--fa-ink-3)' }}>{l.time} </span> : null}
                {l.level ? (
                  <span style={{ fontWeight: 600, color: l.isError ? undefined : l.level === 'WARN' ? 'var(--fa-warn)' : 'var(--fa-ink)' }}>
                    {l.level.padEnd(5, ' ')}{' '}
                  </span>
                ) : null}
                {l.message}
              </div>
            ))}
          </div>
          <span className="fa-toolbar__count">
            En yeni kayıt en üstte.{result.updatedAt ? ` Dosya son güncelleme: ${fmtDateTime(result.updatedAt)}.` : ''}
          </span>
        </>
      )}
    </Section>
  );
}

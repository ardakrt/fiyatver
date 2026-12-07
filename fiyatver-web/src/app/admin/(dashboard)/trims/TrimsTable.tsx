'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Check, History, Pencil, Tag, Trash2, X } from 'lucide-react';
import { addPrice, deleteTrim, setTrimActive, updateTrim } from '../actions';
import { BrandMark } from '../_components/BrandMark';
import { ActiveSwitch, ConfirmButton, useAdminAction } from '../_components/client';
import { useQueryUpdater } from '../_components/QueryControls';
import { Delta, Empty } from '../_components/ui';
import { effectivePriceOf, pctOf } from './price-math';
import { fmtDate, fmtDateShort, fmtNum, fmtTRY } from '../_lib/format';
import { getTrimPriceHistory, type PriceHistoryRow } from './actions';
import { specLine } from './spec';
import { TrimBasicFields, TrimTechFields } from './TrimFields';

export interface TrimRow {
  id: string;
  name: string;
  engine: string | null;
  fuel: string | null;
  gear: string | null;
  powerHp: number | null;
  engineCc: number | null;
  wltpRangeKm: number | null;
  batteryKwh: number | null;
  dcChargeKw: number | null;
  fuelConsumption: number | null;
  acceleration0to100: number | null;
  isActive: boolean;
  modelId: string;
  modelName: string;
  modelActive: boolean;
  brandName: string;
  brandSlug: string;
  amount: number | null;
  campaign: number | null;
  date: string | null;
  hasPrev: boolean;
  pct: number | null;
}

/* ─────────────── Quick toggles ─────────────── */

const TOGGLES: Array<{ param: string; value: string; label: (current: string) => string }> = [
  { param: 'campaign', value: '1', label: () => 'Kampanyalı' },
  { param: 'changed', value: '7', label: (c) => (c && c !== '7' ? `Son ${c} günde değişen` : 'Son 7 günde değişen') },
  { param: 'noprice', value: '1', label: () => 'Fiyatsız' },
];

/** Independent on/off chips, each bound to its own URL param. */
export function TrimQuickFilters() {
  const { update, get } = useQueryUpdater();
  return (
    <div className="fa-chips" role="group" aria-label="Hızlı filtreler">
      {TOGGLES.map((t) => {
        const current = get(t.param) ?? '';
        return (
          <button
            key={t.param}
            type="button"
            className="fa-chip"
            aria-pressed={Boolean(current)}
            onClick={() => update({ [t.param]: current ? null : t.value })}
          >
            {t.label(current)}
          </button>
        );
      })}
    </div>
  );
}

/* ─────────────── Table ─────────────── */

function ModelCell({ r }: { r: TrimRow }) {
  return (
    <td>
      <span className="fa-cell-main">
        <BrandMark name={r.brandName} slug={r.brandSlug} size={26} />
        <span className="fa-cell-copy">
          <Link href={`/admin/models/${r.modelId}`} className="fa-cell-title" title={`${r.brandName} ${r.modelName} model sayfası`}>
            {r.brandName} {r.modelName}
            {!r.modelActive ? <span className="muted"> · yayında değil</span> : null}
          </Link>
          <span className="fa-cell-sub" title={r.name}>
            {r.name}
          </span>
        </span>
      </span>
    </td>
  );
}

function TechCell({ r }: { r: TrimRow }) {
  const line = specLine(r);
  return (
    <td>
      <span className="fa-cell-sub" style={{ maxWidth: 260, display: 'block' }} title={line !== '—' ? line : undefined}>
        {line}
      </span>
    </td>
  );
}

function SwitchCell({ r }: { r: TrimRow }) {
  const { run } = useAdminAction();
  return (
    <td>
      <ActiveSwitch
        checked={r.isActive}
        label={r.isActive ? `${r.name} satışta — satıştan kaldır` : `${r.name} satış dışı — satışa al`}
        onChange={(next) => run(() => setTrimActive(r.id, next), { success: next ? 'Paket satışa alındı' : 'Paket satıştan kaldırıldı' })}
      />
    </td>
  );
}

function ViewRow({
  r,
  locked,
  onEditPrice,
  onHistory,
  onEdit,
}: {
  r: TrimRow;
  locked: boolean;
  onEditPrice: () => void;
  onHistory: () => void;
  onEdit: () => void;
}) {
  const hasCampaign = r.amount !== null && r.campaign !== null && r.campaign > 0 && r.campaign < r.amount;
  return (
    <tr data-inactive={r.isActive ? undefined : 'true'}>
      <ModelCell r={r} />
      <TechCell r={r} />
      <td className="num">{r.amount !== null ? <span className={hasCampaign ? undefined : 'fa-price'}>{fmtTRY(r.amount)}</span> : <span className="muted">—</span>}</td>
      <td className="num">
        {hasCampaign ? (
          <span className="fa-price-stack">
            <span className="fa-price">{fmtTRY(r.campaign)}</span>
            <span className="fa-delta" data-dir="down">
              −{fmtTRY((r.amount ?? 0) - (r.campaign ?? 0))}
            </span>
          </span>
        ) : (
          <span className="muted">—</span>
        )}
      </td>
      <td className="num">
        {r.amount === null ? (
          <span className="muted">Fiyat yok</span>
        ) : !r.hasPrev ? (
          <span className="muted">İlk kayıt</span>
        ) : (
          <Delta pct={r.pct} />
        )}
      </td>
      <td className="num muted" title={r.date ? fmtDate(r.date) : undefined}>
        {fmtDateShort(r.date)}
      </td>
      <SwitchCell r={r} />
      <td className="actions">
        <button type="button" className="fa-btn fa-btn--sm" onClick={onEditPrice} disabled={locked} aria-label={`${r.brandName} ${r.modelName} ${r.name} için fiyat gir`}>
          <Tag aria-hidden="true" />
          Fiyat gir
        </button>
        <button type="button" className="fa-btn fa-btn--sm fa-btn--icon fa-btn--ghost" onClick={onHistory} aria-label={`${r.name} fiyat geçmişi`} title="Fiyat geçmişi">
          <History aria-hidden="true" />
        </button>
        <button type="button" className="fa-btn fa-btn--sm fa-btn--icon fa-btn--ghost" onClick={onEdit} aria-label={`${r.name} paketini düzenle`} title="Paketi düzenle">
          <Pencil aria-hidden="true" />
        </button>
      </td>
    </tr>
  );
}

function EditingRow({ r, onDone }: { r: TrimRow; onDone: () => void }) {
  const { run, pending } = useAdminAction();
  const [amount, setAmount] = useState(r.amount !== null ? fmtNum(Math.round(r.amount)) : '');
  const [campaign, setCampaign] = useState(r.campaign !== null && r.campaign > 0 ? fmtNum(Math.round(r.campaign)) : '');
  const [invalid, setInvalid] = useState(false);
  const firstRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    firstRef.current?.focus();
    firstRef.current?.select();
  }, []);

  const save = async () => {
    if (pending) return;
    if (!amount.replace(/[^\d]/g, '')) {
      setInvalid(true);
      firstRef.current?.focus();
      return;
    }
    await run(() => addPrice(r.id, amount, campaign), { success: 'Fiyat kaydedildi', onSuccess: onDone });
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void save();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onDone();
    }
  };

  return (
    <tr data-editing="true">
      <ModelCell r={r} />
      <TechCell r={r} />
      <td className="num">
        <div className="fa-inline-edit">
          <input
            ref={firstRef}
            className="fa-input"
            inputMode="numeric"
            autoComplete="off"
            value={amount}
            aria-label="Liste fiyatı (₺)"
            aria-invalid={invalid ? 'true' : undefined}
            placeholder="Liste fiyatı"
            onChange={(e) => {
              setAmount(e.target.value);
              setInvalid(false);
            }}
            onKeyDown={onKey}
            disabled={pending}
          />
        </div>
      </td>
      <td className="num">
        <div className="fa-inline-edit">
          <input
            className="fa-input"
            inputMode="numeric"
            autoComplete="off"
            value={campaign}
            aria-label="Kampanyalı fiyat (₺, isteğe bağlı)"
            placeholder="Kampanya (ops.)"
            onChange={(e) => setCampaign(e.target.value)}
            onKeyDown={onKey}
            disabled={pending}
          />
        </div>
      </td>
      <td className="num muted" colSpan={2} style={{ fontSize: 12 }}>
        Enter kaydeder · Esc vazgeçer
      </td>
      <SwitchCell r={r} />
      <td className="actions">
        <button type="button" className="fa-btn fa-btn--sm fa-btn--primary" onClick={() => void save()} disabled={pending} data-busy={pending ? 'true' : undefined}>
          <Check aria-hidden="true" />
          Kaydet
        </button>
        <button type="button" className="fa-btn fa-btn--sm" onClick={onDone} disabled={pending}>
          Vazgeç
        </button>
      </td>
    </tr>
  );
}

export function TrimsTable({ rows }: { rows: TrimRow[] }) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [historyFor, setHistoryFor] = useState<TrimRow | null>(null);
  const [editFor, setEditFor] = useState<TrimRow | null>(null);

  return (
    <>
      <div className="fa-table-wrap">
        <table className="fa-table">
          <thead>
            <tr>
              <th>Model ve paket</th>
              <th>Teknik</th>
              <th className="num">Liste fiyatı</th>
              <th className="num">Kampanyalı</th>
              <th className="num">Önceki fiyata göre</th>
              <th className="num">Fiyat tarihi</th>
              <th>Satışta</th>
              <th className="actions">
                <span className="fa-sr">İşlemler</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) =>
              editingId === r.id ? (
                <EditingRow key={r.id} r={r} onDone={() => setEditingId(null)} />
              ) : (
                <ViewRow
                  key={r.id}
                  r={r}
                  locked={editingId !== null}
                  onEditPrice={() => setEditingId(r.id)}
                  onHistory={() => setHistoryFor(r)}
                  onEdit={() => setEditFor(r)}
                />
              )
            )}
          </tbody>
        </table>
      </div>
      <HistoryDrawer row={historyFor} onClose={() => setHistoryFor(null)} />
      <EditDrawer row={editFor} onClose={() => setEditFor(null)} />
    </>
  );
}

/* ─────────────── Drawers ─────────────── */

function useDrawer(open: boolean) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);
  return ref;
}

function DrawerHead({ title, sub, onClose }: { title: string; sub: string; onClose: () => void }) {
  return (
    <div className="fa-dialog__head">
      <div style={{ minWidth: 0 }}>
        <h2 className="fa-dialog__title">{title}</h2>
        <div className="fa-dialog__sub">{sub}</div>
      </div>
      <button type="button" className="fa-btn fa-btn--ghost fa-btn--icon fa-btn--sm" onClick={onClose} aria-label="Kapat">
        <X aria-hidden="true" />
      </button>
    </div>
  );
}

function HistoryDrawer({ row, onClose }: { row: TrimRow | null; onClose: () => void }) {
  const ref = useDrawer(row !== null);
  return (
    <dialog
      ref={ref}
      className="fa-dialog fa-dialog--drawer"
      aria-label="Fiyat geçmişi"
      onClose={(e) => e.target === e.currentTarget && onClose()}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      {row ? <HistoryContent key={row.id} row={row} onClose={onClose} /> : null}
    </dialog>
  );
}

function HistoryContent({ row, onClose }: { row: TrimRow; onClose: () => void }) {
  const [state, setState] = useState<{ rows?: PriceHistoryRow[]; error?: string; loading: boolean }>({ loading: true });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    getTrimPriceHistory(row.id)
      .then((res) => alive && setState({ ...res, loading: false }))
      .catch(() => alive && setState({ error: 'Sunucuya ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin.', loading: false }));
    return () => {
      alive = false;
    };
  }, [row.id, attempt]);

  const rows = state.rows ?? [];
  return (
    <>
      <DrawerHead title="Fiyat geçmişi" sub={`${row.brandName} ${row.modelName} · ${row.name}`} onClose={onClose} />
      <div className="fa-dialog__body">
        {state.loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }} aria-busy="true" aria-label="Yükleniyor">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="fa-skel" style={{ height: 30 }} />
            ))}
          </div>
        ) : state.error ? (
          <div className="fa-notice" data-tone="err" role="alert">
            <span style={{ flex: 1 }}>{state.error}</span>
            <button
              type="button"
              className="fa-btn fa-btn--sm"
              onClick={() => {
                setState({ loading: true });
                setAttempt((a) => a + 1);
              }}
            >
              Tekrar dene
            </button>
          </div>
        ) : rows.length === 0 ? (
          <Empty title="Henüz fiyat kaydı yok" text="Tablodaki “Fiyat gir” ile ilk fiyatı ekleyebilirsiniz." />
        ) : (
          <div className="fa-table-wrap">
            <table className="fa-table">
              <thead>
                <tr>
                  <th>Tarih</th>
                  <th className="num">Liste fiyatı</th>
                  <th className="num">Kampanyalı</th>
                  <th className="num">Değişim</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p, i) => {
                  const older = rows[i + 1];
                  const eff = effectivePriceOf(p.amount, p.campaignAmount);
                  const hasCampaign = eff !== null && eff !== p.amount;
                  return (
                    <tr key={p.id}>
                      <td className="nowrap">{fmtDate(p.date)}</td>
                      <td className="num">{fmtTRY(p.amount)}</td>
                      <td className="num">{hasCampaign ? <span className="fa-price">{fmtTRY(p.campaignAmount)}</span> : <span className="muted">—</span>}</td>
                      <td className="num">
                        {older ? (
                          <Delta pct={pctOf(effectivePriceOf(older.amount, older.campaignAmount), eff)} />
                        ) : (
                          <span className="muted">İlk kayıt</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <div className="fa-dialog__foot">
        <span className="fa-toolbar__count" style={{ marginRight: 'auto', alignSelf: 'center' }}>
          {!state.loading && !state.error ? `${fmtNum(rows.length)} kayıt` : null}
        </span>
        <button type="button" className="fa-btn" onClick={onClose}>
          Kapat
        </button>
      </div>
    </>
  );
}

function EditDrawer({ row, onClose }: { row: TrimRow | null; onClose: () => void }) {
  const ref = useDrawer(row !== null);
  return (
    <dialog
      ref={ref}
      className="fa-dialog fa-dialog--drawer"
      aria-label="Paketi düzenle"
      onClose={(e) => e.target === e.currentTarget && onClose()}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      {row ? <EditContent key={row.id} row={row} onClose={onClose} /> : null}
    </dialog>
  );
}

function EditContent({ row, onClose }: { row: TrimRow; onClose: () => void }) {
  const { run, pending } = useAdminAction();
  const del = useAdminAction();
  const [active, setActive] = useState(row.isActive);
  const [error, setError] = useState<string | null>(null);
  const prefix = `trim-${row.id}`;

  return (
    <form
      className="fa-dialog__form"
      onSubmit={async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setError(null);
        const res = await run(() => updateTrim(row.id, fd), { success: 'Paket güncellendi', onSuccess: onClose });
        if (res.error) setError(res.error);
      }}
    >
      <DrawerHead title="Paketi düzenle" sub={`${row.brandName} ${row.modelName}`} onClose={onClose} />
      <div className="fa-dialog__body">
        {error ? (
          <div className="fa-notice" data-tone="err" role="alert">
            {error}
          </div>
        ) : null}
        <div className="fa-form">
          <TrimBasicFields d={row} idPrefix={prefix} />
          <TrimTechFields d={row} idPrefix={prefix} />
          <input type="hidden" name="isActive" value={active ? 'true' : 'false'} />
          <div className="fa-field">
            <span className="fa-field__label" id={`${prefix}-active`}>
              Satış durumu
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                type="button"
                role="switch"
                className="fa-switch"
                aria-checked={active}
                aria-labelledby={`${prefix}-active`}
                onClick={() => setActive((v) => !v)}
              />
              <span style={{ fontSize: 13 }}>{active ? 'Satışta — sitede listelenir' : 'Satış dışı — sitede gizlenir'}</span>
            </span>
          </div>
        </div>
      </div>
      <div className="fa-dialog__foot">
        <span style={{ marginRight: 'auto' }}>
          <ConfirmButton
            className="fa-btn fa-btn--danger"
            title="Paket silinsin mi?"
            description={
              <>
                <strong style={{ color: 'var(--fa-ink)' }}>{row.name}</strong> paketi ve <strong style={{ color: 'var(--fa-ink)' }}>tüm fiyat geçmişi</strong> kalıcı olarak silinir. Paketi
                yalnızca sitede gizlemek istiyorsanız satış durumunu kapatın.
              </>
            }
            confirmLabel="Paketi sil"
            onConfirm={() => del.run(() => deleteTrim(row.id), { success: 'Paket silindi', onSuccess: onClose })}
          >
            <Trash2 aria-hidden="true" />
            Sil
          </ConfirmButton>
        </span>
        <button type="button" className="fa-btn" onClick={onClose} disabled={pending}>
          Vazgeç
        </button>
        <button type="submit" className="fa-btn fa-btn--primary" disabled={pending || del.pending} data-busy={pending ? 'true' : undefined}>
          <Check aria-hidden="true" />
          {pending ? 'Kaydediliyor…' : 'Kaydet'}
        </button>
      </div>
    </form>
  );
}

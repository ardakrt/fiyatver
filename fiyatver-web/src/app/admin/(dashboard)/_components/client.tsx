'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useToast } from '@/components/Toast';
import type { ActionResult } from '../actions';

/** Runs a server action, shows a toast and refreshes server data on success. */
export function useAdminAction() {
  const router = useRouter();
  const { showToast } = useToast();
  const [pending, startTransition] = useTransition();

  const run = (fn: () => Promise<ActionResult>, opts: { success?: string; onSuccess?: (r: ActionResult) => void; refresh?: boolean } = {}) =>
    new Promise<ActionResult>((resolve) => {
      startTransition(async () => {
        let result: ActionResult;
        try {
          result = await fn();
        } catch {
          result = { error: 'Sunucuya ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin.' };
        }
        if (result.error) {
          showToast(result.error, 'error');
        } else {
          if (opts.success) showToast(opts.success, 'success');
          opts.onSuccess?.(result);
          if (opts.refresh !== false) router.refresh();
        }
        resolve(result);
      });
    });

  return { run, pending };
}

/** Accessible on/off switch bound to a server action (optimistic). */
export function ActiveSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => Promise<ActionResult>;
  label: string;
}) {
  const [value, setValue] = useState(checked);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- adopt fresh server value after refresh
    setValue(checked);
  }, [checked]);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={value}
      aria-label={label}
      title={label}
      className="fa-switch"
      disabled={busy}
      onClick={async () => {
        const next = !value;
        setValue(next);
        setBusy(true);
        const r = await onChange(next);
        if (r.error) setValue(!next);
        setBusy(false);
      }}
    />
  );
}

/** Button that asks for confirmation in a small dialog before running `onConfirm`. */
export function ConfirmButton({
  children,
  title,
  description,
  confirmLabel,
  onConfirm,
  danger = true,
  className = 'fa-btn fa-btn--sm fa-btn--danger',
  ariaLabel,
}: {
  children: ReactNode;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  onConfirm: () => Promise<unknown> | void;
  danger?: boolean;
  className?: string;
  ariaLabel?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => ref.current?.showModal()} aria-label={ariaLabel}>
        {children}
      </button>
      <dialog ref={ref} className="fa-dialog" onClick={(e) => e.target === ref.current && ref.current?.close()}>
        <div className="fa-dialog__head">
          <div>
            <h2 className="fa-dialog__title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {danger ? <AlertTriangle size={16} color="var(--fa-up)" aria-hidden="true" /> : null}
              {title}
            </h2>
          </div>
        </div>
        <div className="fa-dialog__body" style={{ color: 'var(--fa-ink-2)', fontSize: 13.5 }}>
          {description}
        </div>
        <div className="fa-dialog__foot">
          <button type="button" className="fa-btn" onClick={() => ref.current?.close()} disabled={busy}>
            Vazgeç
          </button>
          <button
            type="button"
            className={danger ? 'fa-btn fa-btn--danger' : 'fa-btn fa-btn--primary'}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await onConfirm();
              setBusy(false);
              ref.current?.close();
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </dialog>
    </>
  );
}

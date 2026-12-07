/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowDownRight, ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, ImageOff, Inbox, Minus } from 'lucide-react';
import { fmtNum, fmtPct } from '../_lib/format';

export type Tone = 'ok' | 'warn' | 'err' | 'info' | 'muted';

export function Dot({ tone = 'muted', live }: { tone?: Tone; live?: boolean }) {
  return <span className="fa-dot" data-tone={tone} data-live={live ? 'true' : undefined} aria-hidden="true" />;
}

export function Badge({
  tone,
  children,
  title,
}: {
  tone?: 'ok' | 'down' | 'up' | 'err' | 'warn' | 'info' | 'outline';
  children: ReactNode;
  title?: string;
}) {
  return (
    <span className="fa-badge" data-tone={tone} title={title}>
      {children}
    </span>
  );
}

/** Price change indicator. Price going up (zam) is red, going down (indirim) is green. */
export function Delta({ pct, emptyLabel = 'Değişim yok' }: { pct: number | null | undefined; emptyLabel?: string }) {
  if (pct === null || pct === undefined || !Number.isFinite(pct) || Math.abs(pct) < 0.05) {
    return (
      <span className="fa-delta" data-dir="flat">
        <Minus aria-hidden="true" />
        {emptyLabel}
      </span>
    );
  }
  const up = pct > 0;
  return (
    <span className="fa-delta" data-dir={up ? 'up' : 'down'} title={up ? 'Zam' : 'İndirim'}>
      {up ? <ArrowUpRight aria-hidden="true" /> : <ArrowDownRight aria-hidden="true" />}
      {fmtPct(pct)}
    </span>
  );
}

export function Verdict({
  tone,
  title,
  summary,
  href,
  actionLabel,
  live,
}: {
  tone: Tone;
  title: string;
  summary?: ReactNode;
  href?: string;
  actionLabel?: string;
  live?: boolean;
}) {
  return (
    <div className="fa-verdict" data-tone={tone === 'ok' || tone === 'muted' ? undefined : tone} role="status">
      <div className="fa-verdict__main">
        <Dot tone={tone} live={live} />
        <strong className="fa-verdict__title">{title}</strong>
        {summary ? <span className="fa-verdict__summary">{summary}</span> : null}
      </div>
      {href && actionLabel ? (
        <Link href={href} className="fa-verdict__action">
          {actionLabel}
          <ArrowRight size={14} aria-hidden="true" />
        </Link>
      ) : null}
    </div>
  );
}

export function KpiStrip({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <section className="fa-kpis" aria-label={label ?? 'Özet'}>
      {children}
    </section>
  );
}

export function Kpi({
  label,
  value,
  unit,
  sub,
  tone,
  href,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  sub?: ReactNode;
  tone?: 'up' | 'down' | 'warn';
  href?: string;
}) {
  const inner = (
    <>
      <span className="fa-kpi__label">
        {label}
        {href ? <ArrowUpRight size={13} aria-hidden="true" /> : null}
      </span>
      <strong className="fa-kpi__value" data-tone={tone}>
        {value}
        {unit ? <small>{unit}</small> : null}
      </strong>
      {sub ? <span className="fa-kpi__sub">{sub}</span> : null}
    </>
  );
  return href ? (
    <Link href={href} className="fa-kpi">
      {inner}
    </Link>
  ) : (
    <div className="fa-kpi">{inner}</div>
  );
}

export function Section({
  title,
  meta,
  tools,
  children,
  id,
}: {
  title: string;
  meta?: ReactNode;
  tools?: ReactNode;
  children: ReactNode;
  id?: string;
}) {
  return (
    <section className="fa-section" id={id} aria-labelledby={id ? `${id}-title` : undefined}>
      <div className="fa-section__head">
        <h2 className="fa-section__title" id={id ? `${id}-title` : undefined}>
          {title}
          {meta ? <small>{meta}</small> : null}
        </h2>
        {tools ? <div className="fa-section__tools">{tools}</div> : null}
      </div>
      {children}
    </section>
  );
}

export function Empty({
  title,
  text,
  icon,
  action,
}: {
  title: string;
  text?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="fa-empty">
      <span className="fa-empty__icon">{icon ?? <Inbox aria-hidden="true" />}</span>
      <span className="fa-empty__title">{title}</span>
      {text ? <span className="fa-empty__text">{text}</span> : null}
      {action}
    </div>
  );
}

export function Thumb({ src, alt }: { src: string | null | undefined; alt: string }) {
  return (
    <span className="fa-thumb">
      {src ? <img src={src} alt={alt} loading="lazy" decoding="async" /> : <ImageOff aria-label="Görsel yok" />}
    </span>
  );
}

/** URL-driven pager. `buildHref(page)` returns the link for a page number. */
export function Pager({
  page,
  pageSize,
  total,
  buildHref,
  noun = 'kayıt',
}: {
  page: number;
  pageSize: number;
  total: number;
  buildHref: (page: number) => string;
  noun?: string;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <nav className="fa-pager" aria-label="Sayfalama">
      <span>
        {fmtNum(from)}–{fmtNum(to)} / {fmtNum(total)} {noun}
      </span>
      <div className="fa-pager__btns">
        {page > 1 ? (
          <Link className="fa-btn fa-btn--sm" href={buildHref(page - 1)} scroll={false}>
            <ChevronLeft aria-hidden="true" />
            Önceki
          </Link>
        ) : (
          <span className="fa-btn fa-btn--sm" aria-disabled="true">
            <ChevronLeft aria-hidden="true" />
            Önceki
          </span>
        )}
        <span className="fa-btn fa-btn--sm fa-btn--ghost" aria-current="page">
          {page} / {pages}
        </span>
        {page < pages ? (
          <Link className="fa-btn fa-btn--sm" href={buildHref(page + 1)} scroll={false}>
            Sonraki
            <ChevronRight aria-hidden="true" />
          </Link>
        ) : (
          <span className="fa-btn fa-btn--sm" aria-disabled="true">
            Sonraki
            <ChevronRight aria-hidden="true" />
          </span>
        )}
      </div>
    </nav>
  );
}

/** Builds hrefs that keep the current search params but override some keys. */
export function makeHrefBuilder(basePath: string, params: Record<string, string | undefined>) {
  return (overrides: Record<string, string | number | undefined | null>) => {
    const sp = new URLSearchParams();
    const merged: Record<string, string | number | undefined | null> = { ...params, ...overrides };
    for (const [k, v] of Object.entries(merged)) {
      if (v === undefined || v === null || v === '' || (k === 'page' && String(v) === '1')) continue;
      sp.set(k, String(v));
    }
    const qs = sp.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };
}

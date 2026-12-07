'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { markAppHydrated, subscribeRouteStart } from '@/lib/route-transition';

type BarPhase = 'idle' | 'loading' | 'done';

function RouteProgressBarInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname ?? ''}?${searchParams?.toString() ?? ''}`;

  const [phase, setPhase] = useState<BarPhase>('idle');
  const visibleRef = useRef(false);
  const showTimerRef = useRef<number | null>(null);
  const doneTimerRef = useRef<number | null>(null);
  const resetTimerRef = useRef<number | null>(null);
  const prevRouteRef = useRef(routeKey);

  useEffect(() => {
    markAppHydrated();
  }, []);

  useEffect(() => {
    const clearTimers = () => {
      if (showTimerRef.current !== null) {
        window.clearTimeout(showTimerRef.current);
        showTimerRef.current = null;
      }
      if (doneTimerRef.current !== null) {
        window.clearTimeout(doneTimerRef.current);
        doneTimerRef.current = null;
      }
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
        resetTimerRef.current = null;
      }
    };

    const beginIfSlow = () => {
      clearTimers();
      // Delay 85ms so 0ms prefetched transitions never flash a loading bar
      showTimerRef.current = window.setTimeout(() => {
        visibleRef.current = true;
        setPhase('loading');
      }, 85);
    };

    const onClick = (e: MouseEvent) => {
      if (
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey
      ) {
        return;
      }

      const anchor = (e.target as HTMLElement | null)?.closest?.('a');
      if (!anchor) return;
      if (anchor.target && anchor.target !== '_self') return;
      if (anchor.hasAttribute('download')) return;

      const rawHref = anchor.getAttribute('href');
      if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:')) {
        return;
      }

      try {
        const nextUrl = new URL(anchor.href, window.location.href);
        if (nextUrl.origin !== window.location.origin) return;
        const currentKey = `${window.location.pathname}?${window.location.search.replace(/^\?/, '')}`;
        const nextKey = `${nextUrl.pathname}?${nextUrl.search.replace(/^\?/, '')}`;
        if (currentKey === nextKey) return;
        beginIfSlow();
      } catch {
        // ignore invalid href
      }
    };

    document.addEventListener('click', onClick, true);
    const unsubscribe = subscribeRouteStart(beginIfSlow);

    return () => {
      clearTimers();
      document.removeEventListener('click', onClick, true);
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (prevRouteRef.current === routeKey) return;
    prevRouteRef.current = routeKey;

    if (showTimerRef.current !== null) {
      window.clearTimeout(showTimerRef.current);
      showTimerRef.current = null;
    }

    if (!visibleRef.current) return;
    visibleRef.current = false;

    doneTimerRef.current = window.setTimeout(() => {
      setPhase('done');
      resetTimerRef.current = window.setTimeout(() => {
        setPhase('idle');
      }, 220);
    }, 0);

    return () => {
      if (doneTimerRef.current !== null) window.clearTimeout(doneTimerRef.current);
      if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current);
    };
  }, [routeKey]);

  if (phase === 'idle') return null;

  return (
    <div
      aria-hidden="true"
      className={`fv-route-bar fv-route-bar--${phase}`}
    />
  );
}

export default function RouteProgressBar() {
  return (
    <Suspense fallback={null}>
      <RouteProgressBarInner />
    </Suspense>
  );
}

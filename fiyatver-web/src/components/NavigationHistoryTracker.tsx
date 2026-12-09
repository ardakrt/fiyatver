'use client';

import { Suspense, useEffect } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { normalizeRoutePath, recordNavRoute } from '@/lib/nav-history';

function NavigationHistoryTrackerInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams?.toString() ?? '';

  useEffect(() => {
    if (!pathname) return;
    recordNavRoute(normalizeRoutePath(pathname, search));
  }, [pathname, search]);

  return null;
}

export default function NavigationHistoryTracker() {
  return (
    <Suspense fallback={null}>
      <NavigationHistoryTrackerInner />
    </Suspense>
  );
}

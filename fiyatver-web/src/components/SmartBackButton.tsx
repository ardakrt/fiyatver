'use client';

import { useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import {
  describeRouteLabel,
  getNavHistorySnapshot,
  getServerNavHistorySnapshot,
  subscribeNavHistory,
} from '@/lib/nav-history';
import { triggerRouteStart } from '@/lib/route-transition';

interface SmartBackButtonProps {
  /** Destination used when the user opened this page directly (no in-app previous page) */
  fallbackHref: string;
  /** Label shown when falling back or when preferPreviousLabel is false */
  fallbackLabel: string;
  /** When true, dynamically shows the actual previous page's name (e.g. "Fırsatlar", "BMW Modelleri") */
  preferPreviousLabel?: boolean;
  className?: string;
  iconSize?: number;
}

export default function SmartBackButton({
  fallbackHref,
  fallbackLabel,
  preferPreviousLabel = true,
  className = 'price-back',
  iconSize = 16,
}: SmartBackButtonProps) {
  const router = useRouter();
  const snapshot = useSyncExternalStore(
    subscribeNavHistory,
    getNavHistorySnapshot,
    getServerNavHistorySnapshot
  );

  const prevPath = snapshot.index > 0 ? snapshot.stack[snapshot.index - 1] ?? null : null;
  const prevLabel = preferPreviousLabel ? describeRouteLabel(prevPath) : null;
  const displayLabel = prevLabel || fallbackLabel;

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    // Preserve native ctrl/cmd/middle-click open-in-new-tab behavior
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    triggerRouteStart();

    if (prevPath) {
      router.back();
    } else {
      router.push(fallbackHref);
    }
  };

  return (
    <a
      href={prevPath || fallbackHref}
      onClick={handleClick}
      className={className}
    >
      <ArrowLeft size={iconSize} />
      <span>{displayLabel}</span>
    </a>
  );
}

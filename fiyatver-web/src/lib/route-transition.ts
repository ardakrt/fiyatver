let hydrated = false;

type ProgressListener = () => void;
const listeners = new Set<ProgressListener>();

export function isAppHydrated(): boolean {
  return hydrated;
}

export function markAppHydrated(): void {
  hydrated = true;
}

export function subscribeRouteStart(fn: ProgressListener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function triggerRouteStart(): void {
  listeners.forEach((fn) => fn());
}

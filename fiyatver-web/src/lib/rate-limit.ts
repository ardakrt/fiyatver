interface RateLimitEntry {
  count: number;
  resetAt: number;
}

// Isolate security-critical namespaces (auth, profile, admin) from public GET traffic
// so high-volume public scraping cannot evict brute-force lockouts via LRU pressure.
const criticalRateLimitStore = new Map<string, RateLimitEntry>();
const publicRateLimitStore = new Map<string, RateLimitEntry>();

function isCriticalNamespace(namespace: string): boolean {
  return (
    namespace.startsWith('auth:') ||
    namespace.startsWith('profil:') ||
    namespace.startsWith('admin:') ||
    namespace.startsWith('api:profile:') ||
    namespace.startsWith('api:admin:') ||
    namespace.startsWith('alerts:')
  );
}

export const rateLimit = {
  windowMs: 60 * 1000,
  maxRequests: 30,
  maxEntries: 5000,

  check(
    ip: string,
    customLimit?: number,
    namespace = 'global',
    customWindowMs?: number
  ): boolean {
    const now = Date.now();
    const windowMs = customWindowMs ?? this.windowMs;
    const key = `${namespace}:${ip}`;
    const store = isCriticalNamespace(namespace) ? criticalRateLimitStore : publicRateLimitStore;

    const existing = store.get(key);
    if (existing && existing.resetAt > now) {
      const limit = customLimit ?? this.maxRequests;
      if (existing.count >= limit) {
        return false;
      }
      existing.count++;
      // Refresh insertion order for LRU eviction
      store.delete(key);
      store.set(key, existing);
      return true;
    }

    if (existing) {
      store.delete(key);
    }

    // Hard-cap memory: sweep expired entries, then evict oldest LRU keys if still full.
    if (store.size >= this.maxEntries) {
      for (const [entryKey, entryData] of store.entries()) {
        if (entryData.resetAt <= now) {
          store.delete(entryKey);
        }
        if (store.size < this.maxEntries * 0.85) {
          break;
        }
      }
      while (store.size >= this.maxEntries) {
        const oldestKey = store.keys().next().value;
        if (!oldestKey) break;
        store.delete(oldestKey);
      }
    }

    store.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  },
};

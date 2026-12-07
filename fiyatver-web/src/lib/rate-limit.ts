interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const rateLimitStore = new Map<string, RateLimitEntry>();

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

    const existing = rateLimitStore.get(key);
    if (existing && existing.resetAt > now) {
      const limit = customLimit ?? this.maxRequests;
      if (existing.count >= limit) {
        return false;
      }
      existing.count++;
      // Refresh insertion order for LRU eviction
      rateLimitStore.delete(key);
      rateLimitStore.set(key, existing);
      return true;
    }

    if (existing) {
      rateLimitStore.delete(key);
    }

    // Hard-cap memory: sweep expired entries, then evict oldest LRU keys if still full.
    if (rateLimitStore.size >= this.maxEntries) {
      for (const [entryKey, entryData] of rateLimitStore.entries()) {
        if (entryData.resetAt <= now) {
          rateLimitStore.delete(entryKey);
        }
        if (rateLimitStore.size < this.maxEntries * 0.85) {
          break;
        }
      }
      while (rateLimitStore.size >= this.maxEntries) {
        const oldestKey = rateLimitStore.keys().next().value;
        if (!oldestKey) break;
        rateLimitStore.delete(oldestKey);
      }
    }

    rateLimitStore.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  },
};

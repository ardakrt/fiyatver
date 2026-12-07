export const GUEST_FAVORITES_KEY = 'fv_guest_favorites';
export const FAVORITES_CHANGED_EVENT = 'fv-favorites-changed';
const MAX_GUEST_FAVORITES = 40;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function getGuestFavoriteIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(GUEST_FAVORITES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const unique: string[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      if (typeof item === 'string' && UUID_RE.test(item) && !seen.has(item)) {
        seen.add(item);
        unique.push(item);
        if (unique.length >= MAX_GUEST_FAVORITES) break;
      }
    }
    return unique;
  } catch {
    return [];
  }
}

export function setGuestFavoriteIds(ids: string[]): string[] {
  if (typeof window === 'undefined') return [];
  const clean = Array.from(new Set(ids.filter((id) => UUID_RE.test(id)))).slice(
    0,
    MAX_GUEST_FAVORITES
  );
  try {
    if (clean.length === 0) {
      window.localStorage.removeItem(GUEST_FAVORITES_KEY);
    } else {
      window.localStorage.setItem(GUEST_FAVORITES_KEY, JSON.stringify(clean));
    }
    window.dispatchEvent(new CustomEvent(FAVORITES_CHANGED_EVENT, { detail: { ids: clean } }));
  } catch {
    // ignore storage quota errors
  }
  return clean;
}

export function isGuestFavorite(modelId: string): boolean {
  return getGuestFavoriteIds().includes(modelId);
}

export function toggleGuestFavorite(modelId: string): {
  action: 'added' | 'removed';
  ids: string[];
} {
  const current = getGuestFavoriteIds();
  if (current.includes(modelId)) {
    const next = setGuestFavoriteIds(current.filter((id) => id !== modelId));
    return { action: 'removed', ids: next };
  }
  const next = setGuestFavoriteIds([modelId, ...current]);
  return { action: 'added', ids: next };
}

export function clearGuestFavorites(): void {
  setGuestFavoriteIds([]);
}

'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';

interface SearchResult<T> {
  item: T;
  score: number;
  matches: number[];
}

interface UseSearchOptions<T> {
  items: T[];
  keys: (keyof T)[];
  threshold?: number;
  limit?: number;
  debounceMs?: number;
}

// Basit fuzzy search implementasyonu
function fuzzySearch<T>(
  items: T[],
  query: string,
  keys: (keyof T)[],
  threshold: number = 0.4
): SearchResult<T>[] {
  if (!query.trim()) {
    return items.map(item => ({ item, score: 0, matches: [] }));
  }

  const lowerQuery = query.toLowerCase().trim();
  const results: SearchResult<T>[] = [];

  for (const item of items) {
    let bestScore = Infinity;
    let bestMatches: number[] = [];

    for (const key of keys) {
      const value = String(item[key] || '').toLowerCase();
      const { score, matches } = calculateFuzzyScore(value, lowerQuery);
      
      if (score < bestScore) {
        bestScore = score;
        bestMatches = matches;
      }
    }

    // Normalize score (0-1 arası, düşük daha iyi)
    const normalizedScore = bestScore / Math.max(lowerQuery.length, 1);
    
    if (normalizedScore <= threshold) {
      results.push({ item, score: normalizedScore, matches: bestMatches });
    }
  }

  // Skora göre sırala (düşük skor = daha iyi eşleşme)
  return results.sort((a, b) => a.score - b.score);
}

// Fuzzy match skor hesaplama
function calculateFuzzyScore(text: string, query: string): { score: number; matches: number[] } {
  if (query === '') return { score: 0, matches: [] };
  if (text === '') return { score: Infinity, matches: [] };

  const matches: number[] = [];
  let score = 0;
  let textIndex = 0;
  let queryIndex = 0;

  while (queryIndex < query.length && textIndex < text.length) {
    const queryChar = query[queryIndex];
    const textChar = text[textIndex];

    if (queryChar === textChar) {
      matches.push(textIndex);
      queryIndex++;
      textIndex++;
    } else {
      score += 1; // Yanlış karakter cezası
      textIndex++;
    }
  }

  // Kalan karakterler cezası
  score += (query.length - queryIndex) * 2;
  score += (text.length - textIndex) * 0.1;

  return { score, matches };
}

// Debounce hook
function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debouncedValue;
}

export function useSearch<T extends object>({
  items,
  keys,
  threshold = 0.4,
  limit = 50,
  debounceMs = 150,
}: UseSearchOptions<T>) {
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query, debounceMs);

  // Arama durumu: debounce edilmemiş query varsa arama yapılıyor demektir
  const isSearching = query !== debouncedQuery;

  const keysSignature = keys.map(String).join('|');
  const stableKeys = useMemo(() => keys, [keysSignature]); // eslint-disable-line react-hooks/exhaustive-deps

  const results = useMemo(() => {
    const searchResults = fuzzySearch(items, debouncedQuery, stableKeys, threshold);
    return searchResults.slice(0, limit);
  }, [items, debouncedQuery, stableKeys, threshold, limit]);

  const handleQueryChange = useCallback((value: string) => {
    setQuery(value);
  }, []);

  const clearQuery = useCallback(() => {
    setQuery('');
  }, []);

  return {
    query,
    debouncedQuery,
    results,
    isSearching,
    setQuery: handleQueryChange,
    clearQuery,
  };
}

// Arama geçmişi yönetimi
const SEARCH_HISTORY_KEY = 'search_history';
const MAX_HISTORY_ITEMS = 5;

export function useSearchHistory() {
  const [history, setHistory] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem(SEARCH_HISTORY_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    // Sync localStorage when history changes from other tabs
    const handleStorage = (e: StorageEvent) => {
      if (e.key === SEARCH_HISTORY_KEY) {
        setHistory(e.newValue ? JSON.parse(e.newValue) : []);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const addToHistory = useCallback((term: string) => {
    if (!term.trim()) return;
    
    setHistory(prev => {
      const newHistory = [term, ...prev.filter(h => h !== term)].slice(0, MAX_HISTORY_ITEMS);
      try {
        localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(newHistory));
      } catch {
        // localStorage kullanılamıyor
      }
      return newHistory;
    });
  }, []);

  const removeFromHistory = useCallback((term: string) => {
    setHistory(prev => {
      const newHistory = prev.filter(h => h !== term);
      try {
        localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(newHistory));
      } catch {
        // localStorage kullanılamıyor
      }
      return newHistory;
    });
  }, []);

  const clearHistory = useCallback(() => {
    setHistory([]);
    try {
      localStorage.removeItem(SEARCH_HISTORY_KEY);
    } catch {
      // localStorage kullanılamıyor
    }
  }, []);

  return {
    history,
    addToHistory,
    removeFromHistory,
    clearHistory,
  };
}

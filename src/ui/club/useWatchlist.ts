'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClubMovie } from '../../lib/club';

const KEY = 'studiohead.watchlist.v1';
export interface WatchItem extends ClubMovie { addedAt: number }

const clean = (raw: unknown): WatchItem[] => (Array.isArray(raw) ? raw.filter((m) => m && typeof m.key === 'string' && typeof m.title === 'string').slice(0, 500) : []);

/** Films you want to see. Stored in this browser. */
export function useWatchlist() {
  const [items, setItems] = useState<WatchItem[]>([]);
  const [ready, setReady] = useState(false);
  const ref = useRef<WatchItem[]>([]);
  useEffect(() => {
    try { const raw = localStorage.getItem(KEY); if (raw) { ref.current = clean(JSON.parse(raw)); setItems(ref.current); } } catch { /* start empty */ }
    setReady(true);
  }, []);
  const commit = useCallback((next: WatchItem[]) => {
    ref.current = next; setItems(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
  }, []);
  const add = useCallback((m: ClubMovie) => { if (!ref.current.some((x) => x.key === m.key)) commit([{ ...m, addedAt: Date.now() }, ...ref.current]); }, [commit]);
  const remove = useCallback((key: string) => commit(ref.current.filter((x) => x.key !== key)), [commit]);
  const has = useCallback((key: string) => items.some((x) => x.key === key), [items]);
  return { items, ready, add, remove, has };
}
export type WatchApi = ReturnType<typeof useWatchlist>;

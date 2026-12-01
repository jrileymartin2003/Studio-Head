'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { TOP_N, topInsert, topMove } from '../../lib/club';
import type { ClubMovie } from '../../lib/club';

const KEY = 'studiohead.top10.v1';
export interface TopLogItem { at: number; text: string }
interface Stored { items: ClubMovie[]; log: TopLogItem[] }

const clean = (raw: unknown): Stored => {
  const r = raw as Partial<Stored> | null;
  const items = Array.isArray(r?.items) ? r!.items.filter((m) => m && typeof m.key === 'string' && typeof m.title === 'string').slice(0, TOP_N) : [];
  const log = Array.isArray(r?.log) ? r!.log.filter((l) => l && typeof l.text === 'string').slice(0, 30) : [];
  return { items, log };
};

/** Your ongoing Top 10 and a short history of how it changed. Stored in this browser. */
export function useTop10() {
  const [data, setData] = useState<Stored>({ items: [], log: [] });
  const [ready, setReady] = useState(false);
  const ref = useRef(data);

  useEffect(() => {
    try { const raw = localStorage.getItem(KEY); if (raw) { ref.current = clean(JSON.parse(raw)); setData(ref.current); } } catch { /* start empty */ }
    setReady(true);
  }, []);
  const commit = useCallback((items: ClubMovie[], text: string) => {
    const next = { items, log: [{ at: Date.now(), text }, ...ref.current.log].slice(0, 30) };
    ref.current = next; setData(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
  }, []);

  const add = useCallback((m: ClubMovie, rank: number) => {
    const had = ref.current.items.findIndex((x) => x.key === m.key);
    const { list, bumped } = topInsert(ref.current.items, m, rank);
    const at = list.findIndex((x) => x.key === m.key) + 1;
    commit(list, `${had >= 0 ? 'Moved' : 'Added'} ${m.title} ${had >= 0 ? 'to' : 'at'} #${at}${bumped ? `, bumping ${bumped.title} off the list` : ''}`);
  }, [commit]);
  const move = useCallback((index: number, delta: -1 | 1) => {
    const m = ref.current.items[index];
    if (!m) return;
    commit(topMove(ref.current.items, index, delta), `Moved ${m.title} ${delta < 0 ? 'up' : 'down'} to #${index + 1 + delta}`);
  }, [commit]);
  const remove = useCallback((index: number) => {
    const m = ref.current.items[index];
    if (m) commit(ref.current.items.filter((_, i) => i !== index), `Removed ${m.title}`);
  }, [commit]);
  return { items: data.items, log: data.log, ready, add, move, remove };
}
export type Top10Api = ReturnType<typeof useTop10>;

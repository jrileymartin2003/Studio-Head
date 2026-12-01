'use client';
// The diary lives in this browser's localStorage for now (one device, survives restarts). A synced account version would use a Supabase table.
import { useCallback, useEffect, useRef, useState } from 'react';
import { isSeen, sanitizeEntries, seenSet } from '../../lib/club';
import type { ClubMovie, DiaryEntry } from '../../lib/club';

const KEY = 'studiohead.diary.v1';
export interface LogData { rating: number; watchedOn: string; note: string; rewatch?: boolean; where?: string }

export function useDiary() {
  const [entries, setEntries] = useState<DiaryEntry[]>([]);
  const [ready, setReady] = useState(false);
  const ref = useRef<DiaryEntry[]>([]);

  useEffect(() => {
    try { const raw = localStorage.getItem(KEY); if (raw) { ref.current = sanitizeEntries(JSON.parse(raw)); setEntries(ref.current); } } catch { /* private mode or bad data: start empty */ }
    setReady(true);
  }, []);

  const commit = useCallback((next: DiaryEntry[]) => {
    ref.current = next; setEntries(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage unavailable: the diary still works until the tab closes */ }
  }, []);

  const save = useCallback((m: ClubMovie, d: LogData) => {
    const prev = ref.current.find((e) => e.key === m.key);
    const entry: DiaryEntry = { ...m, ...d, loggedAt: prev?.loggedAt ?? Date.now() };
    commit(prev ? ref.current.map((e) => (e.key === m.key ? entry : e)) : [entry, ...ref.current]);
  }, [commit]);
  /** Bulk add (imports). Skips films already in the diary and returns how many were added. */
  const saveMany = useCallback((items: Array<{ movie: ClubMovie; data: LogData }>) => {
    const seen = seenSet(ref.current);
    const fresh: DiaryEntry[] = [];
    for (const { movie, data } of items) {
      if (isSeen(movie, seen)) continue;
      seen.add(movie.key); seen.add(`${movie.title.toLowerCase().replace(/[^a-z0-9]+/g, '')}|${movie.year}`);
      fresh.push({ ...movie, ...data, loggedAt: Date.now() });
    }
    if (fresh.length) commit([...fresh, ...ref.current]);
    return fresh.length;
  }, [commit]);
  /** Merge looked-up details (cast, studio, director, genres) into existing entries without touching your ratings. */
  const patchMany = useCallback((patches: Record<string, Partial<ClubMovie>>) => {
    let changed = false;
    const next = ref.current.map((e) => { const p = patches[e.key]; if (!p) return e; changed = true; return { ...e, ...p }; });
    if (changed) commit(next);
  }, [commit]);
  const remove = useCallback((key: string) => commit(ref.current.filter((e) => e.key !== key)), [commit]);
  return { entries, ready, save, saveMany, patchMany, remove };
}
export type Diary = ReturnType<typeof useDiary>;

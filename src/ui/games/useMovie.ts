'use client';
// A film's TMDB record (poster, id, genres) from /api/games/poster, cached for the session.
import { useEffect, useState } from 'react';
import type { ClubMovie } from '../../lib/club';

const cache = new Map<string, ClubMovie | null>();
const pending = new Map<string, Promise<void>>();
export function useMovie(title: string, year: number | string): { movie: ClubMovie | null; loading: boolean } {
  const key = `${title}|${year}`;
  const [, bump] = useState(0);
  useEffect(() => {
    if (cache.has(key)) return;
    let live = true;
    let p = pending.get(key);
    if (!p) {
      p = fetch(`/api/games/poster?title=${encodeURIComponent(title)}&year=${year}`).then((r) => r.json()).then((b) => { cache.set(key, b.movie ?? null); })
        .catch(() => { cache.set(key, null); }).finally(() => pending.delete(key));
      pending.set(key, p);
    }
    p.then(() => live && bump((n) => n + 1));
    return () => { live = false; };
  }, [key, title, year]);
  return { movie: cache.get(key) ?? null, loading: !cache.has(key) };
}

'use client';
// Actor photo and filmography from /api/games/person, cached for the session. Without a TMDB token it quietly gives nothing.
import { useEffect, useState } from 'react';
import type { ClubMovie } from '../../lib/club';

export interface Person { name: string; photo: string | null; films: ClubMovie[] }
type State = { person: Person | null; available: boolean; loading: boolean };
const cache = new Map<string, { person: Person | null; available: boolean }>();
const pending = new Map<string, Promise<void>>();

export function usePerson(name: string | null, withFilms = false): State {
  const key = name ? `${name}|${withFilms ? 1 : 0}` : '';
  const [, bump] = useState(0);
  useEffect(() => {
    if (!name || cache.has(key) || cache.has(`${name}|1`)) return;
    let live = true;
    let p = pending.get(key);
    if (!p) {
      p = fetch(`/api/games/person?name=${encodeURIComponent(name)}${withFilms ? '&films=1' : ''}`)
        .then((r) => r.json()).then((b) => { cache.set(key, { person: b.person ?? null, available: !!b.available }); })
        .catch(() => { cache.set(key, { person: null, available: false }); })
        .finally(() => pending.delete(key));
      pending.set(key, p);
    }
    p.then(() => live && bump((n) => n + 1));
    return () => { live = false; };
  }, [name, key, withFilms]);
  const hit = cache.get(key) ?? cache.get(`${name}|1`);
  return { person: hit?.person ?? null, available: hit?.available ?? true, loading: !!name && !hit };
}

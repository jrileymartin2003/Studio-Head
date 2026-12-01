// Server helpers for the Daily Matinee: actor photos and filmographies, and film posters, all from TMDB.
// Everything degrades to "not available" without a token, and results are cached in memory for a day.
import { genreNames } from '../lib/club';
import type { ClubMovie } from '../lib/club';
import { IMAGE_BASE, TMDB_API_BASE } from '../lib/tmdb';
import { clubEnv, matchTitle, type ClubEnv } from './club';

type FetchLike = typeof fetch;
const TTL = 24 * 3600_000;
export interface PersonProfile { name: string; photo: string | null; films: ClubMovie[] }

const people = new Map<string, { at: number; v: PersonProfile | null }>();
const movies = new Map<string, { at: number; v: ClubMovie }>();
export const clearGameCaches = () => { people.clear(); movies.clear(); };

interface PersonHit { id: number; name: string; profile_path?: string | null; popularity?: number }
interface Credit { id: number; title: string; release_date?: string; poster_path?: string | null; genre_ids?: number[]; overview?: string; vote_count?: number; character?: string }

const get = async <T>(path: string, token: string, f: FetchLike): Promise<T> => {
  const res = await f(`${TMDB_API_BASE}${path}`, { headers: { Authorization: `Bearer ${token}`, accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`TMDB ${res.status}`);
  return (await res.json()) as T;
};
const same = (a: string, b: string) => a.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase() === b.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** An actor's photo and best-known films (most-voted first, real roles only). null when TMDB is unavailable or has no match. */
export async function personProfile(name: string, withFilms: boolean, env: ClubEnv = clubEnv(), f: FetchLike = fetch, now = Date.now()): Promise<PersonProfile | null> {
  const q = name.trim().slice(0, 80);
  if (!q || !env.tmdbToken) return null;
  const ck = `${q.toLowerCase()}|${withFilms ? 1 : 0}`;
  const hit = people.get(ck);
  if (hit && now - hit.at < TTL) return hit.v;
  const full = people.get(`${q.toLowerCase()}|1`);
  if (!withFilms && full && now - full.at < TTL) return full.v;
  try {
    const found = (await get<{ results: PersonHit[] }>(`/search/person?query=${encodeURIComponent(q)}&include_adult=false`, env.tmdbToken, f)).results ?? [];
    const p = found.find((r) => same(r.name, q)) ?? [...found].sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))[0];
    if (!p) { people.set(ck, { at: now, v: null }); return null; }
    let films: ClubMovie[] = [];
    if (withFilms) {
      const credits = (await get<{ cast: Credit[] }>(`/person/${p.id}/movie_credits`, env.tmdbToken, f)).cast ?? [];
      films = credits
        .filter((c) => c.poster_path && c.release_date && !/\b(self|himself|herself|archive footage|uncredited)\b/i.test(c.character ?? ''))
        .sort((a, b) => (b.vote_count ?? 0) - (a.vote_count ?? 0)).slice(0, 8)
        .map((c) => ({ key: `tmdb:${c.id}`, tmdbId: c.id, title: c.title, year: c.release_date!.slice(0, 4), posterPath: c.poster_path ?? null, genres: genreNames(c.genre_ids), overview: (c.overview ?? '').slice(0, 300), director: null }));
    }
    const v: PersonProfile = { name: p.name, photo: p.profile_path ? `${IMAGE_BASE}w185${p.profile_path}` : null, films };
    people.set(ck, { at: now, v });
    return v;
  } catch { return null; } // failures are not cached, so a later try can succeed
}

/** The TMDB record for a film (poster, genres, id), or null. Cached for a day. */
export async function movieFor(title: string, year: string, env: ClubEnv = clubEnv(), f: FetchLike = fetch, now = Date.now()): Promise<ClubMovie | null> {
  if (!env.tmdbToken) return null;
  const ck = `${title.toLowerCase()}|${year}`;
  const hit = movies.get(ck);
  if (hit && now - hit.at < TTL) return hit.v;
  const v = await matchTitle(title, year, env, f);
  if (v) movies.set(ck, { at: now, v });
  return v;
}
/** TMDB poster path for a film, or null. */
export async function posterFor(title: string, year: string, env: ClubEnv = clubEnv(), f: FetchLike = fetch, now = Date.now()): Promise<string | null> {
  return (await movieFor(title, year, env, f, now))?.posterPath ?? null;
}

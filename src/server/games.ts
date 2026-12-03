// Server helpers for the Daily Matinee: actor photos and filmographies, and film posters, all from TMDB.
// Everything degrades to "not available" without a token, and results are cached in memory for a day.
import { genreNames } from '../lib/club';
import type { ClubMovie } from '../lib/club';
import { IMAGE_BASE, TMDB_API_BASE } from '../lib/tmdb';
import { clubEnv, matchTitle, type ClubEnv } from './club';
import { toRecord, type FilmRecord } from './filmData';

type FetchLike = typeof fetch;
const TTL = 24 * 3600_000;
export interface PersonProfile { name: string; photo: string | null; films: ClubMovie[] }

export interface FilmHit { tmdbId: number; title: string; year: number; popularity: number }
export interface FilmCast { tmdbId: number; title: string; year: number; cast: string[] }
const searches = new Map<string, { at: number; v: FilmHit[] }>();
const casts = new Map<string, { at: number; v: FilmCast | null }>();
const factsCache = new Map<string, { at: number; v: (FilmRecord & { tmdbId: number }) | null }>();
const people = new Map<string, { at: number; v: PersonProfile | null }>();
const movies = new Map<string, { at: number; v: ClubMovie }>();
export const clearGameCaches = () => { people.clear(); movies.clear(); searches.clear(); casts.clear(); factsCache.clear(); };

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

// ---- live film lookup for Six Degrees: any movie TMDB knows, with its billed cast

const MAX_CAST = 20;

/** Movies matching a typed title, most popular first. Empty without a token or on any failure. */
export async function filmSearch(query: string, env: ClubEnv = clubEnv(), f: FetchLike = fetch, now = Date.now()): Promise<FilmHit[]> {
  const q = query.trim().slice(0, 80);
  if (q.length < 2 || !env.tmdbToken) return [];
  const ck = q.toLowerCase();
  const hit = searches.get(ck);
  if (hit && now - hit.at < TTL) return hit.v;
  try {
    const r = (await get<{ results: Array<{ id: number; title: string; release_date?: string; popularity?: number; vote_count?: number }> }>(`/search/movie?query=${encodeURIComponent(q)}&include_adult=false`, env.tmdbToken, f)).results ?? [];
    const v = r.filter((m) => m.title && m.release_date && (m.vote_count ?? 0) >= 5).sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0)).slice(0, 8)
      .map((m) => ({ tmdbId: m.id, title: m.title, year: Number(m.release_date!.slice(0, 4)), popularity: m.popularity ?? 0 }));
    searches.set(ck, { at: now, v });
    return v;
  } catch { return []; }
}

const castOf = (c: Array<{ name: string; order?: number }>) =>
  [...c].sort((a, b) => (a.order ?? 99) - (b.order ?? 99)).map((x) => x.name).filter((n, i, all) => n && all.indexOf(n) === i).slice(0, MAX_CAST);

/** A film's billed cast by TMDB id, or by title and year (best match). null when unknown. */
export async function filmCast(by: { id?: number; title?: string; year?: number }, env: ClubEnv = clubEnv(), f: FetchLike = fetch, now = Date.now()): Promise<FilmCast | null> {
  if (!env.tmdbToken) return null;
  const ck = by.id ? `id:${by.id}` : `t:${(by.title ?? '').toLowerCase()}|${by.year ?? ''}`;
  const hit = casts.get(ck);
  if (hit && now - hit.at < TTL) return hit.v;
  try {
    let id = by.id;
    if (!id) {
      const t = (by.title ?? '').trim().slice(0, 100);
      if (!t) return null;
      const yr = by.year ? `&primary_release_year=${by.year}` : '';
      const r = (await get<{ results: Array<{ id: number; title: string }> }>(`/search/movie?query=${encodeURIComponent(t)}&include_adult=false${yr}`, env.tmdbToken, f)).results ?? [];
      id = (r.find((m) => same(m.title, t)) ?? r[0])?.id;
      if (!id) { casts.set(ck, { at: now, v: null }); return null; }
    }
    const d = await get<{ id: number; title: string; release_date?: string; credits?: { cast?: Array<{ name: string; order?: number }> } }>(`/movie/${id}?append_to_response=credits`, env.tmdbToken, f);
    const cast = castOf(d.credits?.cast ?? []);
    const v = cast.length ? { tmdbId: d.id, title: d.title, year: Number((d.release_date ?? '').slice(0, 4)) || 0, cast } : null;
    casts.set(ck, { at: now, v });
    return v;
  } catch { return null; }
}

/**
 * Guess Who facts for any film: year, top-billed cast, director, parent studio, worldwide gross ($M) and a one-word genre.
 * null when TMDB is unavailable or the film lacks something the game needs (usually a gross or a director).
 */
export async function filmFacts(id: number, env: ClubEnv = clubEnv(), f: FetchLike = fetch, now = Date.now(), loose = false): Promise<(FilmRecord & { tmdbId: number }) | null> {
  if (!env.tmdbToken || !Number.isInteger(id) || id <= 0) return null;
  const ck = `${id}:${loose ? 'l' : 's'}`;
  const hit = factsCache.get(ck);
  if (hit && now - hit.at < TTL) return hit.v;
  try {
    const d = await get<Parameters<typeof toRecord>[0]>(`/movie/${id}?append_to_response=credits`, env.tmdbToken, f);
    const rec = toRecord(d, loose);
    const v = rec ? { ...rec, tmdbId: id } : null;
    factsCache.set(ck, { at: now, v });
    return v;
  } catch { return null; }
}

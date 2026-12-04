// Client side of /api/games/film: live film search and fuller casts, cached for the session. Quietly gives nothing without a TMDB token.
import { fold, mergeCast } from '../../lib/games/connect';
import type { Entry } from '../../lib/games/facts';
import type { Film, Genre } from '../../lib/games/films';

export interface FilmHit { tmdbId: number; title: string; year: number }
const searchCache = new Map<string, FilmHit[]>();
const castCache = new Map<string, Promise<string[] | null>>();

export async function searchFilms(q: string): Promise<FilmHit[]> {
  const k = fold(q);
  if (k.length < 2) return [];
  const hit = searchCache.get(k);
  if (hit) return hit;
  try {
    const b = await (await fetch(`/api/games/film?q=${encodeURIComponent(q.trim())}`)).json();
    const v = (b.results ?? []) as FilmHit[];
    searchCache.set(k, v);
    return v;
  } catch { return []; }
}

/** The film with its fuller TMDB cast merged in. Falls back to the built-in cast if the lookup fails. */
export async function withFullCast(film: Film): Promise<Film> {
  const key = film.tmdbId ? `id:${film.tmdbId}` : `t:${fold(film.title)}|${film.year}`;
  let p = castCache.get(key);
  if (!p) {
    const url = film.tmdbId ? `/api/games/film?id=${film.tmdbId}` : `/api/games/film?title=${encodeURIComponent(film.title)}&year=${film.year}`;
    p = fetch(url).then((r) => r.json()).then((b) => (b.film?.cast as string[] | undefined) ?? null).catch(() => null);
    castCache.set(key, p);
  }
  const extra = await p;
  return extra ? { ...film, cast: mergeCast(film.cast, extra) } : film;
}

const factsCache = new Map<string, Promise<Entry | null>>();
/** Guess Who needs year, studio, gross, director, genre and cast. Null when TMDB lacks one of them (try another film). */
export function withFacts(film: Film, loose = false): Promise<Entry | null> {
  if (!film.tmdbId) return Promise.resolve(null);
  const id = film.tmdbId;
  const ck = `${id}:${loose}`;
  let p = factsCache.get(ck);
  if (!p) {
    p = fetch(`/api/games/film?id=${id}&facts=1${loose ? '&loose=1' : ''}`).then((r) => r.json()).then((b): Entry | null => {
      const x = b.facts as { title: string; year: number; cast: string[]; studio: string; gross: number; director: string; genre: Genre; genres?: Genre[]; directors?: string[] } | null;
      return x ? { id: -id, tmdbId: id, title: x.title, year: x.year, cast: x.cast, studio: x.studio, gross: x.gross, director: x.director, genre: x.genre, genres: x.genres, directors: x.directors } : null;
    }).catch(() => null);
    factsCache.set(ck, p);
  }
  return p;
}

// Filtering by genre, actor, director and studio for the diary and Discover. Pure and testable.
import type { ClubMovie } from './club';

export interface Filters { genre: string; actor: string; director: string; studio: string }
export const NO_FILTERS: Filters = { genre: '', actor: '', director: '', studio: '' };
export const hasFilters = (f: Filters) => !!(f.genre || f.actor.trim() || f.director.trim() || f.studio.trim());

/** Lowercase and strip accents so "Penelope Cruz" finds "Penélope Cruz". */
export const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const has = (hay: Array<string | null | undefined>, needle: string) => {
  const n = fold(needle);
  return !n || hay.some((h) => !!h && fold(h).includes(n));
};

export function matchesFilters(m: ClubMovie, f: Filters): boolean {
  if (f.genre && !m.genres.some((g) => fold(g) === fold(f.genre))) return false;
  if (!has(m.cast ?? [], f.actor)) return false;
  if (!has([m.director], f.director)) return false;
  if (!has([m.studio], f.studio)) return false;
  return true;
}
export function applyFilters<T extends ClubMovie>(items: T[], f: Filters): T[] {
  return hasFilters(f) ? items.filter((m) => matchesFilters(m, f)) : items;
}

export interface Facets { genres: string[]; actors: string[]; directors: string[]; studios: string[]; withCredits: number }
/** Choices for the filter boxes, most frequent first. */
export function facets(items: ClubMovie[]): Facets {
  const tally = (pick: (m: ClubMovie) => Array<string | null | undefined>) => {
    const t = new Map<string, number>();
    for (const m of items) for (const v of new Set(pick(m).filter((x): x is string => !!x && !!x.trim()))) t.set(v, (t.get(v) ?? 0) + 1);
    return [...t].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([v]) => v);
  };
  return {
    genres: tally((m) => m.genres).sort((a, b) => a.localeCompare(b)),
    actors: tally((m) => m.cast ?? []).slice(0, 300),
    directors: tally((m) => [m.director]).slice(0, 200),
    studios: tally((m) => [m.studio]).slice(0, 200),
    withCredits: items.filter((m) => m.cast !== undefined).length,
  };
}

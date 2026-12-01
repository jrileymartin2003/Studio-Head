// Cinema club: shared types and the pure taste/recommendation logic (no network, fully testable).

export interface ClubMovie {
  key: string; // 'tmdb:<id>' or 'cat:<slug>'
  tmdbId: number | null;
  title: string;
  year: string;
  posterPath: string | null;
  genres: string[];
  overview: string;
  director?: string | null;
  cast?: string[]; // top-billed actors; undefined = not looked up yet, [] = looked up, none found
  studio?: string | null; // main production company
}
export interface DiaryEntry extends ClubMovie {
  rating: number; // 0.5 to 5 in half steps; 0 = seen but not rated
  watchedOn: string; // YYYY-MM-DD
  note: string;
  loggedAt: number;
  rewatch?: boolean;
  where?: string; // one of PLACES
}
export const PLACES = ['Theater', 'Streaming', 'Home'] as const;
export interface Rec extends ClubMovie {
  score: number;
  because: string | null; // the film of yours that led here
  why: string;
}
export interface TasteProfile {
  rated: number;
  avg: number;
  genres: Array<{ name: string; weight: number }>; // sorted, strongest first; negative = dislikes
  directors: Array<{ name: string; weight: number }>;
}
export interface RecCandidate extends ClubMovie {
  hits: Array<{ seedKey: string; seedTitle: string; seedRating: number; rank: number }>;
  voteAverage?: number;
  voteCount?: number;
}

export const TMDB_GENRES: Record<number, string> = {
  28: 'Action', 12: 'Adventure', 16: 'Animation', 35: 'Comedy', 80: 'Crime', 99: 'Documentary', 18: 'Drama', 10751: 'Family', 14: 'Fantasy',
  36: 'History', 27: 'Horror', 10402: 'Music', 9648: 'Mystery', 10749: 'Romance', 878: 'Sci-Fi', 10770: 'TV Movie', 53: 'Thriller', 10752: 'War', 37: 'Western',
};
export const genreNames = (ids?: number[]) => (ids ?? []).map((i) => TMDB_GENRES[i]).filter(Boolean) as string[];

export const stars = (r: number) => '★'.repeat(Math.floor(r)) + (r % 1 ? '½' : '');
export const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
/** A rating of 3 is neutral; 5 pulls strongly toward a film, 1 pushes away. */
export const weightOf = (rating: number) => rating - 3;

export function buildTaste(entries: DiaryEntry[]): TasteProfile {
  const rated = entries.filter((e) => e.rating > 0);
  const g = new Map<string, number>();
  const d = new Map<string, number>();
  for (const e of rated) {
    const w = weightOf(e.rating);
    for (const name of e.genres) g.set(name, (g.get(name) ?? 0) + w);
    if (e.director) d.set(e.director, (d.get(e.director) ?? 0) + w);
  }
  const sort = (m: Map<string, number>) => [...m].map(([name, weight]) => ({ name, weight })).sort((a, b) => b.weight - a.weight);
  return { rated: rated.length, avg: rated.length ? rated.reduce((s, e) => s + e.rating, 0) / rated.length : 0, genres: sort(g), directors: sort(d) };
}

/** Average normalised genre weight over the film's genres, in [-1, 1]. */
export function genreAffinity(genres: string[], taste: TasteProfile): number {
  if (!genres.length || !taste.genres.length) return 0;
  const max = Math.max(...taste.genres.map((x) => Math.abs(x.weight))) || 1;
  const by = new Map(taste.genres.map((x) => [x.name, x.weight / max]));
  return genres.reduce((s, n) => s + (by.get(n) ?? 0), 0) / genres.length;
}

/** The films that should seed "more like this": your best-rated first, newest breaking ties. */
export function likedSeeds(entries: DiaryEntry[], limit = 8): DiaryEntry[] {
  return entries.filter((e) => e.rating >= 3.5).sort((a, b) => b.rating - a.rating || b.watchedOn.localeCompare(a.watchedOn)).slice(0, limit);
}

export function seenSet(entries: DiaryEntry[]): Set<string> {
  const s = new Set<string>();
  for (const e of entries) { s.add(e.key); s.add(`${norm(e.title)}|${e.year}`); }
  return s;
}
export const isSeen = (m: ClubMovie, seen: Set<string>) => seen.has(m.key) || seen.has(`${norm(m.title)}|${m.year}`);

/** Offline candidates from the bundled catalog: similarity = genre overlap plus a bonus for the same director. */
export function catalogCandidates(entries: DiaryEntry[], catalog: ClubMovie[]): RecCandidate[] {
  const seeds = likedSeeds(entries);
  const out: RecCandidate[] = [];
  for (const m of catalog) {
    const hits: RecCandidate['hits'] = [];
    for (const s of seeds) {
      const inter = m.genres.filter((x) => s.genres.includes(x)).length;
      const uni = new Set([...m.genres, ...s.genres]).size || 1;
      const sim = inter / uni + (m.director && s.director && m.director === s.director ? 0.5 : 0);
      if (sim > 0.2) hits.push({ seedKey: s.key, seedTitle: s.title, seedRating: s.rating, rank: Math.round((1 - Math.min(1, sim)) * 20) });
    }
    out.push({ ...m, hits });
  }
  return out;
}

export function rankCandidates(cands: RecCandidate[], entries: DiaryEntry[], limit = 24): Rec[] {
  const taste = buildTaste(entries);
  const seen = seenSet(entries);
  const likedDirectors = new Set(taste.directors.filter((x) => x.weight > 0).map((x) => x.name));
  const topGenres = taste.genres.filter((x) => x.weight > 0).map((x) => x.name);
  const ranked: Rec[] = [];
  for (const c of cands) {
    if (isSeen(c, seen)) continue;
    let score = 0;
    for (const h of c.hits) score += weightOf(h.seedRating) * (1 - Math.min(h.rank, 39) / 40);
    const aff = genreAffinity(c.genres, taste);
    score += 0.8 * aff;
    if ((c.voteCount ?? 0) >= 200 && c.voteAverage) score += (c.voteAverage / 10) * 0.6;
    if (c.director && likedDirectors.has(c.director)) score += 0.5;
    if (aff < -0.5 && !c.hits.length) continue; // squarely in genres you dislike
    const best = [...c.hits].sort((a, b) => weightOf(b.seedRating) * (1 - b.rank / 40) - weightOf(a.seedRating) * (1 - a.rank / 40))[0];
    const shared = c.genres.filter((x) => topGenres.includes(x)).slice(0, 2);
    const parts: string[] = [];
    if (best) parts.push(`Because you rated ${best.seedTitle} ${stars(best.seedRating)}`);
    if (c.director && likedDirectors.has(c.director)) parts.push(`more from ${c.director}`);
    if (shared.length) parts.push(`you tend to like ${shared.join(' and ').toLowerCase()}`);
    ranked.push({ ...c, score, because: best?.seedTitle ?? null, why: parts.length ? parts.join(' · ') : 'Fits the mix of genres you rate highly' });
  }
  return ranked.sort((a, b) => b.score - a.score).slice(0, limit);
}

/** Keep only well-formed entries from untrusted input (the browser). */
export function sanitizeEntries(raw: unknown): DiaryEntry[] {
  if (!Array.isArray(raw)) return [];
  const str = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
  const out: DiaryEntry[] = [];
  for (const r of raw.slice(0, 1000) as Array<Record<string, unknown>>) {
    if (!r || typeof r !== 'object') continue;
    const rating = Number(r.rating);
    const key = str(r.key, 80);
    const title = str(r.title, 200);
    if (!key || !title || !(rating >= 0 && rating <= 5)) continue;
    out.push({
      key, title, year: str(r.year, 4), rating: Math.round(rating * 2) / 2,
      tmdbId: Number.isInteger(r.tmdbId) ? (r.tmdbId as number) : null,
      posterPath: typeof r.posterPath === 'string' && r.posterPath.startsWith('/') ? r.posterPath.slice(0, 80) : null,
      genres: Array.isArray(r.genres) ? (r.genres as unknown[]).filter((g): g is string => typeof g === 'string').slice(0, 8).map((g) => g.slice(0, 30)) : [],
      overview: str(r.overview, 400), director: str(r.director, 80) || null,
      cast: Array.isArray(r.cast) ? (r.cast as unknown[]).filter((n): n is string => typeof n === 'string' && !!n.trim()).slice(0, 12).map((n) => n.slice(0, 60)) : undefined,
      studio: typeof r.studio === 'string' ? r.studio.slice(0, 80) || null : r.studio === null ? null : undefined,
      watchedOn: str(r.watchedOn, 10), note: str(r.note, 400), loggedAt: Number(r.loggedAt) || 0,
      rewatch: r.rewatch === true, where: (PLACES as readonly string[]).includes(r.where as string) ? (r.where as string) : undefined,
    });
  }
  return out;
}

// ---- Top 10: a living ranked list. Adding at a rank pushes everything below it down; an eleventh film bumps #10 off. ----
export const TOP_N = 10;
export interface TopChange { list: ClubMovie[]; bumped: ClubMovie | null }

export function topInsert(list: ClubMovie[], m: ClubMovie, rank: number): TopChange {
  const without = list.filter((x) => x.key !== m.key);
  const at = Math.max(0, Math.min(rank - 1, without.length, TOP_N - 1));
  const next = [...without.slice(0, at), m, ...without.slice(at)];
  return { list: next.slice(0, TOP_N), bumped: next.length > TOP_N ? next[TOP_N] : null };
}
export function topMove(list: ClubMovie[], index: number, delta: -1 | 1): ClubMovie[] {
  const j = index + delta;
  if (index < 0 || index >= list.length || j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[index], next[j]] = [next[j], next[index]];
  return next;
}

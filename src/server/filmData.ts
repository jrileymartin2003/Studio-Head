// Builds the big film list for the Daily Matinee games from TMDB: top-billed cast, director, parent studio,
// worldwide gross and a one-word genre for the most-voted movies. Run with `npm run films`.
import type { Genre } from '../lib/games/films';

type FetchLike = typeof fetch;
export interface FilmRecord { title: string; year: number; cast: string[]; studio: string; gross: number; director: string; genre: Genre; genres?: Genre[]; directors?: string[] }

const API = 'https://api.themoviedb.org/3';

/** Parent-studio names, checked against a film's production companies in order. */
const STUDIOS: Array<[RegExp, string]> = [
  [/warner|new line|dc (films|entertainment)|castle rock/i, 'Warner Bros.'], [/universal|dreamworks animation|illumination/i, 'Universal'],
  [/focus features/i, 'Focus'], [/paramount/i, 'Paramount'], [/walt disney|pixar|marvel studios|lucasfilm|touchstone|hollywood pictures|disneynature/i, 'Disney'],
  [/searchlight|fox searchlight/i, 'Searchlight'], [/20th century|twentieth century|fox 2000/i, '20th Century'], [/columbia|sony|tristar|screen gems/i, 'Sony'],
  [/lionsgate|summit entertainment/i, 'Lionsgate'], [/miramax/i, 'Miramax'], [/metro-goldwyn|\bmgm\b|united artists|orion/i, 'MGM'],
  [/\ba24\b/i, 'A24'], [/netflix/i, 'Netflix'], [/amazon|apple/i, 'Streaming'], [/weinstein/i, 'Weinstein'],
];
export function parentStudio(companies: string[]): string {
  for (const c of companies) for (const [re, name] of STUDIOS) if (re.test(c)) return name;
  return companies[0] ?? 'Independent';
}

const GENRE: Record<string, Genre> = {
  Action: 'Action', Adventure: 'Action', War: 'Action', Western: 'Action', Comedy: 'Comedy', Animation: 'Comedy', Family: 'Comedy',
  Horror: 'Horror', Thriller: 'Thriller', Crime: 'Thriller', Mystery: 'Thriller', 'Science Fiction': 'Sci-Fi', Fantasy: 'Sci-Fi',
  Drama: 'Drama', Romance: 'Drama', History: 'Drama', Music: 'Drama', Documentary: 'Drama',
};
/** TMDB lists a film's main genre first. */
export function oneGenre(names: string[]): Genre {
  for (const n of names) if (GENRE[n]) return GENRE[n];
  return 'Drama';
}

/** Every game genre a film's TMDB genres map to, main first. A film tagged Crime, Comedy and Thriller is all three kinds of game genre. */
export function allGenres(names: string[]): Genre[] {
  const out: Genre[] = [];
  for (const n of names) { const g = GENRE[n]; if (g && !out.includes(g)) out.push(g); }
  return out.length ? out : ['Drama'];
}

interface Detail {
  title: string; release_date?: string; revenue?: number; genres?: Array<{ name: string }>; production_companies?: Array<{ name: string }>;
  credits?: { cast?: Array<{ name: string; order?: number }>; crew?: Array<{ name: string; job: string }> };
}
/** `loose` keeps films missing a director, a gross or a full cast (Deep Cut only needs the fields its prompt uses). */
export function toRecord(d: Detail, loose = false): FilmRecord | null {
  const year = Number((d.release_date ?? '').slice(0, 4));
  const cast = [...(d.credits?.cast ?? [])].sort((a, b) => (a.order ?? 99) - (b.order ?? 99)).map((c) => c.name).filter((n, i, all) => n && all.indexOf(n) === i).slice(0, 10);
  const director = d.credits?.crew?.find((c) => c.job === 'Director')?.name ?? (loose ? '' : undefined);
  const gross = Math.round((d.revenue ?? 0) / 1e6);
  const directors = [...new Set((d.credits?.crew ?? []).filter((c) => c.job === 'Director').map((c) => c.name).filter(Boolean))].slice(0, 4);
  const genres = allGenres((d.genres ?? []).map((g) => g.name));
  const more = { ...(genres.length > 1 ? { genres } : {}), ...(directors.length > 1 ? { directors } : {}) }; // saved only when there is more than the main one
  if (loose) return year && d.title ? { title: d.title, year, cast, studio: parentStudio((d.production_companies ?? []).map((c) => c.name)), gross, director: director ?? '', genre: oneGenre((d.genres ?? []).map((g) => g.name)), ...more } : null;
  if (!year || cast.length < 3 || !director || gross < 1 || !d.title) return null; // the games need all of these
  return { title: d.title, year, cast, studio: parentStudio((d.production_companies ?? []).map((c) => c.name)), gross, director, genre: oneGenre((d.genres ?? []).map((g) => g.name)), ...more };
}

async function get<T>(path: string, token: string, f: FetchLike, tries = 3): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      const res = await f(`${API}${path}`, { headers: { Authorization: `Bearer ${token}`, accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
      if (res.status === 429 && i < tries) { await new Promise((r) => setTimeout(r, 1500 * (i + 1))); continue; }
      if (!res.ok) throw new Error(`TMDB ${res.status}`);
      return (await res.json()) as T;
    } catch (e) { if (i >= tries) throw e; }
  }
}

export interface BuildOptions { want?: number; minVotes?: number; maxMinutes?: number; concurrency?: number; fetchFn?: FetchLike; log?: (s: string) => void }

/** Candidate films are collected year by year (TMDB lists at most 10,000 results per query), then ranked by votes. */
export async function buildFilmData(token: string, o: BuildOptions = {}): Promise<FilmRecord[]> {
  const want = o.want ?? 1000, f = o.fetchFn ?? fetch, log = o.log ?? (() => {});
  const deadline = Date.now() + (o.maxMinutes ?? 30) * 60_000;
  const cands = new Map<number, number>(); // id -> vote count
  const thisYear = new Date().getFullYear();
  for (let year = thisYear; year >= 1960 && cands.size < want * 2; year--) {
    for (let page = 1; page <= 500; page++) {
      const r = await get<{ results: Array<{ id: number; vote_count?: number }>; total_pages?: number }>(
        `/discover/movie?sort_by=vote_count.desc&vote_count.gte=${o.minVotes ?? 250}&include_adult=false&primary_release_year=${year}&page=${page}`, token, f);
      for (const m of r.results ?? []) cands.set(m.id, m.vote_count ?? 0);
      if (!r.results?.length || page >= (r.total_pages ?? 1)) break;
    }
  }
  // most-voted first, so if time runs out the list we have is still the most famous films
  const ids = [...cands].sort((a, b) => b[1] - a[1]).map(([id]) => id).slice(0, Math.ceil(want * 1.4));
  log(`${ids.length} candidate films, fetching details`);
  const out: Array<{ i: number; rec: FilmRecord }> = [];
  const titles = new Set<string>();
  let next = 0, done = 0;
  const worker = async () => {
    while (next < ids.length && Date.now() < deadline) {
      const i = next++;
      try {
        const rec = toRecord(await get<Detail>(`/movie/${ids[i]}?append_to_response=credits`, token, f));
        const key = rec?.title.toLowerCase();
        if (rec && key && !titles.has(key)) { titles.add(key); out.push({ i, rec }); }
      } catch (e) { log(`skipped ${ids[i]}: ${(e as Error).message}`); }
      if (++done % 500 === 0) log(`${done} of ${ids.length}`);
    }
  };
  await Promise.all(Array.from({ length: o.concurrency ?? 8 }, worker));
  if (next < ids.length) log('Stopped at the time limit; saving the most-voted films found so far.');
  return out.sort((a, b) => a.i - b.i).map((x) => x.rec).slice(0, want);
}

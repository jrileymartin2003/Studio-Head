// Builds the big film list for the Daily Matinee games from TMDB: top-billed cast, director, parent studio,
// worldwide gross and a one-word genre for the most-voted movies. Run with `npm run films`.
import type { Genre } from '../lib/games/films';

type FetchLike = typeof fetch;
export interface FilmRecord { title: string; year: number; cast: string[]; studio: string; gross: number; director: string; genre: Genre }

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

interface Detail {
  title: string; release_date?: string; revenue?: number; genres?: Array<{ name: string }>; production_companies?: Array<{ name: string }>;
  credits?: { cast?: Array<{ name: string; order?: number }>; crew?: Array<{ name: string; job: string }> };
}
export function toRecord(d: Detail): FilmRecord | null {
  const year = Number((d.release_date ?? '').slice(0, 4));
  const cast = [...(d.credits?.cast ?? [])].sort((a, b) => (a.order ?? 99) - (b.order ?? 99)).map((c) => c.name).filter((n, i, all) => n && all.indexOf(n) === i).slice(0, 6);
  const director = d.credits?.crew?.find((c) => c.job === 'Director')?.name;
  const gross = Math.round((d.revenue ?? 0) / 1e6);
  if (!year || cast.length < 3 || !director || gross < 1 || !d.title) return null; // the games need all of these
  return { title: d.title, year, cast, studio: parentStudio((d.production_companies ?? []).map((c) => c.name)), gross, director, genre: oneGenre((d.genres ?? []).map((g) => g.name)) };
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

export async function buildFilmData(token: string, want = 1000, f: FetchLike = fetch, log: (s: string) => void = () => {}): Promise<FilmRecord[]> {
  const ids: number[] = [];
  for (let page = 1; ids.length < want * 1.25 && page <= 100; page++) {
    const r = await get<{ results: Array<{ id: number }> }>(`/discover/movie?sort_by=vote_count.desc&vote_count.gte=1500&include_adult=false&primary_release_date.gte=1960-01-01&primary_release_date.lte=${new Date().getFullYear()}-12-31&page=${page}`, token, f);
    if (!r.results?.length) break;
    ids.push(...r.results.map((m) => m.id));
  }
  const out: Array<{ i: number; rec: FilmRecord }> = [];
  const titles = new Set<string>();
  let next = 0;
  const worker = async () => {
    while (next < ids.length) {
      const i = next++;
      const id = ids[i];
      try {
        const rec = toRecord(await get<Detail>(`/movie/${id}?append_to_response=credits`, token, f));
        const key = rec?.title.toLowerCase();
        if (rec && key && !titles.has(key)) { titles.add(key); out.push({ i, rec }); }
      } catch (e) { log(`skipped ${id}: ${(e as Error).message}`); }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  // keep the order of the discover list (most-voted first) and trim to the requested size
  return out.sort((a, b) => a.i - b.i).map((x) => x.rec).slice(0, want);
}

// Typed TMDB client over fetch. Network goes through an injectable fetch so tests never hit the internet.
// LICENSING: TMDB's API is free for non-commercial use with attribution. A commercial product needs a commercial license.
import type { CastMember } from './types';

export const TMDB_API_BASE = 'https://api.themoviedb.org/3';
export const IMAGE_BASE = 'https://image.tmdb.org/t/p/';
/** Required attribution text when shown to users (see README). */
export const TMDB_ATTRIBUTION = 'This product uses the TMDB API but is not endorsed or certified by TMDB.';

export function imageUrl(path: string | null, size: 'w185' | 'w342' | 'w500' | 'w780' | 'original' = 'w500'): string | null {
  return path ? `${IMAGE_BASE}${size}${path}` : null;
}

export interface TmdbDiscoverItem {
  id: number;
  title: string;
  release_date?: string;
  poster_path?: string | null;
}
export interface TmdbDiscoverPage {
  results: TmdbDiscoverItem[];
  totalPages: number;
}

/** Raw shape of GET /movie/{id}?append_to_response=credits,videos,release_dates (fields we read). */
export interface TmdbRawDetails {
  id: number;
  title: string;
  overview?: string;
  status?: string; // Rumored | Planned | In Production | Post Production | Released | Canceled
  release_date?: string;
  poster_path?: string | null;
  budget?: number;
  genres?: Array<{ id: number; name: string }>;
  production_companies?: Array<{ name: string }>;
  credits?: { cast?: Array<{ name: string; character?: string; profile_path?: string | null; order?: number }> };
  videos?: { results?: Array<{ key: string; site: string; type: string; official?: boolean }> };
  release_dates?: { results?: Array<{ iso_3166_1: string; release_dates: Array<{ type: number; release_date: string }> }> };
}

export interface TmdbMovie {
  tmdbId: number;
  title: string;
  overview: string | null;
  posterPath: string | null;
  genres: string[];
  studio: string | null;
  budget: number | null;
  releaseDate: string | null; // US theatrical, 'YYYY-MM-DD'
  cast: CastMember[];
  trailerKey: string | null;
  listed: boolean; // false when TMDB marks the film Canceled
}

export interface TmdbClient {
  discoverUpcoming(p: { from: string; to: string; page: number }): Promise<TmdbDiscoverPage>;
  /** Returns null when TMDB answers 404 (movie removed). */
  getMovieDetails(tmdbId: number): Promise<TmdbMovie | null>;
}

/** Earliest US theatrical (type 3) date; falls back to limited (type 2), then the plain release_date. */
export function pickUsTheatricalDate(d: TmdbRawDetails): string | null {
  const us = d.release_dates?.results?.find((r) => r.iso_3166_1 === 'US');
  const dates = (type: number) =>
    (us?.release_dates ?? []).filter((x) => x.type === type && x.release_date).map((x) => x.release_date.slice(0, 10)).sort();
  return dates(3)[0] ?? dates(2)[0] ?? (d.release_date ? d.release_date.slice(0, 10) : null);
}

export function pickTrailerKey(d: TmdbRawDetails): string | null {
  const vids = (d.videos?.results ?? []).filter((v) => v.site === 'YouTube' && v.type === 'Trailer');
  return (vids.find((v) => v.official) ?? vids[0])?.key ?? null;
}

export function normalizeDetails(d: TmdbRawDetails): TmdbMovie {
  return {
    tmdbId: d.id,
    title: d.title,
    overview: d.overview || null,
    posterPath: d.poster_path ?? null,
    genres: (d.genres ?? []).map((g) => g.name),
    studio: d.production_companies?.[0]?.name ?? null,
    budget: d.budget && d.budget > 0 ? d.budget : null,
    releaseDate: pickUsTheatricalDate(d),
    cast: (d.credits?.cast ?? [])
      .sort((a, b) => (a.order ?? 999) - (b.order ?? 999))
      .slice(0, 8)
      .map((c) => ({ name: c.name, character: c.character ?? null, profilePath: c.profile_path ?? null })),
    trailerKey: pickTrailerKey(d),
    listed: d.status !== 'Canceled',
  };
}

export interface TmdbOptions {
  token?: string; // v4 read access token; defaults to TMDB_READ_TOKEN
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  maxRetries?: number;
  baseUrl?: string;
}

export function createTmdbClient(opts: TmdbOptions = {}): TmdbClient {
  const token = opts.token ?? process.env.TMDB_READ_TOKEN ?? '';
  const doFetch = opts.fetchImpl ?? fetch;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const maxRetries = opts.maxRetries ?? 4;
  const base = opts.baseUrl ?? TMDB_API_BASE;

  async function get(path: string, params: Record<string, string | number> = {}): Promise<Response> {
    const url = new URL(base + path);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
    for (let attempt = 0; ; attempt++) {
      const res = await doFetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
      if (res.status === 429 || res.status >= 500) {
        if (attempt >= maxRetries) throw new Error(`TMDB ${path} failed with ${res.status} after ${attempt + 1} attempts`);
        const retryAfter = Number(res.headers.get('retry-after'));
        const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : Math.min(30_000, 500 * 2 ** attempt);
        await sleep(wait);
        continue;
      }
      return res;
    }
  }

  return {
    async discoverUpcoming({ from, to, page }) {
      const res = await get('/discover/movie', {
        region: 'US', with_release_type: 3, include_adult: 'false', sort_by: 'popularity.desc',
        'release_date.gte': from, 'release_date.lte': to, page,
      });
      if (!res.ok) throw new Error(`TMDB discover failed with ${res.status}`);
      const json = (await res.json()) as { results?: TmdbDiscoverItem[]; total_pages?: number };
      return { results: json.results ?? [], totalPages: json.total_pages ?? 1 };
    },
    async getMovieDetails(tmdbId) {
      const res = await get(`/movie/${tmdbId}`, { append_to_response: 'credits,videos,release_dates' });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`TMDB movie ${tmdbId} failed with ${res.status}`);
      return normalizeDetails((await res.json()) as TmdbRawDetails);
    },
  };
}

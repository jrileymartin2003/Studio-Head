// Box-office and review provider interfaces, plus a manual-table implementation.
//
// >>> PLUG-IN POINT <<<
// Box-office numbers and review scores are NOT free to redistribute. Do not scrape Box Office Mojo,
// The Numbers or Rotten Tomatoes. For production, implement BoxOfficeProvider / ReviewProvider against a
// licensed feed (for example The Numbers via OpusData, Comscore, or a licensed review API) and pass it to
// runMondayLock. Until then, ManualBoxOfficeProvider reads rows an admin staged through a CSV import.
import { cinemaScoreToPct } from './scoring';
import type { BoxOfficeRow, ReviewSnapshot } from './types';

export interface ProviderMovie {
  id: string;
  tmdbId: number;
  releaseDate: string;
}

export interface BoxOfficeInput {
  tmdbId: number;
  weekendStart: string;
  wwWeekend: number;
  wwCumulative: number;
  domCumulative: number | null;
  isFinal: boolean;
}
export interface ReviewInput {
  tmdbId: number;
  criticsPct: number | null;
  audiencePct: number | null;
  audienceSource: 'rt' | 'cinemascore' | 'manual' | null;
}

export interface BoxOfficeProvider {
  /** Weekend actuals (estimates are fine with isFinal=false) for the given movies. Rows may be omitted when unknown. */
  getWeekend(p: { weekendStart: string; movies: ProviderMovie[] }): Promise<Array<Omit<BoxOfficeRow, 'weekendIndex'>>>;
}
export interface ReviewProvider {
  /** Current critic/audience percentages. Omit a movie when nothing is published yet. */
  getReviews(p: { movies: ProviderMovie[] }): Promise<Array<Omit<ReviewSnapshot, 'capturedAt'>>>;
}

/** What the manual providers need from storage (implemented by Repo). */
export interface ManualInputSource {
  listBoxOfficeInputs(weekendStart: string): Promise<BoxOfficeInput[]>;
  listReviewInputs(): Promise<ReviewInput[]>;
}

export class ManualBoxOfficeProvider implements BoxOfficeProvider {
  constructor(private readonly src: ManualInputSource) {}
  async getWeekend({ weekendStart, movies }: { weekendStart: string; movies: ProviderMovie[] }) {
    const byTmdb = new Map(movies.map((m) => [m.tmdbId, m]));
    const rows = await this.src.listBoxOfficeInputs(weekendStart);
    return rows
      .filter((r) => byTmdb.has(r.tmdbId))
      .map((r) => ({
        movieId: byTmdb.get(r.tmdbId)!.id,
        weekendStart,
        wwWeekend: r.wwWeekend,
        wwCumulative: r.wwCumulative,
        domCumulative: r.domCumulative,
        source: 'manual',
        isFinal: r.isFinal,
      }));
  }
}

export class ManualReviewProvider implements ReviewProvider {
  constructor(private readonly src: ManualInputSource) {}
  async getReviews({ movies }: { movies: ProviderMovie[] }) {
    const byTmdb = new Map(movies.map((m) => [m.tmdbId, m]));
    const rows = await this.src.listReviewInputs();
    return rows
      .filter((r) => byTmdb.has(r.tmdbId))
      .map((r) => ({ movieId: byTmdb.get(r.tmdbId)!.id, criticsPct: r.criticsPct, audiencePct: r.audiencePct, audienceSource: r.audienceSource }));
  }
}

/** Parse an admin CSV: tmdb_id,weekend_start,ww_weekend,ww_cumulative,dom_cumulative,is_final (header row required). */
export function parseBoxOfficeCsv(csv: string): BoxOfficeInput[] {
  const lines = csv.trim().split(/\r?\n/).filter(Boolean);
  const head = lines.shift()?.split(',').map((h) => h.trim().toLowerCase()) ?? [];
  const col = (name: string) => {
    const i = head.indexOf(name);
    if (i < 0) throw new Error(`CSV is missing column ${name}`);
    return i;
  };
  const [iT, iW, iWk, iC, iD, iF] = ['tmdb_id', 'weekend_start', 'ww_weekend', 'ww_cumulative', 'dom_cumulative', 'is_final'].map(col);
  return lines.map((line, n) => {
    const c = line.split(',').map((x) => x.trim());
    const num = (s: string) => {
      const v = Number(s);
      if (!Number.isFinite(v)) throw new Error(`CSV line ${n + 2}: "${s}" is not a number`);
      return v;
    };
    return {
      tmdbId: num(c[iT]),
      weekendStart: c[iW],
      wwWeekend: num(c[iWk]),
      wwCumulative: num(c[iC]),
      domCumulative: c[iD] === '' || c[iD] === undefined ? null : num(c[iD]),
      isFinal: ['1', 'true', 'yes', 'final'].includes((c[iF] ?? '').toLowerCase()),
    };
  });
}

/** Review value for the audience column: accepts "88" or a CinemaScore grade such as "A-". */
export function parseAudienceValue(raw: string): { pct: number | null; source: 'rt' | 'cinemascore' | 'manual' | null } {
  const t = raw.trim();
  if (!t) return { pct: null, source: null };
  const n = Number(t);
  if (Number.isFinite(n)) return { pct: n, source: 'rt' };
  const g = cinemaScoreToPct(t);
  return { pct: g, source: g === null ? null : 'cinemascore' };
}

/** Parse an admin CSV: tmdb_id,critics_pct,audience (audience is a percent or a CinemaScore grade). Header row required. */
export function parseReviewCsv(csv: string): ReviewInput[] {
  const lines = csv.trim().split(/\r?\n/).filter(Boolean);
  const head = lines.shift()?.split(',').map((h) => h.trim().toLowerCase()) ?? [];
  const col = (name: string) => {
    const i = head.indexOf(name);
    if (i < 0) throw new Error(`CSV is missing column ${name}`);
    return i;
  };
  const [iT, iC, iA] = ['tmdb_id', 'critics_pct', 'audience'].map(col);
  return lines.map((line, n) => {
    const c = line.split(',').map((x) => x.trim());
    const tmdbId = Number(c[iT]);
    if (!Number.isFinite(tmdbId)) throw new Error(`CSV line ${n + 2}: "${c[iT]}" is not a TMDB id`);
    let critics: number | null = null;
    if (c[iC] !== undefined && c[iC] !== '') {
      critics = Number(c[iC]);
      if (!Number.isFinite(critics) || critics < 0 || critics > 100) throw new Error(`CSV line ${n + 2}: critics_pct must be 0 to 100`);
    }
    const aud = parseAudienceValue(c[iA] ?? '');
    if (c[iA] && aud.pct === null) throw new Error(`CSV line ${n + 2}: "${c[iA]}" is not a percent or a CinemaScore grade`);
    if (aud.pct !== null && (aud.pct < 0 || aud.pct > 100)) throw new Error(`CSV line ${n + 2}: audience must be 0 to 100`);
    return { tmdbId, criticsPct: critics, audiencePct: aud.pct, audienceSource: aud.source };
  });
}

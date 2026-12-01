// Cinema club extras: yearly stats, taste comparison, import parsing and taste hints for the Studio side. Pure, no network.
import { buildTaste, genreAffinity, norm } from './club';
import type { ClubMovie, DiaryEntry, TasteProfile } from './club';
import type { Movie } from './types';

// ---------- Year in film ----------
export interface YearStats {
  year: string; count: number; rated: number; avg: number;
  buckets: number[]; // counts for 0.5, 1, ... 5 stars (10 buckets)
  perMonth: number[]; // 12
  genres: Array<{ name: string; count: number }>;
  directors: Array<{ name: string; count: number }>;
  places: Record<string, number>; rewatches: number;
  best: DiaryEntry[]; lowest: DiaryEntry | null; busiestMonth: number | null;
}
export const yearsOf = (entries: DiaryEntry[]): string[] => [...new Set(entries.map((e) => e.watchedOn.slice(0, 4)).filter((y) => /^\d{4}$/.test(y)))].sort().reverse();

export function yearStats(entries: DiaryEntry[], year: string): YearStats {
  const e = entries.filter((x) => x.watchedOn.startsWith(year));
  const rated = e.filter((x) => x.rating > 0);
  const buckets = Array<number>(10).fill(0);
  for (const x of rated) buckets[Math.round(x.rating * 2) - 1]++;
  const perMonth = Array<number>(12).fill(0);
  for (const x of e) { const m = Number(x.watchedOn.slice(5, 7)) - 1; if (m >= 0 && m < 12) perMonth[m]++; }
  const tally = (pick: (x: DiaryEntry) => string[]) => {
    const m = new Map<string, number>();
    for (const x of e) for (const k of pick(x)) m.set(k, (m.get(k) ?? 0) + 1);
    return [...m].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  };
  const places: Record<string, number> = {};
  for (const x of e) if (x.where) places[x.where] = (places[x.where] ?? 0) + 1;
  const byRating = [...rated].sort((a, b) => b.rating - a.rating || a.watchedOn.localeCompare(b.watchedOn));
  const maxMonth = Math.max(...perMonth);
  return {
    year, count: e.length, rated: rated.length, avg: rated.length ? rated.reduce((s, x) => s + x.rating, 0) / rated.length : 0,
    buckets, perMonth, genres: tally((x) => x.genres).slice(0, 6), directors: tally((x) => (x.director ? [x.director] : [])).slice(0, 5),
    places, rewatches: e.filter((x) => x.rewatch).length, best: byRating.slice(0, 3), lowest: byRating.length > 3 ? byRating[byRating.length - 1] : null,
    busiestMonth: maxMonth > 0 ? perMonth.indexOf(maxMonth) : null,
  };
}

// ---------- Compare with a friend ----------
export interface SharedFilm { title: string; year: string; mine: number; theirs: number }
export interface Comparison {
  match: number | null; // 0-100, null when there is too little to compare
  shared: SharedFilm[]; theyLoved: DiaryEntry[]; youLoved: DiaryEntry[];
}
const idOf = (m: ClubMovie) => `${norm(m.title)}|${m.year}`;

function cosine(a: TasteProfile, b: TasteProfile): number | null {
  const names = new Set([...a.genres, ...b.genres].map((g) => g.name));
  if (!names.size) return null;
  const wa = new Map(a.genres.map((g) => [g.name, g.weight])), wb = new Map(b.genres.map((g) => [g.name, g.weight]));
  let dot = 0, na = 0, nb = 0;
  for (const n of names) { const x = wa.get(n) ?? 0, y = wb.get(n) ?? 0; dot += x * y; na += x * x; nb += y * y; }
  return na && nb ? dot / Math.sqrt(na * nb) : null;
}

export function compareDiaries(mine: DiaryEntry[], theirs: DiaryEntry[]): Comparison {
  const theirById = new Map(theirs.filter((t) => t.rating > 0).map((t) => [idOf(t), t]));
  const mineRated = mine.filter((m) => m.rating > 0);
  const shared: SharedFilm[] = [];
  for (const m of mineRated) { const t = theirById.get(idOf(m)); if (t) shared.push({ title: m.title, year: m.year, mine: m.rating, theirs: t.rating }); }
  const seenByMe = new Set(mine.map(idOf)), seenByThem = new Set(theirs.map(idOf));
  const genre = cosine(buildTaste(mineRated), buildTaste(theirs.filter((t) => t.rating > 0)));
  const ratingScore = shared.length >= 2 ? 1 - shared.reduce((s, f) => s + Math.abs(f.mine - f.theirs), 0) / shared.length / 4.5 : null;
  let match: number | null = null;
  if (ratingScore !== null && genre !== null) match = 0.6 * ratingScore + 0.4 * ((genre + 1) / 2);
  else if (genre !== null) match = (genre + 1) / 2;
  const loved = (list: DiaryEntry[], other: Set<string>) => list.filter((x) => x.rating >= 4 && !other.has(idOf(x))).sort((a, b) => b.rating - a.rating).slice(0, 8);
  return { match: match === null ? null : Math.round(Math.max(0, Math.min(1, match)) * 100), shared: shared.sort((a, b) => Math.abs(b.mine - b.theirs) - Math.abs(a.mine - a.theirs)), theyLoved: loved(theirs, seenByMe), youLoved: loved(mine, seenByThem) };
}

// ---------- Import ----------
export interface ImportRow { title: string; year?: string; rating?: number; watchedOn?: string; rewatch?: boolean }

function csvLine(line: string): string[] {
  const out: string[] = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true; else if (c === ',') { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur);
  return out.map((x) => x.trim());
}
const okDate = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined);

/** Reads a Letterboxd export (diary.csv or ratings.csv) or a plain list: one film per line, "Title (Year)" or just "Title". */
export function parseImport(text: string, limit = 500): ImportRow[] {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return [];
  const head = csvLine(lines[0]).map((h) => h.toLowerCase());
  const nameI = head.findIndex((h) => h === 'name' || h === 'title');
  const yearI = head.indexOf('year');
  const rows: ImportRow[] = [];
  if (nameI >= 0 && yearI >= 0) {
    const ratingI = head.indexOf('rating'), rewI = head.indexOf('rewatch');
    const watchedI = head.indexOf('watched date') >= 0 ? head.indexOf('watched date') : head.indexOf('date');
    for (const l of lines.slice(1, limit + 1)) {
      const c = csvLine(l);
      const title = c[nameI]; if (!title) continue;
      const r = Number(c[ratingI]);
      rows.push({ title, year: /^\d{4}$/.test(c[yearI] ?? '') ? c[yearI] : undefined, rating: r >= 0.5 && r <= 5 ? Math.round(r * 2) / 2 : undefined, watchedOn: okDate(c[watchedI]), rewatch: /^yes$/i.test(c[rewI] ?? '') || undefined });
    }
    return rows;
  }
  for (const raw of lines.slice(0, limit)) {
    const l = raw.replace(/^\s*(\d+[.)]|[-*•])\s+/, '').trim();
    let m = l.match(/^(.*?)\s*\((\d{4})\)\s*$/) ?? l.match(/^(.*?),\s*(\d{4})$/);
    const title = (m ? m[1] : l).replace(/^"|"$/g, '').trim();
    if (title) rows.push({ title: title.slice(0, 200), year: m ? m[2] : undefined });
  }
  return rows;
}

// ---------- Studio side ----------
/** A Studio-side film as a diary/watchlist movie. Keyed separately from TMDB ids, because demo ids are not real. */
export function studioToClub(m: Movie): ClubMovie {
  return {
    key: `studio:${m.id}`, tmdbId: null, title: m.title, year: m.releaseDate?.slice(0, 4) ?? '', posterPath: m.posterPath, genres: m.genres,
    overview: (m.overview ?? '').slice(0, 300), director: m.cast.find((c) => c.character === 'Director')?.name ?? null,
  };
}

/** Does a film match what your diary says you like? Needs at least 3 rated films. */
export function tasteHint(genres: string[], taste: TasteProfile): { score: number; liked: string[]; fit: boolean } | null {
  if (taste.rated < 3) return null;
  const score = genreAffinity(genres, taste);
  const likedSet = new Set(taste.genres.filter((g) => g.weight > 0).map((g) => g.name));
  const liked = genres.filter((g) => likedSet.has(g));
  return { score, liked, fit: score >= 0.3 && liked.length > 0 };
}

export interface SlateTaste { fit: number; total: number; ratedCount: number; myAvgPct: number | null; criticsAvgPct: number | null }
export function slateTaste(entries: DiaryEntry[], films: Array<{ movie: Movie; criticsPct: number | null }>): SlateTaste | null {
  const taste = buildTaste(entries);
  if (taste.rated < 3 || !films.length) return null;
  const fit = films.filter((f) => tasteHint(f.movie.genres, taste)?.fit).length;
  const mine = films.map((f) => ({ f, e: entries.find((e) => e.key === `studio:${f.movie.id}` && e.rating > 0) })).filter((x) => x.e);
  const withCritics = mine.filter((x) => x.f.criticsPct !== null);
  return {
    fit, total: films.length, ratedCount: mine.length,
    myAvgPct: mine.length ? (mine.reduce((s, x) => s + x.e!.rating, 0) / mine.length) * 20 : null,
    criticsAvgPct: withCritics.length ? withCritics.reduce((s, x) => s + x.f.criticsPct!, 0) / withCritics.length : null,
  };
}

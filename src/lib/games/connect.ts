// Six Degrees: get from one actor to another, one shared film at a time. Pure and fully testable.
import { FILMS, POPULAR, type Film } from './films';
import { dateKey, hash, rng } from './daily';
import { seedFor, type Level } from './level';
import { STAR_ENTRIES } from './facts';

export const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const foldedCast = new Map<Film, string[]>(); // each film's cast, folded once (folding is the slow part of a search)
const filmsOf = new Map<string, Film[]>(); // folded actor -> films
const actorName = new Map<string, string>(); // folded -> display
for (const f of FILMS) foldedCast.set(f, f.cast.map(fold));
for (const f of FILMS) for (const a of f.cast) {
  const k = fold(a);
  actorName.set(k, a);
  filmsOf.set(k, [...(filmsOf.get(k) ?? []), f]);
}
export const ACTORS: string[] = [...actorName.values()].sort((a, b) => a.localeCompare(b));
export const filmsWith = (actor: string): Film[] => filmsOf.get(fold(actor)) ?? [];
export const findFilm = (title: string): Film | undefined => FILMS.find((f) => fold(f.title) === fold(title));
export const inFilm = (film: Film, actor: string) => film.cast.some((a) => fold(a) === fold(actor));
export const canonicalActor = (name: string): string | undefined => actorName.get(fold(name));

/** Fewest films needed to get from `from` to `to` (1 = they share a film), and one such path. null when not connected. */
export function shortest(from: string, to: string): { films: number; path: Array<{ film: Film; actor: string }> } | null {
  const start = fold(from), goal = fold(to);
  if (!filmsOf.has(start) || !filmsOf.has(goal)) return null;
  if (start === goal) return { films: 0, path: [] };
  const seen = new Set([start]);
  const back = new Map<string, { via: Film; from: string }>();
  let frontier = [start];
  while (frontier.length) {
    const next: string[] = [];
    for (const a of frontier) for (const f of filmsOf.get(a) ?? []) for (const c of f.cast) {
      const k = fold(c);
      if (seen.has(k)) continue;
      seen.add(k); back.set(k, { via: f, from: a }); next.push(k);
      if (k === goal) {
        const path: Array<{ film: Film; actor: string }> = [];
        for (let cur = goal; cur !== start;) { const b = back.get(cur)!; path.unshift({ film: b.via, actor: actorName.get(cur)! }); cur = b.from; }
        return { films: path.length, path };
      }
    }
    frontier = next;
  }
  return null;
}

export interface Puzzle { from: string; to: string; par: number; id: string }

/** Par (films needed) by weekday, Sun..Sat. Easy is short, medium is 2 to 3 moves, cinephile is long. */
const DIFFICULTY: Record<Level, number[]> = { easy: [1, 2, 1, 2, 2, 2, 2], medium: [3, 2, 2, 3, 3, 2, 3], cinephile: [4, 3, 3, 4, 4, 4, 5] };
/** Distance (in films) from `start` to every actor reachable from it, by breadth-first search. */
function distancesFrom(start: string): Map<string, number> {
  const dist = new Map<string, number>([[fold(start), 0]]);
  let frontier = [fold(start)];
  while (frontier.length) {
    const next: string[] = [];
    for (const a of frontier) for (const f of filmsOf.get(a) ?? []) for (const k of foldedCast.get(f)!) {
      if (!dist.has(k)) { dist.set(k, dist.get(a)! + 1); next.push(k); }
    }
    frontier = next;
  }
  return dist;
}
// Who can start or end a puzzle. Stars: in two or more blockbusters. Known: in a blockbuster and at least two films, or in three popular ones.
// Cinephile puzzles prefer the character actors (two or more films, never a star). Players may route through any film and any actor.
const starFilmCount = new Map<string, number>();
for (const e of STAR_ENTRIES) for (const a of e.cast) { const k = fold(a); starFilmCount.set(k, (starFilmCount.get(k) ?? 0) + 1); }
const popularCount = new Map<string, number>();
for (const f of POPULAR) for (const a of f.cast) { const k = fold(a); popularCount.set(k, (popularCount.get(k) ?? 0) + 1); }
const isStar = (k: string) => (starFilmCount.get(k) ?? 0) >= 2;
const isKnown = (k: string) => isStar(k) || ((starFilmCount.get(k) ?? 0) >= 1 && (filmsOf.get(k)?.length ?? 0) >= 2) || (popularCount.get(k) ?? 0) >= 3;
const isDeep = (k: string) => (filmsOf.get(k)?.length ?? 0) >= 2 && !isStar(k) && (popularCount.get(k) ?? 0) >= 1;
const qualifies: Record<Level, (k: string) => boolean> = { easy: isStar, medium: isKnown, cinephile: isDeep };
const allowed = (level: Level): string[] => { const f = ACTORS.filter((a) => qualifies[level](fold(a))); return f.length >= 8 ? f : ACTORS.filter((a) => (filmsOf.get(fold(a))?.length ?? 0) >= 2); };
const pools = new Map<Level, string[]>();
const poolOf = (level: Level) => { let p = pools.get(level); if (!p) { p = allowed(level); pools.set(level, p); } return p; };

/** The puzzle for a date and level. Same date and level, same puzzle, for everyone. */
export function dailyPuzzle(key = dateKey(), level: Level = 'medium'): Puzzle {
  const [y, mo, d] = key.split('-').map(Number);
  const want = DIFFICULTY[level][new Date(y, mo - 1, d).getDay()];
  return pick(seedFor(`daily:${key}`, level), want, level);
}
/** A random extra puzzle for practice. Does not count toward streaks. */
export function practicePuzzle(seed: string, want?: number, level: Level = 'medium'): Puzzle {
  const w = want ?? (level === 'easy' ? 2 : level === 'medium' ? 3 : 4);
  return pick(seedFor(`practice:${seed}`, level), w, level);
}

function pick(seed: string, want: number, level: Level): Puzzle {
  const ok = qualifies[level], pool = poolOf(level);
  // Take a seeded starting actor, search outward, and use a target exactly `want` films away. After a few tries on a big
  // film list, settle for one film closer so the page never waits on a long search. Same seed, same puzzle.
  for (let salt = 0; salt < 40; salt++) {
    const r = rng(hash(`${seed}:${salt}`));
    const from = pool[Math.floor(r() * pool.length)];
    const lo = salt < 8 ? want : Math.max(1, want - 1);
    const reach = [...distancesFrom(from)].filter(([k, d]) => d >= lo && d <= want && ok(k) && (filmsOf.get(k)?.length ?? 0) >= 1);
    const best = Math.max(0, ...reach.map(([, d]) => d));
    const targets = reach.filter(([, d]) => d === best).map(([k]) => actorName.get(k)!).sort();
    if (!targets.length) continue;
    return { from, to: targets[Math.floor(r() * targets.length)], par: best, id: seed };
  }
  // Tiny film lists may not have anyone `want` films apart: fall back to the farthest pair from the first start.
  const from = pool[0];
  const far = [...distancesFrom(from)].filter(([k]) => k !== fold(from) && ok(k)).sort((a, b) => b[1] - a[1])[0] ?? [fold(ACTORS[1]), 1];
  return { from, to: actorName.get(far[0]) ?? ACTORS[1], par: far[1], id: seed };
}

export const MAX_FILMS = 6;
export interface Step { film: Film; actor: string } // the film used, and the actor chosen from it
export type Check = { ok: true; film: Film; done: boolean } | { ok: false; reason: string };

/** Is `title` a film that `current` was in? `done` is true when that film also has the target. */
export function checkFilm(current: string, title: string, target: string): Check {
  const film = findFilm(title);
  if (!film) return { ok: false, reason: 'That film is not in the Matinee list. Pick one from the suggestions.' };
  return checkFilmObject(current, film, target);
}
/** Same check for a film object that may have a longer cast than the built-in list (live TMDB cast). */
export function checkFilmObject(current: string, film: Film, target: string): Check {
  if (!inFilm(film, current)) return { ok: false, reason: `${current} is not in the top-billed cast of ${film.title}.` };
  return { ok: true, film, done: inFilm(film, target) };
}

export type Grade = 'perfect' | 'great' | 'made-it' | 'lost';
export function grade(films: number, par: number, won: boolean): Grade {
  if (!won) return 'lost';
  if (films <= par) return 'perfect';
  return films === par + 1 ? 'great' : 'made-it';
}

export function shareText(p: Puzzle, films: number, won: boolean, hints: number, key: string, tag = ''): string {
  const bar = '🎬'.repeat(Math.min(films, MAX_FILMS)) + (won ? '🏆' : '💥');
  return `Studio Head · Six Degrees${tag} · ${key}\n${p.from} ➜ ${p.to}\n${bar} ${won ? `${films} film${films === 1 ? '' : 's'} (par ${p.par})` : `no luck (par ${p.par})`}${hints ? ` · ${hints} hint${hints === 1 ? '' : 's'}` : ''}`;
}

/** Cast with extra names merged in: the original order first, then new names, no duplicates (accents and case ignored). */
export function mergeCast(base: string[], extra: string[], max = 20): string[] {
  const seen = new Set(base.map(fold));
  const out = [...base];
  for (const n of extra) { const k = fold(n); if (k && !seen.has(k)) { seen.add(k); out.push(n); } }
  return out.slice(0, Math.max(max, base.length));
}
/** Cast members of a film matching typed text, best matches (starts-with) first. */
export function castMatches(cast: string[], text: string, exclude: string[] = []): string[] {
  const q = fold(text);
  if (q.length < 1) return [];
  const skip = new Set(exclude.map(fold));
  const hits = cast.filter((a) => !skip.has(fold(a)) && fold(a).includes(q));
  return [...hits.filter((a) => fold(a).startsWith(q)), ...hits.filter((a) => !fold(a).startsWith(q))];
}

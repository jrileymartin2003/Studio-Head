// Six Degrees: get from one actor to another, one shared film at a time. Pure and fully testable.
import { FILMS, type Film } from './films';
import { dateKey, hash, rng } from './daily';

export const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const filmsOf = new Map<string, Film[]>(); // folded actor -> films
const actorName = new Map<string, string>(); // folded -> display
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

const DIFFICULTY = [3, 2, 2, 3, 3, 4, 4]; // Sun..Sat: easy early in the week, hardest at the weekend
let pairCache: Map<number, Array<[string, string]>> | null = null;
function pairsByDistance(): Map<number, Array<[string, string]>> {
  if (pairCache) return pairCache;
  const m = new Map<number, Array<[string, string]>>();
  for (const a of ACTORS) for (const b of ACTORS) {
    if (a >= b) continue;
    // only actors with at least two films make fair puzzles
    if (filmsWith(a).length < 2 || filmsWith(b).length < 2) continue;
    const s = shortest(a, b);
    if (s && s.films >= 2) m.set(s.films, [...(m.get(s.films) ?? []), [a, b]]);
  }
  return (pairCache = m);
}

/** The puzzle for a date. Same date, same puzzle, for everyone. */
export function dailyPuzzle(key = dateKey()): Puzzle {
  const [y, mo, d] = key.split('-').map(Number);
  const want = DIFFICULTY[new Date(y, mo - 1, d).getDay()];
  return pick(`daily:${key}`, want);
}
/** A random extra puzzle for practice. Does not count toward streaks. */
export function practicePuzzle(seed: string, want = 3): Puzzle { return pick(`practice:${seed}`, want); }

function pick(seed: string, want: number): Puzzle {
  const all = pairsByDistance();
  const list = all.get(want) ?? all.get(3) ?? [...all.values()][0];
  const r = rng(hash(seed))();
  const [a, b] = list[Math.floor(r * list.length)];
  // swap direction deterministically so it is not always alphabetical
  const flip = hash(seed + 'dir') % 2 === 1;
  const [from, to] = flip ? [b, a] : [a, b];
  return { from, to, par: shortest(from, to)!.films, id: seed };
}

export const MAX_FILMS = 6;
export interface Step { film: Film; actor: string } // the film used, and the actor chosen from it
export type Check = { ok: true; film: Film; done: boolean } | { ok: false; reason: string };

/** Is `title` a film that `current` was in? `done` is true when that film also has the target. */
export function checkFilm(current: string, title: string, target: string): Check {
  const film = findFilm(title);
  if (!film) return { ok: false, reason: 'That film is not in the Matinee list. Pick one from the suggestions.' };
  if (!inFilm(film, current)) return { ok: false, reason: `${current} is not in the top-billed cast of ${film.title}.` };
  return { ok: true, film, done: inFilm(film, target) };
}

export type Grade = 'perfect' | 'great' | 'made-it' | 'lost';
export function grade(films: number, par: number, won: boolean): Grade {
  if (!won) return 'lost';
  if (films <= par) return 'perfect';
  return films === par + 1 ? 'great' : 'made-it';
}

export function shareText(p: Puzzle, films: number, won: boolean, hints: number, key: string): string {
  const bar = '🎬'.repeat(Math.min(films, MAX_FILMS)) + (won ? '🏆' : '💥');
  return `Studio Head · Six Degrees · ${key}\n${p.from} ➜ ${p.to}\n${bar} ${won ? `${films} film${films === 1 ? '' : 's'} (par ${p.par})` : `no luck (par ${p.par})`}${hints ? ` · ${hints} hint${hints === 1 ? '' : 's'}` : ''}`;
}

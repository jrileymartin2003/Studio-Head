// Guess Who: guess the secret film. Each guess shows right / close / wrong on year, studio, gross, director, genre and cast.
import { directorsOf, genresOf, hasDirector, hasGenre, poolFor, type Entry } from './facts';
import { seedFor, type Level } from './level';
import { hash, rng } from './daily';
import { fold } from './connect';

export const MAX_GUESSES = 8; // medium
/** Guesses allowed: easy 10, medium 8, cinephile 6. */
export const maxGuesses = (level: Level = 'medium'): number => (level === 'easy' ? 10 : level === 'cinephile' ? 6 : 8);
export type Verdict = 'right' | 'close' | 'wrong';
export type Dir = 'up' | 'down' | null; // up = the secret is higher/later than your guess
export interface Cell { label: string; value: string; verdict: Verdict; dir: Dir }

export const dailyFilm = (key: string, level: Level = 'medium'): Entry => pickFilm(seedFor(`guess:${key}`, level), level);
export const practiceFilm = (seed: string, level: Level = 'medium'): Entry => pickFilm(seedFor(`guess-practice:${seed}`, level), level);
function pickFilm(seed: string, level: Level): Entry { const pool = poolFor(level); return pool[Math.floor(rng(hash(seed))() * pool.length)]; }

const arrow = (guess: number, secret: number): Dir => (guess === secret ? null : secret > guess ? 'up' : 'down');

export function compare(guess: Entry, secret: Entry): { cells: Cell[]; correct: boolean } {
  const yd = Math.abs(guess.year - secret.year);
  const ratio = Math.max(guess.gross, secret.gross) / Math.max(1, Math.min(guess.gross, secret.gross));
  const secretCast = new Set(secret.cast.map(fold));
  const shared = guess.cast.filter((a) => secretCast.has(fold(a)));
  const cells: Cell[] = [
    { label: 'Year', value: String(guess.year), verdict: yd === 0 ? 'right' : yd <= 5 ? 'close' : 'wrong', dir: arrow(guess.year, secret.year) },
    { label: 'Studio', value: guess.studio, verdict: guess.studio === secret.studio ? 'right' : 'wrong', dir: null },
    { label: 'Gross', value: fmtM(guess.gross), verdict: ratio <= 1.1 ? 'right' : ratio <= 1.5 ? 'close' : 'wrong', dir: ratio <= 1.1 ? null : arrow(guess.gross, secret.gross) },
    { label: 'Director', value: guess.director, verdict: directorsOf(guess).some((d) => hasDirector(secret, d)) ? 'right' : 'wrong', dir: null },
    { label: 'Genre', value: guess.genre, verdict: guess.genre === secret.genre ? 'right' : genresOf(guess).some((g) => hasGenre(secret, g)) ? 'close' : 'wrong', dir: null },
    { label: 'Cast', value: shared.length ? shared.slice(0, 2).join(', ') : guess.cast[0], verdict: fold(guess.cast[0]) === fold(secret.cast[0]) ? 'right' : shared.length ? 'close' : 'wrong', dir: null },
  ];
  return { cells, correct: sameFilm(guess, secret) };
}
/** The same film, whether it came from the built-in list or a live search (ids differ, title and year do not). */
export const sameFilm = (a: { id: number; title: string; year: number }, b: { id: number; title: string; year: number }) => a.id === b.id || (fold(a.title) === fold(b.title) && a.year === b.year);
const fmtM = (m: number) => (m >= 1000 ? `$${(m / 1000).toFixed(1)}B` : `$${m}M`);

const SQ = { right: '🟩', close: '🟨', wrong: '⬛' } as const;
export function guessShare(rows: Cell[][], won: boolean, key: string, level: Level = 'medium', tag = ''): string {
  return `Studio Head · Guess Who${tag} · ${key}\n${won ? rows.length : 'X'}/${maxGuesses(level)}\n${rows.map((r) => r.map((c) => SQ[c.verdict]).join('')).join('\n')}`;
}

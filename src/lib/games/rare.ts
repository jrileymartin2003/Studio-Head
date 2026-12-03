// Deep Cut: five movie prompts a day. Name any film that fits; the rarer (less seen) your answer, the more points.
// Rarity here is a stand-in for "how few players would say it": the lower a film's worldwide gross, the rarer it is.
// When accounts exist this can be swapped for real answer counts without touching the UI.
import { ENTRIES, type Entry } from './facts';
import { hash, rng } from './daily';
import { fold } from './connect';
import { seedFor, type Level } from './level';

export const ROUNDS = 5;
export const WIN_TOTAL = 200; // an average of 40 a prompt beats the crowd
export interface Prompt { id: string; text: string; test: (e: Entry) => boolean }

const an = (w: string) => (/^[aeiou]/i.test(w) ? 'An' : 'A');
const decade = (y: number) => Math.floor(y / 10) * 10;
const has = (e: Entry, a: string) => e.cast.some((c) => fold(c) === fold(a));
interface Spec { id: string; text: string; test: (e: Entry) => boolean; kind: string }

/** Every prompt the data can support: kind -> list. Built once from the film facts. */
function specs(): Spec[] {
  const out: Spec[] = [];
  const genres = [...new Set(ENTRIES.map((e) => e.genre))], studios = [...new Set(ENTRIES.map((e) => e.studio))];
  const decades = [...new Set(ENTRIES.map((e) => decade(e.year)))], years = [...new Set(ENTRIES.map((e) => e.year))];
  const directors = [...new Set(ENTRIES.map((e) => e.director))];
  const actors = new Map<string, string>(); for (const e of ENTRIES) for (const c of e.cast.slice(0, 5)) actors.set(fold(c), c);
  for (const g of genres) out.push({ kind: 'genre', id: `g:${g}`, text: `${an(g)} ${g} film`, test: (e) => e.genre === g });
  for (const d of decades) out.push({ kind: 'decade', id: `d:${d}`, text: `A film from the ${d}s`, test: (e) => decade(e.year) === d });
  for (const s of studios) out.push({ kind: 'studio', id: `s:${s}`, text: `A ${s} film`, test: (e) => e.studio === s });
  for (const y of years) out.push({ kind: 'year', id: `y:${y}`, text: `A film released in ${y}`, test: (e) => e.year === y });
  for (const d of directors) out.push({ kind: 'director', id: `dir:${d}`, text: `A film directed by ${d}`, test: (e) => e.director === d });
  for (const [k, a] of actors) out.push({ kind: 'actor', id: `a:${k}`, text: `A film starring ${a}`, test: (e) => has(e, a) });
  for (const g of genres) for (const d of decades) out.push({ kind: 'genre-decade', id: `gd:${g}:${d}`, text: `${an(g)} ${g} film from the ${d}s`, test: (e) => e.genre === g && decade(e.year) === d });
  for (const g of genres) for (const s of studios) out.push({ kind: 'studio-genre', id: `sg:${s}:${g}`, text: `${an(g)} ${g} film from ${s}`, test: (e) => e.genre === g && e.studio === s });
  for (const [k, a] of actors) for (const g of genres) out.push({ kind: 'actor-genre', id: `ag:${k}:${g}`, text: `${an(g)} ${g} film starring ${a}`, test: (e) => e.genre === g && has(e, a) });
  for (const d of directors) for (const g of genres) out.push({ kind: 'director-genre', id: `dg:${d}:${g}`, text: `${an(g)} ${g} film directed by ${d}`, test: (e) => e.genre === g && e.director === d });
  for (const [k, a] of actors) for (const d of decades) out.push({ kind: 'actor-decade', id: `ad:${k}:${d}`, text: `A film starring ${a} from the ${d}s`, test: (e) => decade(e.year) === d && has(e, a) });
  return out;
}
const KINDS: Record<Level, string[]> = {
  easy: ['genre', 'decade', 'studio'],
  medium: ['director', 'actor', 'year', 'genre-decade', 'studio-genre'],
  cinephile: ['actor-genre', 'director-genre', 'actor-decade', 'studio-genre', 'genre-decade'],
};
const MIN_ANSWERS: Record<Level, number> = { easy: 8, medium: 3, cinephile: 2 };
let cache: Spec[] | null = null;

/** Films we already know that fit a prompt (the pool for "rarest we know" and "the crowd answer"). */
export const answersFor = (p: Pick<Prompt, 'test'>): Entry[] => ENTRIES.filter(p.test);

/** Five different prompts for a date and level, same for everyone. Each has enough known answers to be fair. */
export function dailyPrompts(key: string, level: Level = 'medium', n = ROUNDS): Prompt[] { return buildPrompts(seedFor(`rare:${key}`, level), level, n); }
export function practicePrompts(seed: string, level: Level = 'medium', n = ROUNDS): Prompt[] { return buildPrompts(seedFor(`rare-practice:${seed}`, level), level, n); }

function buildPrompts(seed: string, level: Level, n: number): Prompt[] {
  cache ??= specs();
  const kinds = KINDS[level];
  const usable = cache.filter((s) => kinds.includes(s.kind) && ENTRIES.filter(s.test).length >= MIN_ANSWERS[level]).sort((a, b) => (a.id < b.id ? -1 : 1));
  const r = rng(hash(seed));
  const pool = usable.length >= n ? usable : cache.filter((s) => ENTRIES.filter(s.test).length >= 2).sort((a, b) => (a.id < b.id ? -1 : 1));
  const picked: Spec[] = [];
  const kindSeen = new Map<string, number>();
  for (let guard = 0; picked.length < n && guard < 2000; guard++) {
    const s = pool[Math.floor(r() * pool.length)];
    if (picked.some((p) => p.id === s.id)) continue;
    if ((kindSeen.get(s.kind) ?? 0) >= 2 && guard < 1000) continue; // a mix of prompt styles
    picked.push(s); kindSeen.set(s.kind, (kindSeen.get(s.kind) ?? 0) + 1);
  }
  return picked.map(({ id, text, test }) => ({ id, text, test }));
}

/** 0 to 100. A $2.9B blockbuster is about 0; a $10M film is about 70; a $1M film is 100. */
export function rarity(gross: number): number {
  const g = Math.max(1, gross);
  return Math.max(0, Math.min(100, Math.round(100 * (1 - Math.log(g) / Math.log(2500)))));
}
export type Tier = { key: 'deep' | 'gem' | 'known' | 'crowd'; label: string; emoji: string };
export const tierOf = (points: number): Tier => points >= 75 ? { key: 'deep', label: 'Deep cut', emoji: '💎' } : points >= 55 ? { key: 'gem', label: 'Hidden gem', emoji: '🟩' } : points >= 35 ? { key: 'known', label: 'Familiar', emoji: '🟨' } : { key: 'crowd', label: 'Crowd favorite', emoji: '🟥' };

/** Why an answer does not fit, in plain words, using the film's own facts. */
export const whyNot = (e: Entry): string => `${e.title} is a ${e.year} ${e.genre} film from ${e.studio}, directed by ${e.director}.`;

export interface Answer { prompt: string; title: string | null; points: number } // null title = passed
export const totalOf = (a: Answer[]): number => a.reduce((s, x) => s + x.points, 0);
export const rankOf = (total: number): string => total >= 400 ? 'Archivist' : total >= 300 ? 'Cinephile' : total >= WIN_TOTAL ? 'Film buff' : 'Mainstream';

/** The most and least famous films we know that fit: the "everyone says this" answer and the rarest one. */
export function extremes(p: Pick<Prompt, 'test'>): { common: Entry | null; rarest: Entry | null } {
  const fit = answersFor(p).sort((a, b) => b.gross - a.gross);
  return { common: fit[0] ?? null, rarest: fit.at(-1) ?? null };
}
export function rareShare(answers: Answer[], key: string, tag = ''): string {
  return `Studio Head · Deep Cut${tag} · ${key}\n${answers.map((a) => (a.title ? tierOf(a.points).emoji : '⬛')).join('')}\n${totalOf(answers)} points · ${rankOf(totalOf(answers))}`;
}

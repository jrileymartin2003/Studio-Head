// Deep Cut: five movie prompts a day. Name any film that fits; the rarer (less seen) your answer, the more points.
// Rarity here is a stand-in for "how few players would say it": the lower a film's worldwide gross, the rarer it is.
// When accounts exist this can be swapped for real answer counts without touching the UI.
import { ENTRIES, STAR_ENTRIES, directorsOf, genresOf, hasDirector, hasGenre, type Entry } from './facts';
import { hash, rng } from './daily';
import { fold } from './connect';
import { seedFor, type Level } from './level';

export const ROUNDS = 5;
export const WIN_TOTAL = 200; // an average of 40 a prompt beats the crowd
export interface Prompt { id: string; text: string; test: (e: Entry) => boolean }

const an = (w: string) => (/^[aeiou]/i.test(w) ? 'An' : 'A');
const decade = (y: number) => Math.floor(y / 10) * 10;
const has = (e: Entry, a: string) => e.cast.some((c) => fold(c) === fold(a));
/** A prompt described by its parts, so thousands of candidates can be counted in one pass without building closures. */
export interface Parts { g?: string; d?: number; s?: string; y?: number; dir?: string; a?: string; ak?: string }
interface Cand { id: string; kind: string; parts: Parts; n: number }
const STUDIO_NAMES: Record<string, string> = { '20th Century': '20th Century Fox', Focus: 'Focus Features', Searchlight: 'Fox Searchlight', Weinstein: 'The Weinstein Company', Orion: 'Orion Pictures', Disney: 'Disney' };
const textOf = (p: Parts): string => {
  const what = p.g ? `${an(p.g)} ${p.g} film` : 'A film';
  const tail = [p.s ? `from the studio ${STUDIO_NAMES[p.s] ?? p.s}` : '', p.d ? `from the ${p.d}s` : '', p.y ? `released in ${p.y}` : '', p.dir ? `directed by ${p.dir}` : '', p.a ? `starring ${p.a}` : ''].filter(Boolean);
  return [what, ...tail].join(' ');
};
const testOf = (p: Parts) => (e: Entry): boolean =>
  (!p.g || hasGenre(e, p.g)) && (!p.d || decade(e.year) === p.d) && (!p.s || e.studio === p.s) && (!p.y || e.year === p.y) && (!p.dir || hasDirector(e, p.dir)) && (!p.ak || has(e, p.ak));

/** A prompt built straight from its parts (used by the daily picker and by tests). */
export const promptFromParts = (p: Parts): Prompt => ({ id: 'custom', text: textOf(p), test: testOf(p) });

/** Which part combinations make up each kind of prompt. */
const SHAPES: Record<string, Array<keyof Parts>> = {
  genre: ['g'], decade: ['d'], studio: ['s'], year: ['y'], director: ['dir'], actor: ['ak'],
  'genre-decade': ['g', 'd'], 'studio-genre': ['s', 'g'], 'actor-genre': ['ak', 'g'], 'director-genre': ['dir', 'g'], 'actor-decade': ['ak', 'd'],
};
/** Counts how many known films fit every candidate of the wanted kinds: one pass over the films. */
function candidates(kinds: string[]): Cand[] {
  const out = new Map<string, Cand>();
  for (const e of ENTRIES) {
    const gs: Array<string | undefined> = genresOf(e), ds: Array<string | undefined> = directorsOf(e).length ? directorsOf(e) : [e.director];
    const cast = e.cast.slice(0, 5);
    for (const kind of kinds) {
      const shape = SHAPES[kind];
      // every genre, director and (top-five) actor the film has can start a prompt it answers
      const lists = shape.map((k) => (k === 'g' ? gs : k === 'dir' ? ds : k === 'ak' ? cast : [undefined]));
      const walk = (i: number, parts: Parts) => {
        if (i === shape.length) {
          const id = `${kind}:${shape.map((k) => String(parts[k])).join(':')}`;
          const hit = out.get(id);
          if (hit) hit.n++; else out.set(id, { id, kind, parts: { ...parts }, n: 1 });
          return;
        }
        const k = shape[i];
        for (const v of lists[i]) {
          const next: Parts = { ...parts };
          if (k === 'ak') { next.ak = fold(v as string); next.a = v as string; }
          else if (k === 'g') next.g = v;
          else if (k === 'dir') next.dir = v;
          else if (k === 'd') next.d = decade(e.year);
          else if (k === 's') next.s = e.studio;
          else if (k === 'y') next.y = e.year;
          walk(i + 1, next);
        }
      };
      walk(0, {});
    }
  }
  return [...out.values()];
}
// Easy only asks about things everyone knows: the six big studios, recent decades, big genres and a handful of megastars.
// Medium adds directors, more actors and indie names. Cinephile can ask about anything, including studios most people have never heard of.
const MAJORS = new Set(['Warner Bros.', 'Universal', 'Paramount', 'Disney', 'Sony', '20th Century']);
const WELL_KNOWN = new Set([...MAJORS, 'Lionsgate', 'A24', 'Focus', 'Searchlight', 'MGM', 'Miramax']);
const starPower = new Map<string, number>(); // blockbusters each actor is billed in
for (const e of STAR_ENTRIES) for (const c of e.cast.slice(0, 5)) starPower.set(fold(c), (starPower.get(fold(c)) ?? 0) + 1);
const directorHits = new Map<string, number>();
for (const e of STAR_ENTRIES) for (const d of directorsOf(e)) directorHits.set(d, (directorHits.get(d) ?? 0) + 1);
/** Is this candidate something a casual fan would recognise at this level? */
function fitsLevel(c: Cand, level: Level, actorMin: number): boolean {
  const p = c.parts;
  if (level === 'cinephile') return true;
  if (p.s && !(level === 'easy' ? MAJORS : WELL_KNOWN).has(p.s)) return false;
  if (p.d && p.d < (level === 'easy' ? 1980 : 1970)) return false;
  if (p.y && p.y < 1985) return false;
  if (p.ak && (starPower.get(p.ak) ?? 0) < actorMin) return false;
  if (p.dir && (directorHits.get(p.dir) ?? 0) < 1) return false;
  return true;
}
const KINDS: Record<Level, string[]> = {
  easy: ['genre', 'decade', 'studio', 'actor'],
  medium: ['director', 'actor', 'year', 'genre-decade', 'studio-genre'],
  cinephile: ['actor-genre', 'director-genre', 'actor-decade', 'studio-genre', 'genre-decade'],
};
const MIN_ANSWERS: Record<Level, number> = { easy: 8, medium: 3, cinephile: 2 };
const byId = (a: Cand, b: Cand) => (a.id < b.id ? -1 : 1);
const usableCache = new Map<Level, Cand[]>();
const usableFor = (level: Level): Cand[] => {
  let u = usableCache.get(level);
  if (!u) {
    const all = candidates(KINDS[level]);
    // Stars: easy wants megastars (four or more blockbusters), medium any actor with two. Relax if a small film list has too few.
    for (const actorMin of level === 'easy' ? [4, 3, 2, 1] : level === 'medium' ? [2, 1] : [0]) {
      u = all.filter((c) => c.n >= MIN_ANSWERS[level] && fitsLevel(c, level, actorMin)).sort(byId);
      if (u.length >= 12) break;
    }
    u ??= [];
    if (u.length < ROUNDS) u = all.filter((c) => c.n >= 1).sort(byId); // a tiny film list
    usableCache.set(level, u);
  }
  return u;
};

/** Films we already know that fit a prompt (the pool for "rarest we know" and "the crowd answer"). */
export const answersFor = (p: Pick<Prompt, 'test'>): Entry[] => ENTRIES.filter(p.test);

/** Five different prompts for a date and level, same for everyone. Each has enough known answers to be fair. */
export function dailyPrompts(key: string, level: Level = 'medium', n = ROUNDS): Prompt[] { return buildPrompts(seedFor(`rare:${key}`, level), level, n); }
export function practicePrompts(seed: string, level: Level = 'medium', n = ROUNDS): Prompt[] { return buildPrompts(seedFor(`rare-practice:${seed}`, level), level, n); }

function buildPrompts(seed: string, level: Level, n: number): Prompt[] {
  const pool = usableFor(level);
  const r = rng(hash(seed));
  const picked: Cand[] = [];
  const kindSeen = new Map<string, number>();
  for (let guard = 0; picked.length < n && guard < 2000; guard++) {
    const c = pool[Math.floor(r() * pool.length)];
    if (picked.some((p) => p.id === c.id)) continue;
    if ((kindSeen.get(c.kind) ?? 0) >= 2 && guard < 1000) continue; // a mix of prompt styles
    picked.push(c); kindSeen.set(c.kind, (kindSeen.get(c.kind) ?? 0) + 1);
  }
  return picked.map((c) => ({ id: c.id, text: textOf(c.parts), test: testOf(c.parts) }));
}

/** 0 to 100. A $2.9B blockbuster is about 0; a $10M film is about 70; a $1M film is 100. */
export function rarity(gross: number): number {
  if (!(gross >= 1)) return 90; // TMDB has no gross for it: almost certainly obscure
  const g = Math.max(1, gross);
  return Math.max(0, Math.min(100, Math.round(100 * (1 - Math.log(g) / Math.log(2500)))));
}
export type Tier = { key: 'deep' | 'gem' | 'known' | 'crowd'; label: string; emoji: string };
export const tierOf = (points: number): Tier => points >= 75 ? { key: 'deep', label: 'Deep cut', emoji: '💎' } : points >= 55 ? { key: 'gem', label: 'Hidden gem', emoji: '🟩' } : points >= 35 ? { key: 'known', label: 'Familiar', emoji: '🟨' } : { key: 'crowd', label: 'Crowd favorite', emoji: '🟥' };

/** Why an answer does not fit, in plain words, using the film's own facts. */
export const whyNot = (e: Entry): string => `${e.title} is a ${e.year} ${genresOf(e).join('/')} film from ${e.studio}, directed by ${directorsOf(e).join(' and ') || e.director}.`;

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

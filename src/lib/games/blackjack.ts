// Box Office Blackjack: pick 3 to 5 films from today's pool whose grosses add up as close to the limit as possible without going over.
import { poolFor, type Entry } from './facts';
import { seedFor, type Level } from './level';
import { hash, rng } from './daily';

export const POOL = 12, MIN_PICK = 3, MAX_PICK = 5, WIN_PCT = 90; // medium
/** Easy: 10 famous films, win at 85%. Cinephile: 14 deeper cuts, win at 95%. */
export const winPct = (level: Level = 'medium'): number => (level === 'easy' ? 85 : level === 'cinephile' ? 95 : WIN_PCT);
export const poolSize = (level: Level = 'medium'): number => (level === 'easy' ? 10 : level === 'cinephile' ? 14 : POOL);
export interface Round { limit: number; pool: Entry[]; best: { ids: number[]; total: number } }

/** Every 3 to 5 film combination that stays at or under the limit, best total first. */
export function bestCombo(pool: Entry[], limit: number): { ids: number[]; total: number } {
  let best = { ids: [] as number[], total: 0 };
  const walk = (start: number, ids: number[], total: number) => {
    if (ids.length >= MIN_PICK && total <= limit && total > best.total) best = { ids: [...ids], total };
    if (ids.length === MAX_PICK) return;
    for (let i = start; i < pool.length; i++) { if (total + pool[i].gross > limit) continue; ids.push(pool[i].id); walk(i + 1, ids, total + pool[i].gross); ids.pop(); }
  };
  walk(0, [], 0);
  return best;
}

/** A pool of 12 and a limit chosen so a 90%+ answer always exists. Deterministic per seed. */
export function makeRound(seed: string, level: Level = 'medium'): Round {
  const all = poolFor(level), size = Math.min(poolSize(level), all.length), win = winPct(level);
  const need = level === 'medium' ? win + 5 : Math.min(99, win + 4); // a near-perfect hand must exist, so the round is fair
  for (let salt = 0; salt < 50; salt++) {
    const r = rng(hash(`bj:${seedFor(seed, level)}:${salt}`));
    const pool = [...all].map((e) => ({ e, k: r() })).sort((a, b) => a.k - b.k).slice(0, size).map((x) => x.e);
    const limit = Math.round((1200 + r() * 2300) / 50) * 50;
    const best = bestCombo(pool, limit);
    if (best.total * 100 >= limit * need) return { limit, pool, best };
  }
  throw new Error('no fair round found');
}
export const dailyRound = (key: string, level: Level = 'medium') => makeRound(`daily:${key}`, level);

/** Whether an in-range result wins at this level. */
export const wins = (pct: number, level: Level = 'medium'): boolean => pct >= winPct(level);
export type Outcome = { kind: 'invalid'; reason: string } | { kind: 'bust'; total: number } | { kind: 'ok'; total: number; pct: number; win: boolean; perfect: boolean };
export function score(picked: Entry[], round: Round, level: Level = 'medium'): Outcome {
  if (picked.length < MIN_PICK || picked.length > MAX_PICK) return { kind: 'invalid', reason: `Pick ${MIN_PICK} to ${MAX_PICK} films.` };
  const total = picked.reduce((s, e) => s + e.gross, 0);
  if (total > round.limit) return { kind: 'bust', total };
  const pct = Math.floor((total / round.limit) * 1000) / 10;
  return { kind: 'ok', total, pct, win: pct >= winPct(level), perfect: total === round.best.total };
}
export function bjShare(o: Outcome, round: Round, n: number, key: string, tag = ''): string {
  const head = `Studio Head · Box Office Blackjack${tag} · ${key}\nLimit $${(round.limit / 1000).toFixed(2)}B`;
  const tail = o.kind === 'bust' ? `💥 Bust with ${n} films` : o.kind === 'ok' ? `🃏 ${o.pct}% of the limit with ${n} films${o.perfect ? ' · perfect' : ''}` : '';
  return `${head}\n${tail}`;
}

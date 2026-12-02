// Box Office Blackjack: pick 3 to 5 films from today's pool whose grosses add up as close to the limit as possible without going over.
import { POPULAR_ENTRIES, type Entry } from './facts';
import { hash, rng } from './daily';

export const POOL = 12, MIN_PICK = 3, MAX_PICK = 5, WIN_PCT = 90;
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
export function makeRound(seed: string): Round {
  for (let salt = 0; salt < 50; salt++) {
    const r = rng(hash(`bj:${seed}:${salt}`));
    const pool = [...POPULAR_ENTRIES].map((e) => ({ e, k: r() })).sort((a, b) => a.k - b.k).slice(0, POOL).map((x) => x.e);
    const limit = Math.round((1200 + r() * 2300) / 50) * 50;
    const best = bestCombo(pool, limit);
    if (best.total * 100 >= limit * (WIN_PCT + 5)) return { limit, pool, best };
  }
  throw new Error('no fair round found');
}
export const dailyRound = (key: string) => makeRound(`daily:${key}`);

export type Outcome = { kind: 'invalid'; reason: string } | { kind: 'bust'; total: number } | { kind: 'ok'; total: number; pct: number; win: boolean; perfect: boolean };
export function score(picked: Entry[], round: Round): Outcome {
  if (picked.length < MIN_PICK || picked.length > MAX_PICK) return { kind: 'invalid', reason: `Pick ${MIN_PICK} to ${MAX_PICK} films.` };
  const total = picked.reduce((s, e) => s + e.gross, 0);
  if (total > round.limit) return { kind: 'bust', total };
  const pct = Math.floor((total / round.limit) * 1000) / 10;
  return { kind: 'ok', total, pct, win: pct >= WIN_PCT, perfect: total === round.best.total };
}
export function bjShare(o: Outcome, round: Round, n: number, key: string): string {
  const head = `Studio Head · Box Office Blackjack · ${key}\nLimit $${(round.limit / 1000).toFixed(2)}B`;
  const tail = o.kind === 'bust' ? `💥 Bust with ${n} films` : o.kind === 'ok' ? `🃏 ${o.pct}% of the limit with ${n} films${o.perfect ? ' · perfect' : ''}` : '';
  return `${head}\n${tail}`;
}

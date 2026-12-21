// Soccer-style season scheduler and league table. Pure functions.
import { addDays, lineupLockAt } from './calendar';
import { resultFromScores } from './scoring';
import type { Fixture, StandingRow } from './types';

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle<T>(items: readonly T[], seed: number): T[] {
  const r = mulberry32(seed);
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export interface PlannedFixture {
  matchweek: number; // 0-based
  home: string;
  away: string | null; // null = bye
}

/**
 * Home team for the pair of positions (i, j) in a field of m (even) positions, i < j.
 * Orientation of the complete graph K_m: i hosts when (j - i) < m/2, j hosts when (j - i) > m/2, and the
 * diametric pair (distance m/2) alternates by the lower position's parity. Every position then has
 * m/2 - 1 or m/2 home games out of m - 1, so home and away differ by at most 1 within a cycle.
 */
function homeIsLower(i: number, j: number, m: number): boolean {
  const d = j - i;
  if (d < m / 2) return true;
  if (d > m / 2) return false;
  return i % 2 === 0;
}

/**
 * Circle-method round robin with a seeded shuffle of team order.
 * - Odd team counts add a phantom team, so one real team has a bye each matchweek (away = null).
 * - Rounds per cycle = n - 1 (even n) or n (odd n). Cycle 2 mirrors home/away, cycle 3 repeats cycle 1, etc.
 * - Home/away is a fixed orientation per pair (see homeIsLower), not rotated per round.
 */
export function generateFixtures(teamIds: readonly string[], cycles: number, seed: number): PlannedFixture[] {
  if (teamIds.length < 2) throw new Error('need at least 2 teams');
  if (new Set(teamIds).size !== teamIds.length) throw new Error('duplicate team ids');
  if (cycles < 1) throw new Error('cycles must be >= 1');
  const order = seededShuffle(teamIds, seed);
  const n = order.length;
  const m = n % 2 === 0 ? n : n + 1;
  // positions 0..n-1 are teams, position n (odd case) is the phantom
  let ring: number[] = Array.from({ length: m }, (_, i) => i);
  const rounds: Array<Array<[number, number]>> = [];
  for (let r = 0; r < m - 1; r++) {
    const pairs: Array<[number, number]> = [];
    for (let i = 0; i < m / 2; i++) pairs.push([ring[i], ring[m - 1 - i]]);
    rounds.push(pairs);
    ring = [ring[0], ring[m - 1], ...ring.slice(1, m - 1)];
  }
  const out: PlannedFixture[] = [];
  for (let c = 0; c < cycles; c++) {
    const mirror = c % 2 === 1;
    rounds.forEach((pairs, r) => {
      for (const [x, y] of pairs) {
        const lo = Math.min(x, y);
        const hi = Math.max(x, y);
        const matchweek = c * rounds.length + r;
        if (hi >= n) {
          out.push({ matchweek, home: order[lo], away: null }); // phantom opponent: bye
          continue;
        }
        const lowerHosts = homeIsLower(lo, hi, m) !== mirror;
        out.push({ matchweek, home: order[lowerHosts ? lo : hi], away: order[lowerHosts ? hi : lo] });
      }
    });
  }
  return out;
}

/** How many times everyone plays everyone so the season runs about `weeks` release weekends, whatever the league size (2 studios: 18 rounds, 4: 6, 10: 2). */
export function cyclesFor(teams: number, weeks = 18): number {
  return Math.max(1, Math.min(20, Math.round(weeks / Math.max(1, matchweeksFor(teams, 1)))));
}
export function matchweeksFor(teams: number, cycles: number): number {
  return (teams % 2 === 0 ? teams - 1 : teams) * cycles;
}

export interface SeasonPlan {
  seed: number;
  cycles: number;
  startWeekend: string;
  draftOrder: string[];
  matchweeks: Array<{ idx: number; weekendStart: string; lineupLocksAt: string }>;
  fixtures: PlannedFixture[];
}

/** Everything needed to create a season: calendar, lock times, draft order and fixtures. */
export function buildSeasonPlan(p: { teamIds: readonly string[]; startWeekend: string; cycles: number; seed: number; weeks?: number; pool?: boolean }): SeasonPlan {
  // `weeks` (pickup leagues): enough round-robin cycles to cover that many matchweeks, then cut to exactly that many.
  const perCycle = matchweeksFor(p.teamIds.length, 1);
  const cycles = p.weeks ? Math.max(1, Math.ceil(p.weeks / perCycle)) : p.cycles;
  const count = p.pool && p.weeks ? p.weeks : p.weeks ? Math.min(p.weeks, matchweeksFor(p.teamIds.length, cycles)) : matchweeksFor(p.teamIds.length, cycles);
  const fixtures = p.pool ? soloFixtures(p.teamIds, count) : generateFixtures(p.teamIds, cycles, p.seed).filter((f) => f.matchweek < count);
  const matchweeks = Array.from({ length: count }, (_, idx) => {
    const weekendStart = addDays(p.startWeekend, idx * 7);
    return { idx, weekendStart, lineupLocksAt: lineupLockAt(weekendStart) };
  });
  return {
    seed: p.seed, cycles, startWeekend: p.startWeekend,
    draftOrder: seededShuffle(p.teamIds, p.seed + 1),
    matchweeks, fixtures,
  };
}

export type StandingFixture = Pick<Fixture, 'home' | 'away' | 'homeScore' | 'awayScore' | 'homeBo' | 'homeReview' | 'awayBo' | 'awayReview'>;

/**
 * League table from scored fixtures. Always recomputed from the full list, never incremented.
 * Order: points, goal-difference-style point differential, points for, head-to-head points among the
 * teams still tied, then join order. Byes (away = null) and unscored fixtures are ignored.
 */
export function computeStandings(
  teams: ReadonlyArray<{ id: string; joinOrder: number }>,
  fixtures: readonly StandingFixture[],
  drawMargin = 1,
): StandingRow[] {
  const rows = new Map<string, StandingRow>(
    teams.map((t) => [t.id, { teamId: t.id, rank: 0, played: 0, won: 0, drawn: 0, lost: 0, pf: 0, pa: 0, pd: 0, boPts: 0, reviewPts: 0, points: 0 }]),
  );
  const scored = fixtures.filter(
    (f): f is StandingFixture & { away: string; homeScore: number; awayScore: number } =>
      f.away !== null && f.homeScore !== null && f.awayScore !== null,
  );
  const h2h = new Map<string, number>(); // `${a}|${b}` -> points a earned against b
  for (const f of scored) {
    const home = rows.get(f.home);
    const away = rows.get(f.away);
    if (!home || !away) continue;
    const res = resultFromScores(f.homeScore, f.awayScore, drawMargin);
    home.played++; away.played++;
    home.pf += f.homeScore; home.pa += f.awayScore;
    away.pf += f.awayScore; away.pa += f.homeScore;
    home.boPts += f.homeBo ?? 0; home.reviewPts += f.homeReview ?? 0;
    away.boPts += f.awayBo ?? 0; away.reviewPts += f.awayReview ?? 0;
    home.points += res.homePts; away.points += res.awayPts;
    if (res.result === 'H') { home.won++; away.lost++; }
    else if (res.result === 'A') { away.won++; home.lost++; }
    else { home.drawn++; away.drawn++; }
    h2h.set(`${f.home}|${f.away}`, (h2h.get(`${f.home}|${f.away}`) ?? 0) + res.homePts);
    h2h.set(`${f.away}|${f.home}`, (h2h.get(`${f.away}|${f.home}`) ?? 0) + res.awayPts);
  }
  const r2 = (n: number) => Math.round(n * 100) / 100;
  for (const r of rows.values()) {
    r.pf = r2(r.pf); r.pa = r2(r.pa); r.pd = r2(r.pf - r.pa); r.boPts = r2(r.boPts); r.reviewPts = r2(r.reviewPts);
  }
  const joinOrder = new Map(teams.map((t) => [t.id, t.joinOrder]));
  const base = [...rows.values()].sort((a, b) => b.points - a.points || b.pd - a.pd || b.pf - a.pf);
  const out: StandingRow[] = [];
  for (let i = 0; i < base.length; ) {
    let j = i + 1;
    while (j < base.length && base[j].points === base[i].points && base[j].pd === base[i].pd && base[j].pf === base[i].pf) j++;
    const tied = base.slice(i, j);
    if (tied.length > 1) {
      const ids = new Set(tied.map((t) => t.teamId));
      const mini = (id: string) => [...ids].reduce((s, o) => (o === id ? s : s + (h2h.get(`${id}|${o}`) ?? 0)), 0);
      tied.sort((a, b) => mini(b.teamId) - mini(a.teamId) || joinOrder.get(a.teamId)! - joinOrder.get(b.teamId)!);
    }
    out.push(...tied);
    i = j;
  }
  out.forEach((r, i) => (r.rank = i + 1));
  return out;
}

/** Pool league: one solo entry per studio per weekend (away = null), so every studio is scored against the whole league. */
export function soloFixtures(teamIds: readonly string[], weeks: number): PlannedFixture[] {
  const out: PlannedFixture[] = [];
  for (let w = 0; w < weeks; w++) for (const id of teamIds) out.push({ matchweek: w, home: id, away: null });
  return out;
}

/**
 * Weekly ranking bonus. First earns (studios − 1) × scale, each place below one scale less, last 0.
 * Tied studios share the points of the places they cover. A weekend where nobody scored earns nobody anything.
 */
export function rankBonuses(scores: ReadonlyMap<string, number>, studios: number, scale = 1): Map<string, { place: number; bonus: number }> {
  const out = new Map<string, { place: number; bonus: number }>();
  const list = [...scores].sort((a, b) => b[1] - a[1]);
  const none = list.every(([, s]) => s === 0);
  const worth = (place: number) => Math.max(0, studios - place) * scale; // place is 1-based
  for (let i = 0; i < list.length; ) {
    let j = i + 1;
    while (j < list.length && list[j][1] === list[i][1]) j++;
    let sum = 0;
    for (let p = i + 1; p <= j; p++) sum += worth(p);
    const share = none ? 0 : Math.round((sum / (j - i)) * 100) / 100;
    for (let k = i; k < j; k++) out.set(list[k][0], { place: i + 1, bonus: share });
    i = j;
  }
  return out;
}

export type PoolFixture = Pick<Fixture, 'matchweekId' | 'home' | 'away' | 'homeScore' | 'awayScore' | 'homeBo' | 'homeReview' | 'awayBo' | 'awayReview'>;

/**
 * Pool league table: total points = every weekend score + every ranking bonus. Columns reused from the soccer table:
 * played = weekends scored, won = first-place weekends, pf = weekend scores, pd = ranking bonuses, points = pf + pd.
 * Ties: weekend scores without the ranking bonus, then first places, then join order.
 */
export function computePoolStandings(
  teams: ReadonlyArray<{ id: string; joinOrder: number }>,
  fixtures: readonly PoolFixture[],
  scale = 1,
): StandingRow[] {
  const rows = new Map<string, StandingRow>(
    teams.map((t) => [t.id, { teamId: t.id, rank: 0, played: 0, won: 0, drawn: 0, lost: 0, pf: 0, pa: 0, pd: 0, boPts: 0, reviewPts: 0, points: 0 }]),
  );
  const weeks = new Map<string, Map<string, number>>();
  const add = (mw: string, team: string, score: number | null, bo: number | null, review: number | null) => {
    const r = rows.get(team);
    if (!r || score === null) return;
    if (!weeks.has(mw)) weeks.set(mw, new Map());
    weeks.get(mw)!.set(team, score);
    r.played++; r.pf += score; r.boPts += bo ?? 0; r.reviewPts += review ?? 0;
  };
  for (const f of fixtures) {
    add(f.matchweekId, f.home, f.homeScore, f.homeBo, f.homeReview);
    if (f.away) add(f.matchweekId, f.away, f.awayScore, f.awayBo, f.awayReview);
  }
  for (const scores of weeks.values()) {
    for (const [team, { place, bonus }] of rankBonuses(scores, teams.length, scale)) {
      const r = rows.get(team)!;
      r.pd += bonus;
      if (place === 1 && bonus > 0) r.won++;
    }
  }
  const r2 = (n: number) => Math.round(n * 100) / 100;
  for (const r of rows.values()) { r.pf = r2(r.pf); r.pd = r2(r.pd); r.boPts = r2(r.boPts); r.reviewPts = r2(r.reviewPts); r.points = r2(r.pf + r.pd); }
  const joinOrder = new Map(teams.map((t) => [t.id, t.joinOrder]));
  const out = [...rows.values()].sort((a, b) => b.points - a.points || b.pf - a.pf || b.won - a.won || joinOrder.get(a.teamId)! - joinOrder.get(b.teamId)!);
  out.forEach((r, i) => (r.rank = i + 1));
  return out;
}

// Simulates many seasons to compare scoring designs. Run: node --import tsx scripts/sim-scoring.ts
// Assumptions are listed in ASSUMPTIONS below; this is a tuning tool, not a forecast.
const TEAMS = 8, ROUNDS = 8, FILMS = 80, SEASONS = 3000, WEEKS = 26;
function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const R = rng(2026);
const norm = () => { let u = 0, v = 0; while (!u) u = R(); while (!v) v = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

interface Film { id: number; P: number; A: number; week: number; weekends: number[]; r: number; tier: number; wins: number }
const tierOf = (r: number) => (r < 0.6 ? -6 : r < 0.9 ? -3 : r < 1.1 ? 2 : r < 1.5 ? 6 : r < 2.5 ? 10 : 14);

function season(): Film[] {
  const films: Film[] = [];
  for (let i = 0; i < FILMS; i++) {
    const P = Math.min(1200, Math.max(30, Math.exp(Math.log(180) + 0.9 * norm())));
    const sigma = 0.25 + 0.35 * (1 - Math.min(1, Math.log(P / 30) / Math.log(1200 / 30))); // small films are less predictable
    const r = Math.min(5, Math.max(0.2, Math.exp(-0.03 + sigma * norm())));
    const A = P * r;
    const d = 0.4 + 0.22 * R(), w = [1, d, d * d, d ** 3], sum = w.reduce((a, b) => a + b, 0);
    films.push({ id: i, P, A, week: Math.floor(R() * (WEEKS - 4)), weekends: w.map((x) => (A * x) / sum), r, tier: tierOf(r), wins: 0 });
  }
  for (let wk = 0; wk < WEEKS; wk++) { // who wins each weekend
    let best: Film | null = null, top = -1;
    for (const f of films) { const k = wk - f.week; if (k >= 0 && k < 4 && f.weekends[k] > top) { top = f.weekends[k]; best = f; } }
    if (best) best.wins++;
  }
  return films;
}

type Scorer = (f: Film) => number;
// base = K x ($10M units of gross) ^ E, so E < 1 gives blockbusters diminishing returns; tiers are multiplied by T; weekend #1 is worth W each.
const grid = process.argv.includes('--grid');
const mk = (K: number, E: number, T: number, W: number): Scorer => (f) => K * Math.pow(f.A / 10, E) + T * f.tier + W * f.wins;
const VARIANTS: Record<string, Scorer> = grid ? {} : {
  'Linear (earlier B/C)': (f) => f.A / 10 + f.tier + 5 * f.wins,
  'Proposed: 5 x gross^0.6, tiers x4, +5': mk(5, 0.6, 4, 5),
};
if (grid) for (const E of [0.5, 0.6, 0.75]) for (const T of [2, 3, 4, 5, 6]) VARIANTS[`E=${E} T=${T}`] = mk(E === 0.5 ? 6 : E === 0.6 ? 5 : 3.5, E, T, 5);

function draft(films: Film[]): number[][] { // returns picks[team] = film ids; humans are imperfect: they see projection with noise
  const seen = new Map(films.map((f) => [f.id, f.P * Math.exp(0.35 * norm())]));
  const left = new Set(films.map((f) => f.id));
  const teams: number[][] = Array.from({ length: TEAMS }, () => []);
  for (let round = 0; round < ROUNDS; round++) for (let s = 0; s < TEAMS; s++) {
    const team = round % 2 === 0 ? s : TEAMS - 1 - s;
    let best = -1, bv = -1;
    for (const id of left) { const v = seen.get(id)!; if (v > bv) { bv = v; best = id; } }
    left.delete(best); teams[team].push(best);
  }
  return teams;
}

const results: Record<string, { byRound: number[]; slotWins: number[]; top10Late: number; topFilmLate: number; n1inTop10: number; seasons: number }> = {};
for (const name of Object.keys(VARIANTS)) results[name] = { byRound: Array(ROUNDS).fill(0), slotWins: Array(TEAMS).fill(0), top10Late: 0, topFilmLate: 0, n1inTop10: 0, seasons: 0 };

for (let s = 0; s < SEASONS; s++) {
  const films = season();
  const teams = draft(films);
  const roundOf = new Map<number, number>(), pickNo = new Map<number, number>();
  teams.forEach((t, team) => t.forEach((id, round) => { roundOf.set(id, round); pickNo.set(id, round * TEAMS + (round % 2 === 0 ? team : TEAMS - 1 - team)); }));
  for (const [name, score] of Object.entries(VARIANTS)) {
    const o = results[name]; o.seasons++;
    const pts = new Map(films.map((f) => [f.id, score(f)]));
    const drafted = [...roundOf.keys()];
    for (const id of drafted) o.byRound[roundOf.get(id)!] += pts.get(id)! / (TEAMS * SEASONS);
    const ranked = [...drafted].sort((a, b) => pts.get(b)! - pts.get(a)!);
    o.top10Late += ranked.slice(0, 10).filter((id) => roundOf.get(id)! >= 4).length / 10;
    o.topFilmLate += roundOf.get(ranked[0])! >= 4 ? 1 : 0;
    const first = drafted.find((id) => pickNo.get(id) === 0)!;
    o.n1inTop10 += ranked.slice(0, 10).includes(first) ? 1 : 0;
    const totals = teams.map((t) => t.reduce((a, id) => a + pts.get(id)!, 0));
    o.slotWins[totals.indexOf(Math.max(...totals))]++;
  }
}
if (grid) {
  console.log('config      R1/R8  #1 in top10  late share of top10  best film late  title odds slot1..8');
  for (const [name, o] of Object.entries(results)) console.log(name.padEnd(12), (o.byRound[0] / o.byRound[7]).toFixed(1).padStart(5), (((o.n1inTop10 / o.seasons) * 100).toFixed(0) + '%').padStart(10), (((o.top10Late / o.seasons) * 100).toFixed(0) + '%').padStart(14), (((o.topFilmLate / o.seasons) * 100).toFixed(0) + '%').padStart(14), '   ', o.slotWins.map((w) => ((w / o.seasons) * 100).toFixed(0)).join(' '));
  process.exit(0);
}
console.log(`Seasons: ${SEASONS}, ${TEAMS} teams x ${ROUNDS} rounds, ${FILMS} films\n`);
for (const [name, o] of Object.entries(results)) {
  console.log(name);
  console.log('  avg points per pick by round :', o.byRound.map((x) => x.toFixed(0)).join(' '));
  console.log('  #1 overall pick lands in the top 10 films:', ((o.n1inTop10 / o.seasons) * 100).toFixed(0) + '%');
  console.log('  top-10 scoring films drafted in rounds 5-8:', ((o.top10Late / o.seasons) * 100).toFixed(0) + '%  | best film of the season was a round 5-8 pick:', ((o.topFilmLate / o.seasons) * 100).toFixed(0) + '%');
  console.log('  title odds by first-round slot (fair = 12.5%):', o.slotWins.map((w) => ((w / o.seasons) * 100).toFixed(0) + '%').join(' '));
  console.log('');
}

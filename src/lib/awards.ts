// Awards and the Monday Awards Poll. Pure functions over the season race, so they can be recomputed at any time.
// Poll odds are a transparent heuristic (softmax over each award's top contenders), not a Monte Carlo forecast.
import type { RaceFilm, RaceView } from '../server/seasonBoard';

export interface Nominee { key: string; label: string; detail: string; ownerId: string; ownerName: string; value: number }
export interface Award { id: string; name: string; kind: 'film' | 'manager'; blurb: string; bonus: number; nominees: Nominee[] }

export interface AwardBonuses { crown: number; eye: number; sleeper: number; pickup: number }
export const DEFAULT_BONUSES: AwardBonuses = { crown: 20, eye: 20, sleeper: 15, pickup: 15 };
export interface AwardOptions { razzie: boolean; biggestLoser: boolean; bonuses?: AwardBonuses }
export const DEFAULT_AWARD_OPTIONS: AwardOptions = { razzie: true, biggestLoser: true };

const M = 1_000_000;
const pct = (n: number) => `${Math.round(n * 100)}%`;
const usd = (n: number | null) => (n == null ? '—' : n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : `$${Math.round(n / M)}M`);

function films(race: RaceView): RaceFilm[] {
  return race.teams.flatMap((t) => t.films).filter((f) => f.score);
}
const nominee = (f: RaceFilm, value: number, detail: string): Nominee => ({ key: f.movieId, label: f.title, detail, ownerId: f.ownerId, ownerName: f.ownerName, value });
const best = (list: Nominee[]) => [...list].sort((a, b) => b.value - a.value || a.label.localeCompare(b.label)).slice(0, 5);

export function computeAwards(race: RaceView, opts: AwardOptions = DEFAULT_AWARD_OPTIONS): Award[] {
  const all = films(race);
  const out: Award[] = [];
  const bonus = opts.bonuses ?? DEFAULT_BONUSES;
  const add = (a: Omit<Award, 'nominees'>, list: Nominee[]) => { if (list.length) out.push({ ...a, nominees: best(list) }); };

  add({ id: 'eye', name: 'Eye for Talent', kind: 'film', bonus: bonus.eye, blurb: 'Biggest beat of its projected opening (projection of $25M or more).' },
    all.filter((f) => f.bar && f.bar >= 25 * M && f.opening != null).map((f) => nominee(f, f.opening! / f.bar!, `${pct(f.opening! / f.bar!)} of its ${usd(f.bar)} projection`)));
  add({ id: 'sleeper', name: 'Sleeper of the Year', kind: 'film', bonus: bonus.sleeper, blurb: 'Highest scorer among round 5 to 8 picks.' },
    all.filter((f) => (f.round ?? 0) >= 5).map((f) => nominee(f, f.score!.total, `${f.score!.total} points, round ${f.round} pick`)));
  add({ id: 'legs', name: 'Best Legs', kind: 'film', bonus: 0, blurb: 'Best hold from opening weekend to its latest weekend (two or more weekends in).' },
    all.filter((f) => f.hold != null).map((f) => nominee(f, f.hold!, `held ${pct(f.hold!)} of its opening`)));
  const big = all.filter((f) => f.windowGross >= 20 * M);
  add({ id: 'critics', name: "Critics' Darling", kind: 'film', bonus: 0, blurb: 'Highest critic score (grossing $20M or more).' },
    big.filter((f) => f.critics != null).map((f) => nominee(f, f.critics!, `${f.critics}% critics`)));
  add({ id: 'crowd', name: 'Crowd Pleaser', kind: 'film', bonus: 0, blurb: 'Highest audience score (grossing $20M or more).' },
    big.filter((f) => f.audience != null).map((f) => nominee(f, f.audience!, `${f.audience}% audience`)));
  add({ id: 'split', name: 'Split Decision', kind: 'film', bonus: 0, blurb: 'Biggest gap between critic and audience scores.' },
    big.filter((f) => f.critics != null && f.audience != null).map((f) => nominee(f, Math.abs(f.critics! - f.audience!), `${f.critics}% critics vs ${f.audience}% audience`)));
  add({ id: 'record', name: 'Record Opening', kind: 'film', bonus: 0, blurb: 'Biggest worldwide opening weekend.' },
    all.filter((f) => f.opening != null).map((f) => nominee(f, f.opening!, `${usd(f.opening)} opening`)));
  if (opts.razzie) {
    add({ id: 'razzie', name: 'The Razzie', kind: 'film', bonus: 0, blurb: 'Biggest miss against projection (projection of $100M or more).' },
      all.filter((f) => f.bar && f.bar >= 100 * M && f.opening != null).map((f) => nominee(f, -(f.opening! / f.bar!), `${pct(f.opening! / f.bar!)} of its ${usd(f.bar)} projection`)));
  }
  for (const cat of [...new Set(all.map((f) => f.category))].sort()) {
    add({ id: `crown:${cat}`, name: `Genre Crown: ${cat}`, kind: 'film', bonus: bonus.crown, blurb: `Highest scoring ${cat} film.` },
      all.filter((f) => f.category === cat).map((f) => nominee(f, f.score!.total, `${f.score!.total} points`)));
  }
  const scoredTeams = race.teams.filter((t) => t.films.some((f) => f.score));
  const team = (t: (typeof race.teams)[number], value: number, detail: string): Nominee => ({ key: t.teamId, label: t.teamName, detail, ownerId: t.teamId, ownerName: t.teamName, value });
  add({ id: 'studio', name: 'Studio of the Year', kind: 'manager', bonus: 0, blurb: 'Most points. The champion.' }, scoredTeams.map((t) => team(t, t.total, `${t.total} points`)));
  const moves = race.moves ?? [];
  const pickups = moves.filter((m) => m.inTotal != null && m.inTitle);
  add({ id: 'pickup', name: 'Best Pickup', kind: 'manager', bonus: bonus.pickup, blurb: 'The film picked up by swap, late drop or claim that has earned the most points.' },
    pickups.map((m) => ({ key: `${m.teamId}:${m.inTitle}`, label: m.teamName, detail: `picked up ${m.inTitle}: ${m.inTotal} points`, ownerId: m.teamId, ownerName: m.teamName, value: m.inTotal! })));
  const drops = moves.filter((m) => m.kind === 'late_drop' && m.outTotal != null);
  add({ id: 'escape', name: 'Escape Artist', kind: 'manager', bonus: 0, blurb: 'The late drop that dodged the biggest projection penalty.' },
    drops.filter((m) => m.outTierPoints < 0).map((m) => ({ key: `${m.teamId}:${m.outTitle}`, label: m.teamName, detail: `dropped ${m.outTitle}, a ${m.outTier} (${m.outTierPoints})`, ownerId: m.teamId, ownerName: m.teamName, value: -m.outTierPoints })));
  add({ id: 'sold', name: 'Sold Too Early', kind: 'manager', bonus: 0, blurb: 'The late drop that gave away the biggest projection bonus.' },
    drops.filter((m) => m.outTierPoints > 0).map((m) => ({ key: `${m.teamId}:${m.outTitle}`, label: m.teamName, detail: `dropped ${m.outTitle}, a ${m.outTier} (+${m.outTierPoints})`, ownerId: m.teamId, ownerName: m.teamName, value: m.outTierPoints })));
  if (opts.biggestLoser) add({ id: 'loser', name: 'Biggest Loser', kind: 'manager', bonus: 0, blurb: 'Fewest points. A joke trophy.' }, scoredTeams.map((t) => team(t, -t.total, `${t.total} points`)));
  return out;
}

// ---- poll

export type Rating = 'Called' | 'Safe' | 'Likely' | 'Lean' | 'Toss-up';
export interface Contender { nominee: Nominee; probability: number; move: number | null } // probability 0-100, move in points since last bulletin
export interface PollRow { id: string; name: string; kind: 'film' | 'manager'; blurb: string; rating: Rating; contenders: Contender[]; alert: string | null }
export interface PollView { weekendsScored: number; headline: string; rows: PollRow[] }

/** Share of the season still to come, 0 to 1. Drives how much uncertainty the odds keep. */
export function remainingShare(race: RaceView): number {
  const all = race.teams.flatMap((t) => t.films);
  if (!all.length) return 1;
  const left = all.reduce((a, f) => a + (f.status === 'retired' ? 0 : f.status === 'running' ? 0.5 : 1), 0);
  return left / all.length;
}

function odds(nominees: Nominee[], remaining: number): number[] {
  const top = nominees.slice(0, 4);
  if (!top.length) return [];
  if (top.length === 1) return [100];
  const spread = Math.max(1e-9, top[0].value - top[top.length - 1].value);
  const temp = Math.max(spread * (0.12 + 0.55 * remaining), 1e-9);
  const w = top.map((n) => Math.exp((n.value - top[0].value) / temp));
  const sum = w.reduce((a, b) => a + b, 0);
  return w.map((x) => Math.round((x / sum) * 100));
}

export function buildPoll(now: RaceView, prev: RaceView | null, opts: AwardOptions = DEFAULT_AWARD_OPTIONS): PollView {
  const rem = remainingShare(now);
  const before = new Map((prev ? computeAwards(prev, opts) : []).map((a) => [a.id, a]));
  const rows: PollRow[] = [];
  for (const a of computeAwards(now, opts)) {
    const p = odds(a.nominees, rem);
    const prevAward = before.get(a.id);
    const prevP = prevAward ? odds(prevAward.nominees, remainingShare(prev!)) : [];
    const contenders: Contender[] = a.nominees.slice(0, p.length).map((n, i) => {
      const j = prevAward ? prevAward.nominees.findIndex((x) => x.key === n.key) : -1;
      return { nominee: n, probability: p[i], move: prevAward ? p[i] - (j >= 0 && j < prevP.length ? prevP[j] : 0) : null };
    });
    const lead = contenders[0];
    const tied = contenders.length > 1 && contenders[0].nominee.value === contenders[1].nominee.value;
    const called = rem === 0 && !tied;
    const rating: Rating = called ? 'Called' : lead.probability >= 80 ? 'Safe' : lead.probability >= 65 ? 'Likely' : lead.probability >= 45 ? 'Lean' : 'Toss-up';
    let alert: string | null = null;
    const prevLead = prevAward?.nominees[0];
    if (prevLead && prevLead.key !== lead.nominee.key) alert = `Upset alert: ${lead.nominee.label} overtakes ${prevLead.label}`;
    else {
      const surge = contenders.find((c) => (c.move ?? 0) >= 15 && c !== lead);
      if (surge) alert = `Late surge: ${surge.nominee.label} up ${surge.move} points`;
    }
    rows.push({ id: a.id, name: a.name, kind: a.kind, blurb: a.blurb, rating, contenders, alert });
  }
  const upsets = rows.filter((r) => r.alert?.startsWith('Upset')).length;
  const called = rows.filter((r) => r.rating === 'Called').length;
  const headline = rows.length === 0
    ? 'No bulletins yet. The first one lands after the opening weekend is scored.'
    : `${rows.length} races tracked${upsets ? `, ${upsets} lead change${upsets === 1 ? '' : 's'} this week` : ''}${called ? `, ${called} called` : ''}.`;
  return { weekendsScored: now.weekendsScored, headline, rows };
}

/**
 * Season-end bonuses: each award with a bonus pays its owner (ties split it). Totals and ranks are recomputed.
 * Bonus awards (film awards and Best Pickup) do not depend on team totals, so the winners are stable. Apply once: it adds to the totals it is given.
 */
export function applyAwardBonuses(race: RaceView, opts: AwardOptions = DEFAULT_AWARD_OPTIONS): RaceView {
  const bonus = new Map<string, number>();
  for (const a of computeAwards(race, opts)) {
    if (a.bonus <= 0) continue;
    const winners = a.nominees.filter((n) => n.value === a.nominees[0].value);
    for (const w of winners) bonus.set(w.ownerId, (bonus.get(w.ownerId) ?? 0) + a.bonus / winners.length);
  }
  const teams = race.teams.map((t) => ({ ...t, bonus: Math.round((bonus.get(t.teamId) ?? 0) * 10) / 10 }))
    .map((t) => ({ ...t, total: Math.round((t.total + t.bonus) * 10) / 10 }));
  teams.sort((a, b) => b.total - a.total || a.teamName.localeCompare(b.teamName));
  teams.forEach((t, i) => { t.rank = i > 0 && teams[i - 1].total === t.total ? teams[i - 1].rank : i + 1; });
  return { ...race, teams };
}

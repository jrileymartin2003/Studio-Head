// Studio Report: season stats that explain the awards. Pure functions over the season race.
import type { RaceFilm, RaceView } from '../server/seasonBoard';
import { computeAwards, DEFAULT_AWARD_OPTIONS, type AwardOptions } from './awards';
import { TIERS, type TierKey } from './season';

export type Grade = 'A' | 'B' | 'C' | 'D' | 'F';
export type Consistency = 'Steady' | 'Streaky' | 'Boom or bust';

export interface StudioStats {
  teamId: string;
  teamName: string;
  rank: number;
  total: number;
  scoredFilms: number;
  avgRatio: number | null; // mean of opening / projection across scored films with a projection
  talentRate: number | null; // share of scored films at Beat or better
  tiers: Record<TierKey, number>;
  genres: Array<{ category: string; points: number }>;
  best: { title: string; points: number; posterPath?: string | null } | null;
  worst: { title: string; points: number; posterPath?: string | null } | null;
  spread: number;
  consistency: Consistency | null;
  draftDelta: number | null; // points above or below what the same draft rounds earn league-wide
  draftGrade: Grade | null;
}
export interface Superlative { label: string; team: string; detail: string }
export interface ReportView { final: boolean; teams: StudioStats[]; superlatives: Superlative[]; why: string[] }

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const r1 = (n: number) => Math.round(n * 10) / 10;
const pctText = (n: number) => `${Math.round(n * 100)}%`;

export function gradeFor(delta: number, expected: number): Grade {
  const rel = expected > 0 ? delta / expected : 0;
  return rel >= 0.15 ? 'A' : rel >= 0.05 ? 'B' : rel >= -0.05 ? 'C' : rel >= -0.15 ? 'D' : 'F';
}

export function buildReport(race: RaceView, opts: AwardOptions = DEFAULT_AWARD_OPTIONS): ReportView {
  const scored = (f: RaceFilm) => !!f.score;
  // Expected points per draft round: what that round earned across every studio.
  const byRound = new Map<number, number[]>();
  for (const f of race.teams.flatMap((t) => t.films).filter(scored)) if (f.round) byRound.set(f.round, [...(byRound.get(f.round) ?? []), f.score!.total]);
  const expect = (round: number | null) => (round && byRound.has(round) ? mean(byRound.get(round)!) : 0);

  const teams: StudioStats[] = race.teams.map((t) => {
    const films = t.films.filter(scored);
    const ratios = films.filter((f) => f.bar && f.bar > 0 && f.opening != null).map((f) => f.opening! / f.bar!);
    const pts = films.map((f) => f.score!.total);
    const m = mean(pts);
    const spread = films.length > 1 ? Math.sqrt(mean(pts.map((x) => (x - m) ** 2))) : 0;
    const tiers = Object.fromEntries(TIERS.map((x) => [x.key, 0])) as Record<TierKey, number>;
    for (const f of films) if (f.score!.tier) tiers[f.score!.tier.key]++;
    const genre = new Map<string, number>();
    for (const f of films) genre.set(f.category, (genre.get(f.category) ?? 0) + f.score!.total);
    const sorted = [...films].sort((a, b) => b.score!.total - a.score!.total);
    const delta = films.reduce((a, f) => a + f.score!.total - expect(f.round), 0);
    const expected = films.reduce((a, f) => a + expect(f.round), 0);
    return {
      teamId: t.teamId, teamName: t.teamName, rank: t.rank, total: t.total, scoredFilms: films.length,
      avgRatio: ratios.length ? mean(ratios) : null,
      talentRate: films.length ? films.filter((f) => f.score!.tier && ['beat', 'smash', 'breakout'].includes(f.score!.tier.key)).length / films.length : null,
      tiers,
      genres: [...genre].map(([category, points]) => ({ category, points: r1(points) })).sort((a, b) => b.points - a.points),
      best: sorted[0] ? { title: sorted[0].title, points: sorted[0].score!.total, posterPath: sorted[0].posterPath ?? null } : null,
      worst: sorted.length > 1 ? { title: sorted[sorted.length - 1].title, points: sorted[sorted.length - 1].score!.total, posterPath: sorted[sorted.length - 1].posterPath ?? null } : null,
      spread: r1(spread),
      consistency: films.length >= 3 ? (spread < 25 ? 'Steady' : spread < 45 ? 'Streaky' : 'Boom or bust') : null,
      draftDelta: films.length ? r1(delta) : null,
      draftGrade: films.length >= 3 ? gradeFor(delta, expected) : null,
    };
  });

  const eligible = teams.filter((t) => t.scoredFilms >= 3 && t.avgRatio != null);
  const superlatives: Superlative[] = [];
  if (eligible.length) {
    const sharp = [...eligible].sort((a, b) => b.avgRatio! - a.avgRatio!)[0];
    const cold = [...eligible].sort((a, b) => a.avgRatio! - b.avgRatio!)[0];
    superlatives.push({ label: 'Sharpest eye', team: sharp.teamName, detail: `films opened at ${pctText(sharp.avgRatio!)} of projection on average` });
    if (cold.teamId !== sharp.teamId) superlatives.push({ label: 'Toughest luck', team: cold.teamName, detail: `films opened at ${pctText(cold.avgRatio!)} of projection on average` });
  }
  const swing = race.teams.flatMap((t) => t.films.filter((f) => f.bar && f.opening != null).map((f) => ({ f, t, d: Math.abs(f.opening! / f.bar! - 1) }))).sort((a, b) => b.d - a.d)[0];
  if (swing) superlatives.push({ label: 'Biggest swing', team: swing.t.teamName, detail: `${swing.f.title} opened at ${pctText(swing.f.opening! / swing.f.bar!)} of projection` });
  const breakouts = [...teams].sort((a, b) => b.tiers.breakout + b.tiers.smash - (a.tiers.breakout + a.tiers.smash))[0];
  if (breakouts && breakouts.tiers.breakout + breakouts.tiers.smash > 0) superlatives.push({ label: 'Most big hits', team: breakouts.teamName, detail: `${breakouts.tiers.breakout} Breakout and ${breakouts.tiers.smash} Smash` });
  const steady = teams.filter((t) => t.consistency === 'Steady').sort((a, b) => a.spread - b.spread)[0];
  if (steady) superlatives.push({ label: 'Steadiest studio', team: steady.teamName, detail: `film scores varied by only ${steady.spread} points` });

  const why = computeAwards(race, opts).map((a) => {
    const w = a.nominees[0];
    return a.kind === 'film' ? `${a.name}: ${w.ownerName} owns ${w.label}, ${w.detail}.` : `${a.name}: ${w.label}, ${w.detail}.`;
  });
  return { final: race.season?.status === 'complete', teams, superlatives, why };
}

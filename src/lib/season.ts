// Season scoring (v2): each film is scored against its OWN projection, so a miss on a huge film can still beat a hit on a small one.
// Pure functions only. Values follow the "Fantasy Rules Spec"; critic/audience tiers, mode multipliers and legs are drafts.
import type { EmphasisKey } from './types';

export type TierKey = 'bust' | 'miss' | 'on_target' | 'beat' | 'smash' | 'breakout';
export interface Tier { key: TierKey; label: string; points: number; below: number } // `below`: ratio upper bound (exclusive)

/** actual / bar. Ordered by upper bound. */
export const TIERS: Tier[] = [
  { key: 'bust', label: 'Bust', points: -30, below: 0.6 },
  { key: 'miss', label: 'Miss', points: -15, below: 0.9 },
  { key: 'on_target', label: 'On target', points: 10, below: 1.1 },
  { key: 'beat', label: 'Beat', points: 30, below: 1.5 },
  { key: 'smash', label: 'Smash', points: 50, below: 2.5 },
  { key: 'breakout', label: 'Breakout', points: 70, below: Infinity },
];

export function tierFor(ratio: number): Tier {
  const r = Number.isFinite(ratio) && ratio > 0 ? ratio : 0;
  return TIERS.find((t) => r < t.below) ?? TIERS[TIERS.length - 1];
}

/** Base points: 6 x sqrt(gross in $10M units). Diminishing returns keep blockbusters valuable without letting them decide everything. */
export function basePoints(grossWw: number): number {
  return round1(6 * Math.sqrt(Math.max(0, grossWw) / 10_000_000));
}

export const WEEKEND_WIN_BONUS = 5;
/** Roster move limits (shown on the Rules page and enforced in src/server/moves.ts). */
export const MOVE_LIMITS = { swapsPerWeek: 2, pickupsPerSeason: 6 };

/** Critics or audience score (0-100) to points. Draft values. */
export function reviewTierPoints(pct: number | null | undefined): number {
  if (pct == null || !Number.isFinite(pct)) return 0;
  if (pct >= 90) return 20;
  if (pct >= 75) return 10;
  if (pct >= 60) return 3;
  if (pct >= 40) return -5;
  return -12;
}

/** Mode multipliers (draft). Applied to base, the review tiers and nothing else, so projection tiers stay comparable across leagues. */
export const MODES: Record<EmphasisKey, { base: number; critics: number; audience: number }> = {
  balanced: { base: 1, critics: 1, audience: 1 },
  box_heavy: { base: 1.3, critics: 0.5, audience: 0.5 },
  critics_choice: { base: 0.7, critics: 1.6, audience: 1.0 },
};

export const LEGS_BONUS = { fromWeekend: 5, holdMin: 0.4, topRank: 5, perWeekend: 5, maxWeekends: 3 };

/** Flat bonus for extended runs. `weekendsHeld` = weekends from #5 on where the film held >= 40% of opening or ranked top 5. */
export function legsBonus(weekendsHeld: number): number {
  const n = Math.max(0, Math.min(LEGS_BONUS.maxWeekends, Math.floor(weekendsHeld)));
  return n * LEGS_BONUS.perWeekend;
}

export interface FilmSeasonInput {
  windowGross: number; // worldwide gross over the scoring window (default first 4 weekends)
  bar: number | null; // projection to beat. Null = no tier (neutral 0)
  tierRatio?: number | null; // when set, tiers use this actual/bar ratio instead of windowGross / bar (the app tiers the opening weekend)
  weekendWins?: number; // weekends the film placed #1 overall
  criticsPct?: number | null;
  audiencePct?: number | null;
  legsWeekends?: number; // see legsBonus
  mode?: EmphasisKey;
}

export interface FilmSeasonScore {
  base: number;
  ratio: number | null;
  tier: Tier | null;
  tierPoints: number;
  weekendBonus: number;
  critics: number;
  audience: number;
  legs: number;
  total: number;
}

export function scoreFilm(i: FilmSeasonInput): FilmSeasonScore {
  const m = MODES[i.mode ?? 'balanced'];
  const base = round1(basePoints(i.windowGross) * m.base);
  const ratio = i.tierRatio != null ? i.tierRatio : i.bar && i.bar > 0 ? i.windowGross / i.bar : null;
  const tier = ratio == null ? null : tierFor(ratio);
  const tierPoints = tier?.points ?? 0;
  const weekendBonus = Math.max(0, Math.floor(i.weekendWins ?? 0)) * WEEKEND_WIN_BONUS;
  const critics = round1(reviewTierPoints(i.criticsPct) * m.critics);
  const audience = round1(reviewTierPoints(i.audiencePct) * m.audience);
  const legs = legsBonus(i.legsWeekends ?? 0);
  const total = round1(base + tierPoints + weekendBonus + critics + audience + legs);
  return { base, ratio, tier, tierPoints, weekendBonus, critics, audience, legs, total };
}

/** One manager's season: the sum of their films' scores. Retired films keep their banked points. */
export function teamSeasonTotal(films: FilmSeasonScore[]): number {
  return round1(films.reduce((a, f) => a + f.total, 0));
}

/** One-line plain-English breakdown, e.g. "Beat (142% of bar): 38 base +30 tier +5 #1 weekend". */
export function explainScore(s: FilmSeasonScore): string {
  const parts = [`${s.base} base`];
  if (s.tier) parts.push(`${s.tierPoints >= 0 ? '+' : ''}${s.tierPoints} ${s.tier.label.toLowerCase()}`);
  if (s.weekendBonus) parts.push(`+${s.weekendBonus} #1 weekend`);
  if (s.critics) parts.push(`${s.critics >= 0 ? '+' : ''}${s.critics} critics`);
  if (s.audience) parts.push(`${s.audience >= 0 ? '+' : ''}${s.audience} audience`);
  if (s.legs) parts.push(`+${s.legs} legs`);
  const head = s.tier ? `${s.tier.label} (${Math.round((s.ratio ?? 0) * 100)}% of bar)` : 'No projection';
  return `${head}: ${parts.join(' ')} = ${s.total}`;
}

function round1(n: number): number { return Math.round((n + Number.EPSILON) * 10) / 10; }

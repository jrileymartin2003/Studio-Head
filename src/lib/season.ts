// Season scoring (v2): each film is scored against its OWN projection, so a miss on a huge film can still beat a hit on a small one.
// Pure functions only. Values follow the "Fantasy Rules Spec"; critic/audience tiers, mode multipliers and legs are drafts.
import type { EmphasisKey, ScoringWeights } from './types';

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

/** Default review points for [90+, 75+, 60+, 40+, under 40]. */
export const REVIEW_STEPS = [90, 75, 60, 40] as const;
const REVIEW_DEFAULT: ScoringWeights['critics'] = [20, 10, 3, -5, -12];

/** The points a scoring mode stands for, as plain numbers a commissioner can start from and edit. */
export function presetWeights(mode: EmphasisKey = 'balanced'): ScoringWeights {
  const m = MODES[mode] ?? MODES.balanced;
  const scale = (t: ScoringWeights['critics'], k: number) => t.map((x) => round1(x * k)) as ScoringWeights['critics'];
  return {
    boMethod: 'curve', boPoints: round1(6 * m.base), boCap: 0, weekendWin: WEEKEND_WIN_BONUS,
    tiers: Object.fromEntries(TIERS.map((t) => [t.key, t.points])) as ScoringWeights['tiers'],
    critics: scale(REVIEW_DEFAULT, m.critics), audience: scale(REVIEW_DEFAULT, m.audience),
    awards: { crown: 20, eye: 20, sleeper: 15, pickup: 15 },
  };
}
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const table = (v: unknown, d: ScoringWeights['critics']) => d.map((x, i) => num(Array.isArray(v) ? v[i] : undefined, x)) as ScoringWeights['critics'];
/** The league's effective points: its custom weights when it has them, otherwise its scoring mode. Anything missing falls back to the mode. */
export function resolveWeights(mode: EmphasisKey = 'balanced', custom?: Partial<ScoringWeights> | null): ScoringWeights {
  const d = presetWeights(mode);
  if (!custom) return d;
  const t = (custom.tiers ?? {}) as Partial<ScoringWeights['tiers']>;
  return {
    boMethod: custom.boMethod === 'linear' ? 'linear' : custom.boMethod === 'curve' ? 'curve' : d.boMethod,
    boPoints: num(custom.boPoints, d.boPoints), boCap: num(custom.boCap, d.boCap), weekendWin: num(custom.weekendWin, d.weekendWin),
    tiers: { bust: num(t.bust, d.tiers.bust), miss: num(t.miss, d.tiers.miss), on_target: num(t.on_target, d.tiers.on_target), beat: num(t.beat, d.tiers.beat), smash: num(t.smash, d.tiers.smash), breakout: num(t.breakout, d.tiers.breakout) },
    critics: table(custom.critics, d.critics), audience: table(custom.audience, d.audience),
    awards: { crown: num(custom.awards?.crown, d.awards.crown), eye: num(custom.awards?.eye, d.awards.eye), sleeper: num(custom.awards?.sleeper, d.awards.sleeper), pickup: num(custom.awards?.pickup, d.awards.pickup) },
  };
}
/** Box-office points for a gross under a league's weights. */
export function boxOfficePoints(gross: number, w: ScoringWeights): number {
  const units = Math.max(0, gross) / 10_000_000;
  const raw = w.boMethod === 'linear' ? w.boPoints * units : w.boPoints * Math.sqrt(units);
  return round1(w.boCap > 0 ? Math.min(raw, w.boCap) : raw);
}
/** Review points from a custom table for [90+, 75+, 60+, 40+, under 40]. */
export function reviewPoints(pct: number | null | undefined, table: ScoringWeights['critics']): number {
  if (pct == null || !Number.isFinite(pct)) return 0;
  const i = REVIEW_STEPS.findIndex((s) => pct >= s);
  return table[i === -1 ? 4 : i];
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
  weights?: ScoringWeights; // the league's points; when absent the mode's preset is used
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
  const w = i.weights ?? presetWeights(i.mode ?? 'balanced');
  const base = boxOfficePoints(i.windowGross, w);
  const ratio = i.tierRatio != null ? i.tierRatio : i.bar && i.bar > 0 ? i.windowGross / i.bar : null;
  const tier = ratio == null ? null : tierFor(ratio);
  const tierPoints = tier ? w.tiers[tier.key] : 0;
  const weekendBonus = round1(Math.max(0, Math.floor(i.weekendWins ?? 0)) * w.weekendWin);
  const critics = reviewPoints(i.criticsPct, w.critics);
  const audience = reviewPoints(i.audiencePct, w.audience);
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

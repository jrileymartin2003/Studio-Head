// Scoring engine. Pure functions only: no database, no network.
import type { EmphasisKey, EmphasisMultipliers, ScoringConfig } from './types';

export const EMPHASIS: Record<EmphasisKey, EmphasisMultipliers> = {
  balanced: { bo: 1, cr: 1, au: 1 },
  box_heavy: { bo: 1.5, cr: 0.6, au: 0.6 },
  critics_choice: { bo: 0.6, cr: 1.6, au: 0.8 },
};

export const DEFAULT_CONFIG: ScoringConfig = {
  boDivisor: 20_000_000,
  boCap: 50,
  windowWeekends: 4,
  drawMargin: 1,
  surpriseFactor: 20,
  surpriseMax: 10,
  emphasis: 'balanced',
};

export function resolveConfig(partial?: Partial<ScoringConfig> | null): ScoringConfig {
  return { ...DEFAULT_CONFIG, ...(partial ?? {}) };
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}
export const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

const CINEMASCORE: Record<string, number> = {
  'A+': 97, A: 93, 'A-': 88, 'B+': 82, B: 76, 'B-': 70, 'C+': 64, C: 58, 'C-': 52, D: 40, F: 25,
};
/** Convert a CinemaScore letter grade to a 0-100 audience percentage. Unknown grades give null. */
export function cinemaScoreToPct(grade: string): number | null {
  const key = grade.trim().toUpperCase();
  if (key in CINEMASCORE) return CINEMASCORE[key];
  // D+ / D- / F+ style grades fold into D and F
  if (/^D[+-]$/.test(key)) return CINEMASCORE.D;
  if (/^F[+-]$/.test(key)) return CINEMASCORE.F;
  return null;
}

export interface RawScore {
  boRaw: number;
  criticRaw: number;
  audienceRaw: number;
  surprise: number;
}

export interface WeeklyInput {
  weekendIndex: number; // 1 = opening weekend
  cumPrev: number; // worldwide cumulative at the end of the previous weekend (0 for W1)
  cum: number; // worldwide cumulative at the end of this weekend
  wwWeekend: number; // worldwide gross of this weekend alone
  projOpeningWw: number | null;
  criticsPctAward: number | null; // pass a value only on the weekend the critic points are awarded
  audiencePctAward: number | null; // same for audience points
  config: ScoringConfig;
}

/**
 * Raw (pre-emphasis) points for one movie on one weekend. Returns null outside the scoring window.
 * Box office is incremental so lifetime points equal min(cap, totalWW / divisor).
 */
export function weeklyMovieScore(i: WeeklyInput): RawScore | null {
  const c = i.config;
  if (i.weekendIndex < 1 || i.weekendIndex > c.windowWeekends) return null;
  const pts = (ww: number) => Math.min(c.boCap, Math.max(0, ww) / c.boDivisor);
  const boRaw = round2(pts(i.cum) - pts(i.cumPrev));
  const criticRaw = i.criticsPctAward == null ? 0 : round2(clamp(i.criticsPctAward, 0, 100) / 5);
  const audienceRaw = i.audiencePctAward == null ? 0 : round2(clamp(i.audiencePctAward, 0, 100) / 5);
  let surprise = 0;
  if (i.weekendIndex === 1 && i.projOpeningWw && i.projOpeningWw > 0) {
    surprise = round2(clamp((i.wwWeekend / i.projOpeningWw - 1) * c.surpriseFactor, 0, c.surpriseMax));
  }
  return { boRaw, criticRaw, audienceRaw, surprise };
}

export interface SeriesRow {
  weekendIndex: number;
  wwWeekend: number;
  wwCumulative: number;
}
export interface ReviewValues {
  criticsPct: number | null;
  audiencePct: number | null;
}

/**
 * Walks a movie's weekends in order and returns raw points for each weekend present in `series`.
 * Critic and audience points are awarded once each, at the first weekend whose review lookup has a value.
 * Cumulative grosses are treated as non-decreasing, so a corrected lower figure never creates negative points.
 */
export function computeWindowScores(p: {
  series: SeriesRow[];
  reviewAt: (weekendIndex: number) => ReviewValues;
  projOpeningWw: number | null;
  config: ScoringConfig;
}): Array<{ weekendIndex: number } & RawScore> {
  const rows = [...p.series].filter((r) => r.weekendIndex >= 1 && r.weekendIndex <= p.config.windowWeekends).sort((a, b) => a.weekendIndex - b.weekendIndex);
  const out: Array<{ weekendIndex: number } & RawScore> = [];
  let cumPrev = 0;
  let criticDone = false;
  let audienceDone = false;
  for (const r of rows) {
    const rev = p.reviewAt(r.weekendIndex);
    const criticsPctAward = !criticDone && rev.criticsPct != null ? rev.criticsPct : null;
    const audiencePctAward = !audienceDone && rev.audiencePct != null ? rev.audiencePct : null;
    const cum = Math.max(cumPrev, r.wwCumulative);
    const s = weeklyMovieScore({
      weekendIndex: r.weekendIndex, cumPrev, cum, wwWeekend: r.wwWeekend,
      projOpeningWw: p.projOpeningWw, criticsPctAward, audiencePctAward, config: p.config,
    });
    if (s) {
      if (criticsPctAward != null) criticDone = true;
      if (audiencePctAward != null) audienceDone = true;
      out.push({ weekendIndex: r.weekendIndex, ...s });
    }
    cumPrev = cum;
  }
  return out;
}

export interface WeekPoints {
  bo: number;
  review: number; // critic + audience + surprise
  total: number;
}

/** Apply a league's emphasis. Multipliers hit box office, critic and audience; surprise is never scaled. */
export function applyEmphasis(raw: RawScore, emphasis: EmphasisKey, config?: Pick<ScoringConfig, 'emphasisTable'>): WeekPoints {
  const m = config?.emphasisTable?.[emphasis] ?? EMPHASIS[emphasis];
  const bo = round2(raw.boRaw * m.bo);
  const review = round2(raw.criticRaw * m.cr + raw.audienceRaw * m.au + raw.surprise);
  return { bo, review, total: round2(bo + review) };
}

/** Sum a team's weekly points over the movies that actually scored (after auto-subs). Null slots score 0. */
export function sumTeamWeek(movieIds: Array<string | null>, points: ReadonlyMap<string, WeekPoints>): WeekPoints {
  let bo = 0;
  let review = 0;
  for (const id of movieIds) {
    const p = id ? points.get(id) : undefined;
    if (p) {
      bo += p.bo;
      review += p.review;
    }
  }
  return { bo: round2(bo), review: round2(review), total: round2(bo + review) };
}

export interface MatchResult {
  result: 'H' | 'A' | 'D';
  homePts: number;
  awayPts: number;
}

/** 3 for a win, 1 each for a draw. |diff| <= drawMargin is a draw, and so is 0-0. */
export function resultFromScores(home: number, away: number, drawMargin: number): MatchResult {
  const diff = home - away;
  if ((home === 0 && away === 0) || Math.abs(diff) <= drawMargin + 1e-9) return { result: 'D', homePts: 1, awayPts: 1 };
  return diff > 0 ? { result: 'H', homePts: 3, awayPts: 0 } : { result: 'A', homePts: 0, awayPts: 3 };
}

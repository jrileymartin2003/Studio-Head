// Shared domain types. Dates are ISO strings: 'YYYY-MM-DD' for calendar dates, full ISO for timestamps.

/** Genre group: what a film counts as when you draft it and which squad slot it can start in. */
export type Category = 'Action & Adventure' | 'Comedy' | 'Drama' | 'Horror & Thriller' | 'Sci-Fi & Fantasy' | 'Other';
export const GENRE_GROUPS: Category[] = ['Action & Adventure', 'Comedy', 'Drama', 'Horror & Thriller', 'Sci-Fi & Fantasy'];
export const CATEGORIES: Category[] = [...GENRE_GROUPS, 'Other'];

/** One scoring slot ("screen"). `group` null = Flex, takes any film. */
export interface SlotDef {
  key: string;
  label: string;
  group: Category | null;
}
export interface SquadConfig {
  slots: SlotDef[];
  bench: number;
}

const SLOT_SLUG: Record<string, string> = {
  'Action & Adventure': 'action', Comedy: 'comedy', Drama: 'drama', 'Horror & Thriller': 'horror', 'Sci-Fi & Fantasy': 'scifi', Other: 'other',
};

/** Build a squad from an ordered list of slot genres (null = Flex). Keys are stable per position, e.g. comedy, comedy2, flex, flex2. */
export function buildSquad(groups: Array<Category | null>, bench: number): SquadConfig {
  const seen = new Map<string, number>();
  const slots = groups.map((group) => {
    const base = group ? SLOT_SLUG[group] : 'flex';
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return { key: n === 1 ? base : `${base}${n}`, label: group ?? 'Flex', group };
  });
  return { slots, bench };
}

export const DEFAULT_SQUAD: SquadConfig = buildSquad(['Action & Adventure', 'Comedy', 'Drama', 'Horror & Thriller', 'Sci-Fi & Fantasy', null], 2);

export type ActiveSlot = string;
export type SlotKey = string;
export const ACTIVE_SLOTS: ActiveSlot[] = DEFAULT_SQUAD.slots.map((s) => s.key);
export const BENCH_SIZE = DEFAULT_SQUAD.bench;
export const ROSTER_SIZE = ACTIVE_SLOTS.length + BENCH_SIZE;
export const rosterSize = (squad: SquadConfig = DEFAULT_SQUAD) => squad.slots.length + squad.bench;
export const slotKeys = (squad: SquadConfig = DEFAULT_SQUAD): string[] => squad.slots.map((s) => s.key);

/** Genre a slot requires; null means any film. */
export function slotGroup(slot: string, squad: SquadConfig = DEFAULT_SQUAD): Category | null {
  return squad.slots.find((s) => s.key === slot)?.group ?? null;
}

/** League draft and squad rules. Structural fields lock once the draft starts. */
export interface LeagueRules {
  pickSeconds: number; // time on the clock per pick
  snake: boolean; // false = same order every round
  strictGenres: boolean; // true = a team must always be able to fill every genre slot
  squad: SquadConfig;
  razzie: boolean; // award The Razzie
  biggestLoser: boolean; // award Biggest Loser
  lateDropsPerSeason: number; // late drops each manager may use after a film's Friday release; commissioner can change, 0-6
  /**
   * 'pickup' (default for new leagues): a short draft of tentpoles, then one blind-bid pickup a week; every film you own scores.
   * 'classic' (older leagues): a full draft into genre screens and a bench.
   */
  format: LeagueFormat;
  pickup: PickupRules;
}
export type LeagueFormat = 'classic' | 'pickup';

/** The weekly-pickup league, set by the Head of Production. Money is play money in $M. */
export interface PickupRules {
  draftRounds: number; // tentpoles each studio drafts, 3-5
  seasonWeekends: number; // matchweeks in the season, 8-52 (52 = the whole 2027 calendar)
  tentpoleMultiplier: number; // drafted films score this many times their points, 1-3
  budget: number; // season pickup budget, $M
  windowWeekends: number; // films opening in the next N weekends are on the wire, 1-3
  cutsPerSeason: number; // films a studio may drop before they open, 0-5
  bonus: { numberOne: number; sleeper: number; sleeperMaxBid: number; streak: number; streakAfter: number; openingNight: number; fullSlate: number; rankScale: number };
}
export const DEFAULT_PICKUP: PickupRules = {
  draftRounds: 4, seasonWeekends: 52, tentpoleMultiplier: 2, budget: 100, windowWeekends: 2, cutsPerSeason: 2,
  bonus: { numberOne: 3, sleeper: 2, sleeperMaxBid: 5, streak: 1, streakAfter: 4, openingNight: 1, fullSlate: 5, rankScale: 1 },
};
export const DEFAULT_LATE_DROPS = 2;
export const DEFAULT_RULES: LeagueRules = { pickSeconds: 30, snake: true, strictGenres: true, squad: DEFAULT_SQUAD, lateDropsPerSeason: DEFAULT_LATE_DROPS, razzie: true, biggestLoser: true, format: 'classic', pickup: DEFAULT_PICKUP };

const within = (v: unknown, lo: number, hi: number, d: number, step = 1) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round((v as number) / step) * step)) : d);
function resolvePickup(raw: Partial<PickupRules> | undefined): PickupRules {
  const p = raw ?? {};
  const b: Partial<PickupRules['bonus']> = p.bonus ?? {};
  const D = DEFAULT_PICKUP;
  return {
    draftRounds: within(p.draftRounds, 3, 5, D.draftRounds),
    seasonWeekends: within(p.seasonWeekends, 8, 52, D.seasonWeekends),
    tentpoleMultiplier: within(p.tentpoleMultiplier, 1, 3, D.tentpoleMultiplier, 0.5),
    budget: within(p.budget, 50, 500, D.budget),
    windowWeekends: within(p.windowWeekends, 1, 3, D.windowWeekends),
    cutsPerSeason: within(p.cutsPerSeason, 0, 5, D.cutsPerSeason),
    bonus: {
      numberOne: within(b.numberOne, 0, 20, D.bonus.numberOne), sleeper: within(b.sleeper, 0, 20, D.bonus.sleeper), sleeperMaxBid: within(b.sleeperMaxBid, 0, 50, D.bonus.sleeperMaxBid),
      streak: within(b.streak, 0, 10, D.bonus.streak), streakAfter: within(b.streakAfter, 2, 10, D.bonus.streakAfter), openingNight: within(b.openingNight, 0, 10, D.bonus.openingNight),
      fullSlate: within(b.fullSlate, 0, 50, D.bonus.fullSlate), rankScale: within(b.rankScale, 0, 2, D.bonus.rankScale, 0.5),
    },
  };
}

export function resolveRules(league: { scoringConfig?: { rules?: Partial<LeagueRules> } } | null | undefined): LeagueRules {
  const r = league?.scoringConfig?.rules ?? {};
  const squad = r.squad && Array.isArray(r.squad.slots) && r.squad.slots.length ? r.squad : DEFAULT_SQUAD;
  return {
    pickSeconds: Number.isFinite(r.pickSeconds) ? Math.min(300, Math.max(5, Math.round(r.pickSeconds as number))) : DEFAULT_RULES.pickSeconds,
    snake: r.snake ?? true,
    strictGenres: r.strictGenres ?? true,
    squad,
    razzie: r.razzie ?? true,
    biggestLoser: r.biggestLoser ?? true,
    lateDropsPerSeason: Number.isFinite(r.lateDropsPerSeason) ? Math.min(6, Math.max(0, Math.round(r.lateDropsPerSeason as number))) : DEFAULT_LATE_DROPS,
    format: r.format === 'pickup' ? 'pickup' : 'classic',
    pickup: resolvePickup(r.pickup),
  };
}

/** Films each studio drafts: the tentpoles in a pickup league, the whole squad in a classic one. */
export const draftSize = (rules: LeagueRules) => (rules.format === 'pickup' ? rules.pickup.draftRounds : rosterSize(rules.squad));

export type ReleaseStatus = 'scheduled' | 'released' | 'postponed' | 'tbd' | 'cancelled' | 'out_of_season';
export type EmphasisKey = 'balanced' | 'box_heavy' | 'critics_choice';
export type MatchweekStatus = 'open' | 'locked' | 'provisional' | 'final';
export type FixtureStatus = 'scheduled' | 'provisional' | 'final';
export type SeasonStatus = 'drafting' | 'active' | 'complete';

export interface EmphasisMultipliers {
  bo: number;
  cr: number;
  au: number;
}

/** Points a film earns, set per league. Review tables are points for [90+, 75+, 60+, 40+, under 40]. */
export interface ScoringWeights {
  boMethod: 'curve' | 'linear'; // curve: boPoints x sqrt(gross / $10M), diminishing. linear: boPoints for every $10M.
  boPoints: number;
  boCap: number; // most box-office points one film can earn; 0 = no cap
  weekendWin: number; // per weekend a film is #1 overall
  tiers: { bust: number; miss: number; on_target: number; beat: number; smash: number; breakout: number };
  critics: [number, number, number, number, number];
  audience: [number, number, number, number, number];
  awards: { crown: number; eye: number; sleeper: number; pickup: number }; // points the season-end awards add to the winner's studio (0 = trophy only)
}

/** Every constant of the scoring rules. Stored (partially) in leagues.scoring_config. */
export interface ScoringConfig {
  boDivisor: number; // 1 point per this many worldwide dollars
  boCap: number; // lifetime cap on box-office points per movie
  windowWeekends: number; // a movie scores on weekends 1..N after opening
  drawMargin: number; // |home - away| <= margin is a draw
  surpriseFactor: number; // points per 100% beat of the projected opening
  surpriseMax: number;
  emphasis: EmphasisKey;
  emphasisTable?: Partial<Record<EmphasisKey, EmphasisMultipliers>>;
  weights?: ScoringWeights; // commissioner's custom points; when absent the scoring mode decides
  rules?: Partial<LeagueRules>; // draft and squad rules, see resolveRules
}

export interface League {
  id: string;
  name: string;
  ownerId: string;
  maxTeams: number;
  status: 'open' | 'full' | 'archived';
  scoringConfig: Partial<ScoringConfig>;
  createdAt: string;
}

export interface Team {
  id: string;
  leagueId: string;
  userId: string;
  name: string;
  joinOrder: number;
}

export interface Season {
  id: string;
  leagueId: string;
  startWeekend: string; // Friday of matchweek 1
  matchweeks: number;
  cycles: number;
  seed: number;
  status: SeasonStatus;
  draftOrder: string[]; // team ids, round-1 order
  rounds: number;
}

export interface Matchweek {
  id: string;
  seasonId: string;
  idx: number; // 0-based
  weekendStart: string; // Friday
  lineupLocksAt: string; // Thursday 6:00 PM America/New_York
  status: MatchweekStatus;
}

export interface CastMember {
  name: string;
  character: string | null;
  profilePath: string | null;
}

export interface Movie {
  id: string;
  tmdbId: number;
  title: string;
  releaseDate: string | null;
  releaseStatus: ReleaseStatus;
  posterPath: string | null;
  genres: string[];
  studio: string | null;
  category: Category;
  budget: number | null;
  overview: string | null;
  cast: CastMember[];
  trailerKey: string | null;
}

export interface SeasonMovie {
  seasonId: string;
  movieId: string;
  projOpeningWw: number | null; // frozen when the draft starts
  category: Category;
}

export interface DraftPick {
  id: string;
  seasonId: string;
  pickNo: number; // 1-based
  teamId: string;
  movieId: string;
  madeAt: string;
}

export interface RosterSlot {
  teamId: string;
  seasonId: string;
  movieId: string;
  slot: SlotKey;
  benchOrder: number | null; // 1..BENCH_SIZE when slot = 'bench'
}

/** One row per team slot, written at lock. originalMovieId is the manager's choice; movieId is who actually scored. */
export interface LineupSnapshotRow {
  matchweekId: string;
  teamId: string;
  slot: SlotKey;
  benchOrder: number | null;
  originalMovieId: string | null;
  movieId: string | null;
  subbedIn: boolean;
}

export interface BoxOfficeRow {
  movieId: string;
  weekendStart: string;
  weekendIndex: number;
  wwWeekend: number;
  wwCumulative: number;
  domCumulative: number | null;
  source: string;
  isFinal: boolean;
}

export interface ReviewSnapshot {
  movieId: string;
  criticsPct: number | null;
  audiencePct: number | null;
  audienceSource: 'rt' | 'cinemascore' | 'manual' | null;
  capturedAt: string;
}

/** League-independent raw components; emphasis is applied per league at fixture time. */
export interface MovieWeekScore {
  movieId: string;
  weekendStart: string;
  weekendIndex: number;
  boRaw: number;
  criticRaw: number;
  audienceRaw: number;
  surprise: number;
}

export interface Fixture {
  id: string;
  matchweekId: string;
  home: string;
  away: string | null; // null = bye
  homeScore: number | null;
  awayScore: number | null;
  homeBo: number | null;
  homeReview: number | null;
  awayBo: number | null;
  awayReview: number | null;
  result: 'H' | 'A' | 'D' | null;
  status: FixtureStatus;
}

export interface FixtureUpdate {
  id: string;
  homeScore: number;
  awayScore: number | null;
  homeBo: number;
  homeReview: number;
  awayBo: number | null;
  awayReview: number | null;
  result: 'H' | 'A' | 'D' | null;
  status: FixtureStatus;
}

export interface StandingRow {
  teamId: string;
  rank: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  pf: number;
  pa: number;
  pd: number;
  boPts: number;
  reviewPts: number;
  points: number;
}

export type ReleaseChangeKind = 'none' | 'postponed' | 'tbd' | 'cancelled' | 'out_of_season' | 'moved_up' | 'restored';

export interface ReleaseChangeRow {
  movieId: string;
  kind: ReleaseChangeKind;
  oldDate: string | null;
  newDate: string | null;
  oldStatus: ReleaseStatus;
  newStatus: ReleaseStatus;
  detectedAt: string;
}

export interface Notification {
  userId: string;
  teamId: string;
  seasonId: string;
  movieId: string;
  kind: 'swap_to_bench' | 'info';
  message: string;
}

/** Roster moves after the draft. swap and late_drop each trade one film for another; claim bids for a late-dropped film. */
export type TransactionKind = 'swap' | 'late_drop' | 'claim' | 'pickup' | 'cut';
export type TransactionStatus = 'done' | 'listed' | 'claimed' | 'expired' | 'pending' | 'won' | 'lost';
export interface Transaction {
  id: string;
  seasonId: string;
  teamId: string;
  kind: TransactionKind;
  movieOutId: string; // swap/late_drop: film leaving the roster. claim: film given up if the claim wins
  movieInId: string | null; // swap/late_drop: the free film coming in. claim: the listed film being claimed
  status: TransactionStatus;
  createdAt: string; // the league clock when it happened
  // Pickup leagues. pickup: a blind bid (movieInId = movieOutId = the film), amount = bid in $M, weekIdx = the matchweek it was
  // for, rank = 1-3 preference (0 = a free add after the lock). cut: a film dropped before it opened, amount = refund in $M,
  // rank = 1 when the film was a drafted tentpole (it grants a second pickup that week).
  amount?: number | null;
  weekIdx?: number | null;
  rank?: number | null;
}

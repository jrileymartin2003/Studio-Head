import type { Category, DraftPick, League, Matchweek, Movie, RosterSlot, Season, Team } from '../lib/types';

export interface PoolEntry { movieId: string; category: Category; projOpeningWw: number | null; movie: Movie | null }
export interface LeagueState {
  league: League; teams: Team[]; me: Team | null; season: Season | null;
  members?: Array<{ teamId: string; displayName: string | null; username: string | null }>;
  draft?: { picks: DraftPick[]; total: number; complete: boolean; pickNo: number | null; onTheClock: string | null };
  pool?: PoolEntry[]; matchweeks?: Matchweek[]; rosters?: RosterSlot[];
}
export interface StandingsView {
  season: { id: string; status: string; matchweeks: number; startWeekend: string } | null;
  provisional: boolean; playedWeeks: number;
  rows: Array<{ teamId: string; teamName: string; rank: number; played: number; won: number; drawn: number; lost: number; pf: number; pa: number; pd: number; boPts: number; reviewPts: number; points: number; form: Array<'W' | 'D' | 'L'> }>;
}
export interface MatchLine {
  slot: string; benchOrder: number | null; movieId: string | null; originalMovieId: string | null; subbedIn: boolean;
  points: { bo: number; review: number; total: number } | null; grossWw: number | null;
  multiplier?: number; tentpole?: boolean; // pickup leagues
}
export interface MatchBonus { key: string; label: string; points: number; movieId?: string }
export interface MatchSide { teamId: string; teamName: string; lineup: MatchLine[]; bonuses?: MatchBonus[]; total?: number }
export interface MatchupView {
  week: number; weekendStart: string; status: string; preview: boolean; format?: 'pickup';
  fixtures: Array<{ id: string; home: string; away: string | null; homeScore: number | null; awayScore: number | null; result: 'H' | 'A' | 'D' | null; status: string; homeSide: MatchSide | null; awaySide: MatchSide | null }>;
  /** Pool league: every studio this weekend, best first once scored, with its place and ranking bonus. */
  ranking?: Array<MatchSide & { place: number | null; rankBonus: number | null }>;
}

export interface SlateFilm {
  movie: import('../lib/types').Movie; slot: string; benchOrder: number | null; category: import('../lib/types').Category; projOpeningWw: number | null;
  criticsPct: number | null; audiencePct: number | null; totalPoints: number; tentpole?: boolean;
  weeks: Array<{ k: number; weekendStart: string; grossWw: number | null; cumulativeWw: number | null; points: { bo: number; review: number; total: number } }>;
}
export interface SlateView {
  teamId: string; emphasis: string; multipliers: { bo: number; cr: number; au: number }; asOfWeekend: string | null; editable: boolean; films: SlateFilm[];
}

export interface PickupFilm {
  movieId: string; title: string; posterPath: string | null; releaseDate: string | null; category: import('../lib/types').Category;
  projOpeningWw: number | null; studio: string | null; releaseStatus: string;
}
export interface DiscographyFilm extends PickupFilm { origin: 'drafted' | 'pickup'; bid: number | null; pickupWeek: number | null; cut: boolean; canCut: boolean }
export interface StudioDiscography {
  teamId: string; teamName: string; mine: boolean; budget: { total: number; left: number }; cuts: { used: number; allowed: number }; tentpoleMultiplier: number;
  films: Array<DiscographyFilm & { multiplier: number; points: number; weeksScored: number }>;
}
export interface PickupView {
  rules: import('../lib/types').PickupRules; seasonStatus: string;
  week: { idx: number; number: number; weekendStart: string; locksAt: string } | null; totalWeeks: number;
  budget: { total: number; left: number; spent: number } | null;
  wire: PickupFilm[]; myBids: Array<{ movieId: string; amount: number; rank: number }>; streak: number;
  freeAdd: { weekNumber: number; closesAt: string; films: PickupFilm[] } | null;
  cuts: { used: number; allowed: number };
  discography: DiscographyFilm[];
  lastWeek: { number: number; bids: Array<{ team: string; mine: boolean; title: string; amount: number; rank: number; won: boolean }> } | null;
}

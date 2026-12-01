import type { Category, DraftPick, League, Matchweek, Movie, RosterSlot, Season, Team } from '../lib/types';

export interface PoolEntry { movieId: string; category: Category; projOpeningWw: number | null; movie: Movie | null }
export interface LeagueState {
  league: League; teams: Team[]; me: Team | null; season: Season | null;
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
}
export interface MatchSide { teamId: string; teamName: string; lineup: MatchLine[] }
export interface MatchupView {
  week: number; weekendStart: string; status: string; preview: boolean;
  fixtures: Array<{ id: string; home: string; away: string | null; homeScore: number | null; awayScore: number | null; result: 'H' | 'A' | 'D' | null; status: string; homeSide: MatchSide | null; awaySide: MatchSide | null }>;
}

export interface SlateFilm {
  movie: import('../lib/types').Movie; slot: string; benchOrder: number | null; category: import('../lib/types').Category; projOpeningWw: number | null;
  criticsPct: number | null; audiencePct: number | null; totalPoints: number;
  weeks: Array<{ k: number; weekendStart: string; grossWw: number | null; cumulativeWw: number | null; points: { bo: number; review: number; total: number } }>;
}
export interface SlateView {
  teamId: string; emphasis: string; multipliers: { bo: number; cr: number; au: number }; asOfWeekend: string | null; editable: boolean; films: SlateFilm[];
}

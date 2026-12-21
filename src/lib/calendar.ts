// Pure date helpers. A "weekend" is identified by its Friday ('YYYY-MM-DD', UTC calendar date).
const DAY_MS = 86_400_000;

export function parseDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
export function fmtDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}
export function addDays(s: string, n: number): string {
  return fmtDate(new Date(parseDate(s).getTime() + n * DAY_MS));
}
export function daysBetween(a: string, b: string): number {
  return Math.round((parseDate(b).getTime() - parseDate(a).getTime()) / DAY_MS);
}
/** 0 = Sunday ... 6 = Saturday */
export function dayOfWeek(s: string): number {
  return parseDate(s).getUTCDay();
}

/** First Friday on or after the date. */
/**
 * The 2027 season opens on Friday, January 1, 2027: no season starts earlier, so 2026 releases are never in a pool.
 * A league that starts its draft later opens on the next Friday instead.
 */
export const SEASON_OPENS = '2027-01-01';
/** Matchweek 1: the next Friday on or after `day`, but never before SEASON_OPENS. */
export function seasonOpeningWeekend(day: string): string {
  const f = nextFriday(day);
  return f < SEASON_OPENS ? SEASON_OPENS : f;
}

export function nextFriday(s: string): string {
  return addDays(s, (5 - dayOfWeek(s) + 7) % 7);
}

/**
 * The Friday of a film's opening weekend. Thursday previews belong to the opening weekend, so a
 * Thursday release counts as the following Friday. Mon-Wed releases open the coming Friday.
 * Saturday and Sunday releases belong to the weekend that just started.
 */
export function openingWeekendStart(releaseDate: string): string {
  const dow = dayOfWeek(releaseDate);
  const offset = dow === 5 ? 0 : dow === 6 ? -1 : dow === 0 ? -2 : 5 - dow;
  return addDays(releaseDate, offset);
}

/** 1 for the opening weekend, 2 for the next, ... Values <= 0 mean "not yet open". */
export function weekendIndex(releaseDate: string, weekendStart: string): number {
  return daysBetween(openingWeekendStart(releaseDate), weekendStart) / 7 + 1;
}

/** Friday of the k-th weekend of a film's run (k is 1-based). */
export function weekendStartOf(releaseDate: string, k: number): string {
  return addDays(openingWeekendStart(releaseDate), 7 * (k - 1));
}

/** The weekend counts as ended at Monday 00:00 UTC. */
export function weekendEndsAt(weekendStart: string): string {
  return `${addDays(weekendStart, 3)}T00:00:00.000Z`;
}

/** Review scores captured before this instant (Wednesday 00:00 UTC) count for this weekend's lock. */
export function reviewCutoff(weekendStart: string): string {
  return `${addDays(weekendStart, 5)}T00:00:00.000Z`;
}

/** Sunday of the last matchweek. */
export function seasonEndDate(startWeekend: string, matchweeks: number): string {
  return addDays(startWeekend, (matchweeks - 1) * 7 + 2);
}

function tzOffsetMs(utcMs: number, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(utcMs));
  const g = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  const asUtc = Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second'));
  return asUtc - utcMs;
}

/** Local wall-clock time in an IANA zone to a UTC ISO string (DST aware). */
export function zonedLocalToUtcIso(date: string, hour: number, tz: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const wall = Date.UTC(y, m - 1, d, hour, 0, 0);
  let guess = wall;
  for (let i = 0; i < 3; i++) guess = wall - tzOffsetMs(guess, tz);
  return new Date(guess).toISOString();
}

/** Lineups lock Thursday 6:00 PM America/New_York before the weekend that starts on `weekendStart` (a Friday). */
export function lineupLockAt(weekendStart: string): string {
  return zonedLocalToUtcIso(addDays(weekendStart, -1), 18, 'America/New_York');
}

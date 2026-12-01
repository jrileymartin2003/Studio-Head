// Release-date change detection. Pure function: decides the new status and who should be warned.
import { daysBetween } from './calendar';
import type { ReleaseChangeKind, ReleaseStatus } from './types';

export interface ReleaseCheckInput {
  stored: { releaseDate: string | null; status: ReleaseStatus };
  /** What TMDB says now. listed=false means the movie vanished or is marked Canceled. */
  tmdb: { releaseDate: string | null; listed: boolean };
  seasonEnd: string; // last Sunday of the active season ('9999-12-31' when none)
  today: string; // 'YYYY-MM-DD'
  postponeThresholdDays?: number; // later by at least this many days = postponed (default 7)
  confirmWindowDays?: number; // a postponed movie returns to scheduled when its date is this close (default 14)
}

export interface ReleaseCheckResult {
  kind: ReleaseChangeKind;
  newStatus: ReleaseStatus;
  newDate: string | null;
  /** True when the stored date or status should be rewritten. */
  changed: boolean;
  /** True when managers holding the movie in an ACTIVE slot should be told to swap it to the bench. */
  warn: boolean;
  /** True when the change is worth an informational note (restored, moved up). */
  info: boolean;
}

const FLAGGED: ReadonlySet<ReleaseStatus> = new Set<ReleaseStatus>(['postponed', 'tbd', 'out_of_season', 'cancelled']);

export function classifyReleaseChange(i: ReleaseCheckInput): ReleaseCheckResult {
  const threshold = i.postponeThresholdDays ?? 7;
  const confirm = i.confirmWindowDays ?? 14;
  const { stored, tmdb } = i;
  const res = (kind: ReleaseChangeKind, newStatus: ReleaseStatus, newDate: string | null, flags: Partial<ReleaseCheckResult> = {}): ReleaseCheckResult => ({
    kind, newStatus, newDate,
    changed: newStatus !== stored.status || newDate !== stored.releaseDate,
    warn: false, info: false, ...flags,
  });

  if (!tmdb.listed) {
    if (stored.status === 'cancelled') return res('none', 'cancelled', stored.releaseDate);
    return res('cancelled', 'cancelled', stored.releaseDate, { warn: true });
  }
  if (!tmdb.releaseDate) {
    if (stored.status === 'tbd') return res('none', 'tbd', stored.releaseDate);
    return res('tbd', 'tbd', stored.releaseDate, { warn: true });
  }
  const d = tmdb.releaseDate;
  if (d > i.seasonEnd) {
    if (stored.status === 'out_of_season') return res('none', 'out_of_season', d); // permanent IR, track the date
    return res('out_of_season', 'out_of_season', d, { warn: true });
  }

  // From here the date is inside the season.
  const diff = stored.releaseDate ? daysBetween(stored.releaseDate, d) : null; // > 0 means later
  if (FLAGGED.has(stored.status)) {
    if (stored.status === 'postponed') {
      const confirmed = daysBetween(i.today, d) <= confirm;
      const earlier = diff !== null && diff < 0;
      if (!confirmed && !earlier) return res('none', 'postponed', d); // still waiting for a firm date
    }
    const back: ReleaseStatus = d <= i.today ? 'released' : 'scheduled';
    return res('restored', back, d, { info: true });
  }
  if (diff === null) return res('none', stored.status, d);
  if (diff >= threshold) return res('postponed', 'postponed', d, { warn: true });
  if (diff < 0) return res('moved_up', stored.status, d, { info: true });
  return res('none', stored.status, d); // 0..threshold-1 days later: just track the new date
}

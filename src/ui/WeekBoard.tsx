'use client';
import { Poster } from './Atoms';
import { f1, fmtShort } from './format';
import type { LeagueState, MatchSide, MatchupView, StandingsView } from './types';

/** Pickup league: the table (3 for a win, 1 for a draw) and one weekend's head-to-heads, with every film's points and the bonuses. */
export function WeekBoard({ s, standings, view, week, setWeek }: { s: LeagueState; standings: StandingsView | null; view: MatchupView | null; week: number; setWeek: (w: number) => void }) {
  const total = s.matchweeks?.length ?? 0;
  const meId = s.me?.id ?? null;
  const movie = (id: string | null) => (id ? s.pool?.find((p) => p.movieId === id)?.movie ?? null : null);
  const side = (x: MatchSide | null, score: number | null) => {
    if (!x) return <div className="text-mute text-sm p-3">Bye week</div>;
    return (
      <div className={`flex flex-col gap-2 p-3 min-w-0 ${x.teamId === meId ? 'bg-gold/[.06]' : ''}`}>
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-display font-semibold text-[19px] leading-tight clamp1">{x.teamName}{x.teamId === meId && <span className="label !text-gold"> · you</span>}</span>
          <span className="num text-2xl font-semibold text-gold hal">{score === null ? '–' : f1(score)}</span>
        </div>
        <ul className="flex flex-col gap-1">
          {x.lineup.length === 0 && <li className="text-xs text-mute">No films in their window this weekend.</li>}
          {x.lineup.map((l) => {
            const m = movie(l.movieId);
            return (
              <li key={l.movieId ?? l.slot} className="flex items-center gap-2 text-sm min-w-0">
                <Poster title={m?.title ?? 'Film'} posterPath={m?.posterPath} className="w-6" />
                <span className="flex-1 min-w-0 clamp1">{m?.title ?? 'Film'}</span>
                {(l.multiplier ?? 1) !== 1 && <span className="label !text-gold">×{l.multiplier}</span>}
                <span className="num text-xs w-12 text-right">{l.points ? f1(l.points.total * (l.multiplier ?? 1)) : '–'}</span>
              </li>
            );
          })}
          {(x.bonuses ?? []).map((b, i) => (
            <li key={`b${i}`} className="flex items-center gap-2 text-sm"><span className="marker text-ember text-[14px] flex-1 min-w-0 clamp1">{b.label}</span><span className="num text-xs w-12 text-right text-ember">+{b.points}</span></li>
          ))}
        </ul>
      </div>
    );
  };
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px] items-start">
      <section className="card p-3 sm:p-4" aria-labelledby="wk-h">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 id="wk-h" className="titlecard text-[28px]">Week {week}{view ? <span className="label ml-3">{fmtShort(view.weekendStart)}{view.preview ? ' · preview' : view.status === 'provisional' ? ' · provisional' : ''}</span> : null}</h2>
          <div className="flex gap-1.5">
            <button type="button" className="size-9 border border-line disabled:opacity-30" disabled={week <= 1} onClick={() => setWeek(week - 1)} aria-label="Previous week">←</button>
            <button type="button" className="size-9 border border-line disabled:opacity-30" disabled={week >= total} onClick={() => setWeek(week + 1)} aria-label="Next week">→</button>
          </div>
        </div>
        {!view ? <p className="text-mute text-sm">Loading the weekend…</p> : (
          <ul className="flex flex-col gap-3">
            {view.fixtures.map((f) => (
              <li key={f.id} className="grid sm:grid-cols-2 border border-line divide-y sm:divide-y-0 sm:divide-x divide-line">
                {side(f.homeSide, f.homeScore)}{side(f.awaySide, f.awayScore)}
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-mute mt-3">Every film you own scores in its first four weekends; tentpoles are multiplied. Bonuses add on top.</p>
      </section>
      <section className="card p-3 sm:p-4" aria-labelledby="table-h">
        <h2 id="table-h" className="titlecard text-[28px] mb-2">The table</h2>
        <table className="w-full text-sm">
          <thead><tr className="label text-left"><th className="py-1.5 w-6">#</th><th>Studio</th><th className="text-right">W-D-L</th><th className="text-right">Pts</th></tr></thead>
          <tbody>
            {(standings?.rows ?? []).map((r) => (
              <tr key={r.teamId} className={`border-t border-line ${r.teamId === meId ? 'text-gold' : ''}`}>
                <td className="py-2 num">{r.rank}</td><td className="clamp1 max-w-[160px]">{r.teamName}</td>
                <td className="num text-right">{r.won}-{r.drawn}-{r.lost}</td><td className="num text-right font-semibold">{r.points}</td>
              </tr>
            ))}
            {!standings?.rows.length && <tr><td colSpan={4} className="py-3 text-mute">No weekends scored yet.</td></tr>}
          </tbody>
        </table>
        <p className="text-xs text-mute mt-2">3 for a win, 1 for a draw. Ties split on total points scored.</p>
      </section>
    </div>
  );
}

'use client';
import { useState } from 'react';
import { Poster } from './Atoms';
import { StudioDiscography } from './StudioDiscography';
import { f1, fmtShort } from './format';
import type { LeagueState, MatchSide, MatchupView, StandingsView } from './types';

/** Pool league: one weekend ranked across the whole league (films, bonuses, ranking bonus) beside the season table of total points. */
export function WeekBoard({ s, standings, view, week, setWeek }: { s: LeagueState; standings: StandingsView | null; view: MatchupView | null; week: number; setWeek: (w: number) => void }) {
  const total = s.matchweeks?.length ?? 0;
  const [openTeam, setOpenTeam] = useState<string | null>(null);
  const studioLink = (id: string, name: string | undefined, cls = '') => (
    <button type="button" onClick={() => setOpenTeam(id)} className={`text-left underline decoration-line underline-offset-4 hover:decoration-gold ${cls}`} title="See this studio's discography">{name}</button>
  );
  const meId = s.me?.id ?? null;
  const movie = (id: string | null) => (id ? s.pool?.find((p) => p.movieId === id)?.movie ?? null : null);
  const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 >= 11 && n % 100 <= 13 ? 0 : Math.min(n % 10, 4) % 4] ?? 'th'}`;
  const side = (x: MatchSide & { place: number | null; rankBonus: number | null }, scored: boolean) => {
    return (
      <div className={`flex flex-col gap-2 p-3 min-w-0 ${x.teamId === meId ? 'bg-gold/[.06]' : ''}`}>
        <div className="flex items-baseline gap-3">
          <span className={`titlecard text-[26px] w-12 shrink-0 ${x.place === 1 ? 'text-ember' : 'text-mute'}`}>{scored && x.place ? ordinal(x.place) : '–'}</span>
          <span className="font-display font-semibold text-[19px] leading-tight clamp1 flex-1 min-w-0">{studioLink(x.teamId, x.teamName)}{x.teamId === meId && <span className="label !text-gold"> · you</span>}</span>
          <span className="num text-2xl font-semibold text-gold hal">{scored ? f1(x.total ?? 0) : '–'}</span>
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
          {scored && x.rankBonus !== null && (
            <li className="flex items-center gap-2 text-sm border-t border-line pt-1 mt-1"><span className="label flex-1 min-w-0 clamp1">Ranking bonus · {x.place ? ordinal(x.place) : ''} of {view?.ranking?.length ?? 0}</span><span className="num text-xs w-12 text-right text-gold">+{f1(x.rankBonus)}</span></li>
          )}
        </ul>
      </div>
    );
  };
  const scored = !!view && !view.preview;
  const r1 = (n: number) => (Number.isInteger(n) ? String(n) : f1(n));
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px] items-start">
      <section className="card p-3 sm:p-4" aria-labelledby="wk-h">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 id="wk-h" className="titlecard text-[clamp(36px,4.2vw,56px)]">Week {week}{view ? <span className="label ml-3">{fmtShort(view.weekendStart)}{view.preview ? ' · preview' : view.status === 'provisional' ? ' · provisional' : ''}</span> : null}</h2>
          <div className="flex gap-1.5">
            <button type="button" className="size-9 rounded-full border border-line hover:border-mute disabled:opacity-30" disabled={week <= 1} onClick={() => setWeek(week - 1)} aria-label="Previous week">←</button>
            <button type="button" className="size-9 rounded-full border border-line hover:border-mute disabled:opacity-30" disabled={week >= total} onClick={() => setWeek(week + 1)} aria-label="Next week">→</button>
          </div>
        </div>
        {!view ? <p className="text-mute text-sm">Loading the weekend…</p> : (
          <ol className="flex flex-col border-t border-line divide-y divide-line">
            {(view.ranking ?? []).map((x) => <li key={x.teamId}>{side(x, scored)}</li>)}
          </ol>
        )}
        <p className="aside text-[15px] mt-3 max-w-[70ch]">Every studio is ranked against the whole league. First earns one point fewer than the number of studios, each place below one less, last 0; ties share. Films score in their first four weekends, tentpoles multiplied, bonuses on top.</p>
      </section>
      <section className="card p-3 sm:p-4" aria-labelledby="table-h">
        <h2 id="table-h" className="font-display font-semibold text-[24px] mb-2">The table</h2>
        <table className="w-full text-sm">
          <thead><tr className="label text-left"><th className="py-1.5 w-6">#</th><th>Studio</th><th className="text-right" title="Film points and bonuses">Films</th><th className="text-right" title="Weekly ranking bonuses">Rank</th><th className="text-right" title="First-place weekends">1st</th><th className="text-right">Total</th></tr></thead>
          <tbody>
            {(standings?.rows ?? []).map((r) => (
              <tr key={r.teamId} className={`border-t border-line ${r.teamId === meId ? 'text-gold' : ''}`}>
                <td className="py-2 num">{r.rank}</td><td className="clamp1 max-w-[150px]">{studioLink(r.teamId, r.teamName)}</td>
                <td className="num text-right">{f1(r.pf)}</td><td className="num text-right">+{r1(r.pd)}</td><td className="num text-right">{r.won}</td><td className="num text-right font-semibold">{f1(r.points)}</td>
              </tr>
            ))}
            {!standings?.rows.length && <tr><td colSpan={6} className="py-3 text-mute">No weekends scored yet.</td></tr>}
          </tbody>
        </table>
        <p className="aside text-[15px] mt-2">Total = film points and bonuses plus ranking bonuses. Ties go to film points, then first places. Tap a studio to see its discography.</p>
      </section>
      {openTeam && <StudioDiscography leagueId={s.league.id} teamId={openTeam} onClose={() => setOpenTeam(null)} />}
    </div>
  );
}

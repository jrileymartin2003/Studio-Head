'use client';
import { weekendIndex } from '../lib/calendar';
import type { Movie } from '../lib/types';
import { Btn, IrBadge, isFlagged, Poster } from './Atoms';
import { delta, f1, fmtDate, fmtGross, fmtShort, posn, screenLabel, slotLabel, activeSlots } from './format';
import type { RaceView } from '../server/seasonBoard';
import { SeasonRace } from './SeasonRace';
import type { LeagueState, MatchLine, MatchSide, MatchupView, StandingsView } from './types';

type Movies = Map<string, { movie: Movie | null; category: string }>;

const effectiveId = (l: MatchLine) => l.movieId ?? l.originalMovieId;

function status(line: MatchLine, movies: Movies, weekendStart: string): string {
  const id = effectiveId(line);
  if (!id) return 'Empty slot';
  const m = movies.get(id)?.movie;
  if (!m) return '';
  if (isFlagged(m)) return 'Postponed / IR';
  if (!m.releaseDate) return 'No date';
  const k = weekendIndex(m.releaseDate, weekendStart);
  return k < 1 ? `Opens ${fmtShort(m.releaseDate)}` : k > 4 ? 'Wrapped' : k === 1 ? 'Opening weekend' : `Weekend ${k} of 4`;
}

function Cell({ line, movies, weekendStart, scored, owner }: { line: MatchLine | undefined; movies: Movies; weekendStart: string; scored: boolean; owner: string }) {
  const id = line ? effectiveId(line) : null;
  const m = id ? movies.get(id)?.movie ?? null : null;
  const pts = line?.points?.total ?? 0;
  return (
    <div className="flex items-center gap-2.5 min-w-0 py-2">
      {m ? <Poster title={m.title} posterPath={m.posterPath} year={m.releaseDate?.slice(0, 4)} className="w-8" /> : <div className="w-8 aspect-[2/3] rounded-[4px] border border-dashed border-line shrink-0" />}
      <div className="min-w-0 flex-1">
        <p className="sm:hidden label clamp1">{owner}</p>
        <p className="font-display font-semibold text-[15px] leading-tight clamp1">{m?.title ?? 'Empty'}</p>
        <p className="text-xs text-mute clamp1">{line && status(line, movies, weekendStart)}{line?.subbedIn && <span className="text-gold font-semibold"> · auto-sub</span>}</p>
      </div>
      <div className="text-right shrink-0">
        <p className={`num text-base font-semibold ${scored && pts > 0 ? 'text-good' : 'text-mute'}`}>{scored && pts > 0 ? delta(pts) : f1(pts)}</p>
        {scored && line?.grossWw ? <p className="num text-[11px] text-mute">{fmtGross(line.grossWw)}</p> : null}
      </div>
    </div>
  );
}

function sortLines(side: MatchSide | null) {
  return (side?.lineup ?? []).filter((l) => l.slot !== 'bench').sort((a, b) => activeSlots().indexOf(a.slot) - activeSlots().indexOf(b.slot));
}

function Matchup(p: { s: LeagueState; week: number; setWeek: (w: number) => void; view: MatchupView | null }) {
  const { s } = p;
  const me = s.me!;
  const mws = s.matchweeks ?? [];
  const mw = mws[p.week - 1];
  const movies: Movies = new Map((s.pool ?? []).map((x) => [x.movieId, { movie: x.movie, category: x.category }]));
  const fx = p.view?.fixtures.find((f) => f.home === me.id || f.away === me.id) ?? null;
  const mine = fx ? (fx.home === me.id ? fx.homeSide : fx.awaySide) : null;
  const opp = fx ? (fx.home === me.id ? fx.awaySide : fx.homeSide) : null;
  const scored = !!fx && fx.status !== 'scheduled';
  const total = (side: MatchSide | null, isHome: boolean) => (scored ? (isHome ? fx!.homeScore : fx!.awayScore) ?? 0 : Math.round(sortLines(side).reduce((t, l) => t + (l.points?.total ?? 0), 0) * 100) / 100);
  const myTotal = total(mine, fx?.home === me.id);
  const opTotal = total(opp, fx?.home !== me.id);
  const res = fx && scored && fx.result ? (fx.result === 'D' ? 'D' : (fx.result === 'H') === (fx.home === me.id) ? 'W' : 'L') : null;
  const a = sortLines(mine);
  const b = sortLines(opp);
  const first = mws.find((m) => m.status === 'open');

  return (
    <section className="card ticket p-3 sm:p-4" aria-label="Weekly matchup">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button aria-label="Previous matchweek" disabled={p.week <= 1} onClick={() => p.setWeek(p.week - 1)} className="size-8 grid place-items-center rounded-md border border-line hover:border-mute disabled:opacity-30">‹</button>
          <div>
            <p className="label">Opening night · matchweek {p.week} of {mws.length}</p>
            <p className="font-display font-semibold text-xl leading-tight">Weekend of {fmtDate(mw.weekendStart)}</p>
          </div>
          <button aria-label="Next matchweek" disabled={p.week >= mws.length} onClick={() => p.setWeek(p.week + 1)} className="size-8 grid place-items-center rounded-md border border-line hover:border-mute disabled:opacity-30">›</button>
        </div>
        <div className="flex items-center gap-2">
          {first && first.idx + 1 !== p.week && <Btn small onClick={() => p.setWeek(first.idx + 1)}>Jump to next: week {first.idx + 1}</Btn>}
          <span className="label">Admit one · № <span className="num">{String(p.week).padStart(4, '0')}</span></span>
          <span className="label hidden sm:inline">{scored ? 'Simulated' : 'Locks Thu 12:00 ET'}</span>
        </div>
      </div>

      {!p.view && <p className="text-mute py-8 text-center">Loading the matchup…</p>}
      {p.view && !fx && <p className="text-mute py-8 text-center">Nothing scheduled for you this week.</p>}
      {p.view && fx && !opp && <p className="text-mute py-8 text-center">You have a bye this week.</p>}
      {p.view && fx && mine && opp && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-[1fr_auto_1fr] items-end gap-x-4 gap-y-1 mt-4 pb-3">
            <div className="min-w-0"><p className="label !text-gold">You</p><p className="font-display font-semibold text-lg sm:text-xl leading-tight clamp1">{mine.teamName}</p></div>
            <div className="col-span-2 row-start-2 sm:col-span-1 sm:row-start-auto sm:col-start-2 flex items-center justify-center gap-3">
              <span className={`num text-4xl sm:text-[40px] leading-none font-semibold ${scored && res === 'W' ? 'text-good' : ''}`}>{f1(myTotal)}</span>
              <span className="text-mute text-xs">v</span>
              <span className={`num text-4xl sm:text-[40px] leading-none font-semibold ${scored && res === 'L' ? 'text-good' : ''}`}>{f1(opTotal)}</span>
            </div>
            <div className="min-w-0 text-right sm:col-start-3"><p className="label">Opponent</p><p className="font-display font-semibold text-lg sm:text-xl leading-tight clamp1">{opp.teamName}</p></div>
          </div>
          {res && (
            <p className="mt-3 text-center"><span className={`inline-block rounded-[4px] px-2.5 py-0.5 label ${res === 'W' ? 'bg-good/15 !text-good' : res === 'L' ? 'bg-bad/15 !text-bad' : 'bg-ink/10'}`}>{res === 'W' ? 'Win · +3 league points' : res === 'L' ? 'Loss · +0' : 'Draw · +1'}</span></p>
          )}
          <div className="perf -mx-3 sm:-mx-4 mt-3" aria-hidden="true" />
          <ul>
            {activeSlots().map((slot) => (
              <li key={slot} className="border-b border-line last:border-0">
                <p className="label text-center pt-2">{screenLabel(slot)} · {slotLabel(slot)}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 sm:gap-x-6">
                  <Cell line={a.find((l) => l.slot === slot)} movies={movies} weekendStart={mw.weekendStart} scored={scored} owner={mine.teamName} />
                  <Cell line={b.find((l) => l.slot === slot)} movies={movies} weekendStart={mw.weekendStart} scored={scored} owner={opp.teamName} />
                </div>
              </li>
            ))}
          </ul>
          <p className="text-xs text-mute mt-2">{scored ? 'Green is points scored; the grey figure is the film’s simulated worldwide weekend gross. A margin of 1.0 point or less is a draw.' : 'Slates show each studio’s current lineup. Points appear after the weekend is scored.'}</p>
        </>
      )}
    </section>
  );
}

const formCls = (r: string) => `inline-grid place-items-center size-5 rounded-[4px] text-[11px] font-semibold ${r === 'W' ? 'bg-good/20 text-good' : r === 'L' ? 'bg-bad/20 text-bad' : 'bg-white/10 text-mute'}`;

function Standings({ v, meId }: { v: StandingsView | null; meId: string | null }) {
  const rows = v?.rows ?? [];
  const zone = Math.max(1, Math.floor(rows.length / 4));
  const border = (rank: number) => (rank <= zone ? 'border-l-[3px] border-l-gold' : rank > rows.length - zone ? 'border-l-[3px] border-l-bad' : 'border-l-[3px] border-l-transparent');
  const played = v?.playedWeeks ?? 0;
  return (
    <section className="card awning-top pt-5 p-3 sm:p-4 sm:pt-5" aria-label="League table">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
        <h2 className="font-display font-semibold text-xl">The box office board</h2>
        <p className="text-xs text-mute">{played === 0 ? 'No matchweeks scored yet' : `After matchweek ${played} of ${v?.season?.matchweeks ?? '?'}${v?.provisional ? ' · provisional' : ''}`}</p>
      </div>
      <div className="scroll-x">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="label text-right [&>th]:py-2 [&>th]:px-2 [&>th]:font-semibold sticky top-0">
              <th className="text-left w-10">#</th><th className="text-left">Studio</th><th>W-D-L</th>
              <th>Points for <span className="normal-case tracking-normal font-normal">(box office / reviews)</span></th><th>Against</th><th>Diff</th><th>Form</th><th>Pts</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.teamId} className={`h-12 border-t border-line text-right transition-colors hover:bg-panel2 ${border(r.rank)} ${r.teamId === meId ? 'bg-gold/[.06]' : ''}`}>
                <td className="px-2 text-left num font-semibold text-gold">{r.rank}</td>
                <td className="px-2 text-left font-semibold">{r.teamName}{r.teamId === meId && <span className="label !text-gold"> · you</span>}</td>
                <td className="px-2 num">{r.won}-{r.drawn}-{r.lost}</td>
                <td className="px-2 num"><span className="font-medium">{f1(r.pf)}</span> <span className="text-mute text-xs">({f1(r.boPts)} / {f1(r.reviewPts)})</span></td>
                <td className="px-2 num text-mute">{f1(r.pa)}</td>
                <td className={`px-2 num ${r.pd > 0 ? 'text-good' : r.pd < 0 ? 'text-bad' : 'text-mute'}`}>{posn(r.pd)}</td>
                <td className="px-2"><span className="inline-flex gap-1">{r.form.slice(-5).map((x, i) => <span key={i} className={formCls(x)}>{x}</span>)}</span></td>
                <td className="px-2 num text-xl font-semibold text-gold glow">{r.points}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={8} className="py-8 text-center text-mute">Loading the table…</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-mute mt-3">
        <span><i className="inline-block w-[3px] h-3 bg-gold align-middle mr-1.5" />Title spot</span>
        <span><i className="inline-block w-[3px] h-3 bg-bad align-middle mr-1.5" />Drop zone (styling only: one league, no relegation)</span>
        <span>Win 3 · Draw 1 · Loss 0. Ties: points difference, points for, head-to-head, join order.</span>
      </p>
    </section>
  );
}

export function Hub(p: { s: LeagueState; race: RaceView | null; standings: StandingsView | null; view: MatchupView | null; week: number; setWeek: (w: number) => void }) {
  return (
    <div className="flex flex-col gap-4">
      <SeasonRace v={p.race} meId={p.s.me?.id ?? null} />
      <Matchup s={p.s} week={p.week} setWeek={p.setWeek} view={p.view} />
      <Standings v={p.standings} meId={p.s.me?.id ?? null} />
    </div>
  );
}

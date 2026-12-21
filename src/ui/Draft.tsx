'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { buildTaste } from '../lib/club';
import { studioToClub, tasteHint } from '../lib/clubExtras';
import { genreNeeds, requiredGenres, teamForPick } from '../lib/draft';
import { assignDefaultLineup } from '../lib/lineup';
import { CATEGORIES, resolveRules, rosterSize, type Category, type Movie } from '../lib/types';
import { Btn, Chip, directorOf, IrBadge, leadOf, Poster, XMark } from './Atoms';
import { useDiary } from './club/useDiary';
import { useWatchlist } from './club/useWatchlist';
import { fmtClock, fmtDate, fmtM, screenLabel, slotLabel } from './format';
import { movieLinks } from './links';
import type { LeagueState, PoolEntry } from './types';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthLabel = (ym: string) => `${MONTH_NAMES[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;

interface Props {
  isDemo: boolean; s: LeagueState; secs: number; pct: number; busy: boolean;
  pick: (movieId: string) => void; autoPickMe: () => void; draftRest: () => void; goHub: () => void; goRules: () => void; goSettings: () => void;
  paused: boolean; togglePause: () => void; pickSeconds: number;
}

export function Draft(p: Props) {
  const { s } = p;
  const season = s.season!;
  const draft = s.draft!;
  const n = season.draftOrder.length;
  const meId = s.me?.id ?? null;
  const myTurn = !draft.complete && draft.onTheClock === meId;
  const teamName = (id: string) => s.teams.find((t) => t.id === id)?.name ?? '?';
  const poolById = useMemo(() => new Map((s.pool ?? []).map((x) => [x.movieId, x])), [s.pool]);
  const taken = useMemo(() => new Set(draft.picks.map((x) => x.movieId)), [draft.picks]);
  const [flt, setFlt] = useState({ q: '', mo: 'all', cat: 'all', sort: 'proj', fit: false });
  const diary = useDiary();
  const watch = useWatchlist();
  const taste = useMemo(() => buildTaste(diary.entries), [diary.entries]);
  const canTaste = taste.rated >= 3;
  const [sheet, setSheet] = useState<string | null>(null);
  const pickNo = draft.picks.length;

  const months = useMemo(() => [...new Set((s.pool ?? []).map((x) => x.movie?.releaseDate?.slice(0, 7)).filter((x): x is string => !!x))].sort(), [s.pool]);
  const q = flt.q.trim().toLowerCase();
  const rows = (s.pool ?? []).filter((x) => {
    if (taken.has(x.movieId) || !x.movie) return false;
    if (flt.mo !== 'all' && (x.movie.releaseDate ?? '').slice(0, 7) !== flt.mo) return false;
    if (flt.cat !== 'all' && x.category !== flt.cat) return false;
    if (flt.fit && canTaste && !tasteHint(x.movie.genres, taste)?.fit) return false;
    return !q || `${x.movie.title} ${x.movie.studio ?? ''} ${directorOf(x.movie)} ${leadOf(x.movie)} ${x.movie.genres.join(' ')}`.toLowerCase().includes(q);
  }).sort((a, b) => flt.sort === 'date' ? (a.movie!.releaseDate ?? '9').localeCompare(b.movie!.releaseDate ?? '9') : (b.projOpeningWw ?? 0) - (a.projOpeningWw ?? 0));

  const doPick = (id: string) => { p.pick(id); setSheet(null); };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs text-mute flex flex-wrap gap-x-4 gap-y-1"><button type="button" className="pill border border-line px-3 py-1 font-semibold hover:text-ink hover:border-mute" onClick={p.goRules}>Rules &amp; scoring</button><button type="button" className="pill border border-line px-3 py-1 font-semibold hover:text-ink hover:border-mute" onClick={p.goSettings}>League settings</button></p>
      <Ticker paused={p.paused} togglePause={p.togglePause} canPause={p.isDemo} s={s} secs={p.secs} pct={p.pct} busy={p.busy} myTurn={myTurn} pickNo={pickNo} teamName={teamName} poolById={poolById} autoPickMe={p.autoPickMe} draftRest={p.draftRest} goHub={p.goHub} />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px] items-start">
        <section className="min-w-0 flex flex-col gap-3" aria-label="Movie board">
          <div className="card p-3 flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="q">Search movies</label>
            <input id="q" type="search" placeholder="Search title, studio, director or star" value={flt.q} onChange={(e) => setFlt({ ...flt, q: e.target.value })}
              className="flex-1 min-w-[180px] rounded-md border border-line bg-panel2 px-3 py-1.5 placeholder:text-mute" />
            <label className="sr-only" htmlFor="mo">Month</label>
            <select id="mo" value={flt.mo} onChange={(e) => setFlt({ ...flt, mo: e.target.value })} className="rounded-md border border-line bg-panel2 px-2 py-1.5">
              <option value="all">All months</option>
              {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
            </select>
            <label className="sr-only" htmlFor="so">Sort</label>
            <select id="so" value={flt.sort} onChange={(e) => setFlt({ ...flt, sort: e.target.value })} className="rounded-md border border-line bg-panel2 px-2 py-1.5">
              <option value="proj">Biggest opening first</option>
              <option value="date">Release date</option>
            </select>
            <div className="flex flex-wrap gap-1 w-full" role="group" aria-label="Filter by genre">
              {['all', ...CATEGORIES].map((c) => (
                <button key={c} type="button" aria-pressed={flt.cat === c} onClick={() => setFlt({ ...flt, cat: c })}
                  className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors ${flt.cat === c ? 'border-gold text-gold bg-gold/10' : 'border-line text-mute hover:text-ink'}`}>{c === 'all' ? 'All genres' : c}</button>
              ))}
              {canTaste && <button type="button" aria-pressed={flt.fit} onClick={() => setFlt({ ...flt, fit: !flt.fit })} className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors ${flt.fit ? 'border-gold text-gold bg-gold/10' : 'border-line text-mute hover:text-ink'}`}>For my taste</button>}
              <span className="ml-auto self-center text-xs text-mute num">{rows.length} available</span>
            </div>
          </div>

          {rows.length === 0 && <p className="card p-8 text-center text-mute">No movies match. Clear the search or change the filters.</p>}
          <ul className="grid gap-3 grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
            {rows.map((x) => (
              <li key={x.movieId} className="card card-hover overflow-hidden flex flex-col">
                <button type="button" onClick={() => setSheet(x.movieId)} className="relative block text-left" aria-label={`Details for ${x.movie!.title}`}>
                  <Poster title={x.movie!.title} posterPath={x.movie!.posterPath} year={x.movie!.releaseDate?.slice(0, 4)} className="w-full !rounded-none" />
                  <span className="absolute top-2 left-2 flex flex-col items-start gap-1"><span className="rounded-[4px] bg-bg/90"><Chip cat={x.category} /></span>{x.movie && <span className="rounded-[4px] bg-bg/90"><IrBadge movie={x.movie} /></span>}</span>
                  {x.movie && tasteHint(x.movie.genres, taste)?.fit && <span className="absolute bottom-2 left-2 rounded-[4px] bg-bg/90 px-1.5 label !text-gold">For you</span>}
                </button>
                <div className="p-2.5 flex flex-col gap-1.5 flex-1">
                  <button type="button" onClick={() => setSheet(x.movieId)} className="text-left font-display font-semibold text-[15px] leading-tight hover:text-gold clamp1">{x.movie!.title}</button>
                  <p className="text-xs text-mute clamp1"><span className="num">{x.movie!.releaseDate ? fmtDate(x.movie!.releaseDate) : 'TBD'}</span> · {x.movie!.studio}</p>
                  <p className="flex items-baseline justify-between"><span className="label">Proj. opening</span><span className="num font-semibold">{fmtM(x.projOpeningWw)}</span></p>
                  <div className="mt-auto pt-1"><Btn kind="gold" full small disabled={!myTurn || p.busy || p.paused} onClick={() => doPick(x.movieId)}>{p.paused ? 'Paused' : myTurn ? 'Draft' : 'Not your pick'}</Btn></div>
                </div>
              </li>
            ))}
          </ul>

          <details className="card p-3">
            <summary className="cursor-pointer hd text-2xl">Full draft board <span className="text-mute text-sm font-sans font-normal">{resolveRules(s.league).snake ? 'snake order' : 'same order each round'}, {season.rounds} rounds</span></summary>
            <FullBoard s={s} poolById={poolById} snake={resolveRules(s.league).snake} />
          </details>
        </section>

        <Rail s={s} poolById={poolById} />
      </div>

      {sheet && poolById.get(sheet) && <Sheet entry={poolById.get(sheet)!} hint={tasteHint(poolById.get(sheet)!.movie!.genres, taste)} watching={watch.has(`studio:${poolById.get(sheet)!.movie!.id}`)} onWatch={() => { const mv = poolById.get(sheet)!.movie!; if (watch.has(`studio:${mv.id}`)) watch.remove(`studio:${mv.id}`); else watch.add(studioToClub(mv)); }} isDemo={p.isDemo} myTurn={myTurn} busy={p.busy} onClose={() => setSheet(null)} onDraft={() => doPick(sheet)} />}
    </div>
  );
}

function Ticker(p: { paused: boolean; togglePause: () => void; canPause: boolean; s: LeagueState; secs: number; pct: number; busy: boolean; myTurn: boolean; pickNo: number; teamName: (id: string) => string; poolById: Map<string, PoolEntry>; autoPickMe: () => void; draftRest: () => void; goHub: () => void }) {
  const { s } = p;
  const season = s.season!;
  const draft = s.draft!;
  const from = Math.max(0, p.pickNo - 3);
  const to = Math.min(draft.total, p.pickNo + 8);
  const items = [];
  for (let ix = from; ix < to; ix++) items.push(ix);
  const curRef = useRef<HTMLLIElement>(null);
  useEffect(() => { curRef.current?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); }, [p.pickNo]);
  const low = p.secs <= 10;
  return (
    <section className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)] items-stretch" aria-live="polite" aria-label="Draft pick marquee">
      <div className={`island-card p-5 flex flex-col gap-3 ${p.myTurn ? 'ring-1 ring-gold/60' : ''}`}>
        <p className="label">{draft.complete ? 'Draft complete' : `Round ${Math.floor(p.pickNo / season.draftOrder.length) + 1} of ${season.rounds} · Pick ${p.pickNo + 1} of ${draft.total}`}</p>
        <p className="hd text-4xl leading-tight">{draft.complete ? 'Rosters are set' : p.paused ? 'Practice draft paused' : p.myTurn ? 'You’re on the clock' : `${p.teamName(draft.onTheClock!)} is picking`}</p>
        {!draft.complete ? (
          <>
            <div className="mt-auto">
              <div className="flex justify-between items-baseline"><span className="label inline-flex items-center gap-2"><svg aria-hidden="true" viewBox="0 0 40 52" width="18" height="24"><path d="M10 50 L16 4 H24 L30 50 Z" fill="#3a2a1e" stroke="#7a5a3a" strokeWidth="1.2" /><g className={p.paused ? undefined : "swing"}><line x1="20" y1="46" x2="20" y2="8" stroke="var(--gold)" strokeWidth="1.6" /><rect x="17" y="18" width="6" height="5" fill="var(--gold)" /></g></svg>Pick timer</span><span className={`num text-2xl font-medium ${low ? 'text-bad' : ''}`}>{p.paused ? 'Paused' : fmtClock(p.secs)}</span></div>
              <div className="h-1 rounded-full bg-ink/10 mt-2 overflow-hidden"><div className={`h-full rounded-full transition-[width] duration-200 ease-linear ${low ? 'bg-bad' : 'bg-gold'}`} style={{ width: `${p.pct}%` }} /></div>
            </div>
            <div className="flex gap-2 flex-wrap">
              {p.canPause && <Btn small kind={p.paused ? 'gold' : undefined} onClick={p.togglePause}>{p.paused ? 'Resume draft' : 'Pause draft'}</Btn>}
              <Btn small onClick={p.autoPickMe} disabled={!p.myTurn || p.busy || p.paused}>Auto-pick for me</Btn>
              <Btn small onClick={p.draftRest} disabled={p.busy || p.paused}>Auto-draft the rest</Btn>
            </div>
          </>
        ) : <div className="mt-auto"><Btn kind="gold" small onClick={p.goHub}>Go to the hub</Btn></div>}
      </div>
      <div className="island-card min-w-0 p-3 sm:p-4 flex flex-col gap-2">
        <p className="label px-1">Draft order</p>
        <ol className="scroll-x flex gap-3 min-w-0 items-start pb-1">
          {items.map((ix) => {
            const teamId = teamForPick(ix + 1, season.draftOrder, resolveRules(s.league).snake);
            const done = ix < p.pickNo;
            const cur = ix === p.pickNo && !draft.complete;
            const movie = done ? p.poolById.get(draft.picks[ix].movieId)?.movie ?? null : null;
            return (
              <li key={ix} ref={cur ? curRef : undefined} className={`animate-rise shrink-0 w-[104px] flex flex-col gap-1.5 ${done || cur ? '' : 'opacity-60'}`}>
                {movie ? <Poster title={movie.title} posterPath={movie.posterPath} year={movie.releaseDate?.slice(0, 4)} className="w-full " />
                  : <div className={`w-full aspect-[2/3] rounded-xl grid place-items-center text-center px-2 text-xs ${cur ? 'bg-gold/10 ring-1 ring-gold/70 text-gold font-semibold' : 'bg-ink/[.04] border border-dashed border-ink/15 text-mute'}`}>{cur ? 'On the clock' : 'Up next'}</div>}
                <p className="text-[11px] leading-tight"><span className="num text-mute">#{ix + 1}</span> <span className={`font-semibold ${teamId === s.me?.id ? 'text-gold' : 'text-ink'}`}>{p.teamName(teamId)}</span></p>
                {movie && <p className="text-[11px] text-mute leading-tight line-clamp-2 -mt-1">{movie.title}</p>}
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

function Rail({ s, poolById }: { s: LeagueState; poolById: Map<string, PoolEntry> }) {
  if (resolveRules(s.league).format === 'pickup') return <TentpoleRail s={s} poolById={poolById} />;
  const draft = s.draft!;
  const meId = s.me?.id ?? null;
  const myPicks = draft.picks.filter((x) => x.teamId === meId);
  const saved = (s.rosters ?? []).filter((r) => r.teamId === meId);
  const squad = resolveRules(s.league).squad;
  const ROSTER_SIZE = rosterSize(squad);
  const lineup = assignDefaultLineup(myPicks.map((x) => ({ movieId: x.movieId, category: poolById.get(x.movieId)!.category })), squad);
  const slotMovie = (slot: string, order?: number): Movie | null => {
    const id = saved.length
      ? saved.find((r) => r.slot === slot && (slot !== 'bench' || r.benchOrder === order))?.movieId
      : slot === 'bench' ? lineup.bench.find((b) => b.order === order)?.movieId : lineup.active.find((a) => a.slot === slot)?.movieId;
    return id ? poolById.get(id)?.movie ?? null : null;
  };
  const left = ROSTER_SIZE - myPicks.length;
  const open = genreNeeds(myPicks.map((x) => poolById.get(x.movieId)!.category), squad);
  const seenG = new Map<string, number>();
  const needChips = requiredGenres(squad).map((g) => {
    const i = (seenG.get(g) ?? 0) + 1; seenG.set(g, i);
    const stillOpen = (open.get(g) ?? 0) >= requiredGenres(squad).filter((x) => x === g).length - i + 1;
    return { key: `${g}${i}`, name: g, done: !stillOpen };
  });
  const rows: Array<{ key: string; label: string; sub: string; movie: Movie | null }> = [
    ...squad.slots.map(({ key: sl }) => ({ key: sl, label: screenLabel(sl), sub: slotLabel(sl), movie: slotMovie(sl) })),
    ...Array.from({ length: squad.bench }, (_, i) => ({ key: `b${i}`, label: screenLabel('bench', i + 1), sub: 'Bench', movie: slotMovie('bench', i + 1) })),
  ];
  return (
    <aside className="card awning-top pt-5 p-3 sm:p-4 sm:pt-5 lg:sticky lg:top-20" aria-label="Your roster">
      <div className="flex items-baseline justify-between">
        <h2 className="hd text-3xl whitespace-nowrap">Your screens</h2>
        <span className="num text-sm text-mute whitespace-nowrap"><span className="text-gold font-semibold">{myPicks.length}</span> / {ROSTER_SIZE}</span>
      </div>
      <div className="h-1.5 rounded bg-ink/10 mt-2 overflow-hidden"><div className="h-full bg-gold transition-[width] duration-200" style={{ width: `${(myPicks.length / ROSTER_SIZE) * 100}%` }} /></div>
      <p className="label mt-3 mb-1.5">Genre needs · {left} pick{left === 1 ? '' : 's'} left</p>
      <p className="flex flex-wrap gap-1.5">
        {needChips.map((c) => (
          <span key={c.key} className={`rounded-[4px] px-1.5 py-0.5 label ${c.done ? 'bg-good/15 !text-good' : 'bg-ink/5'}`}>{c.done ? '✓ ' : ''}{c.name}</span>
        ))}
      </p>
      <ul className="flex flex-col gap-1.5 mt-3">
        {rows.map((r) => (
          <li key={r.key} className={`grid grid-cols-[84px_minmax(0,1fr)] gap-2 items-center rounded-md border px-2 py-1.5 ${r.movie ? 'border-line bg-panel2/60' : 'border-dashed border-line'}`}>
            <span><span className="label block">{r.label}</span><span className="text-[11px] text-mute">{r.sub}</span></span>
            {r.movie ? (
              <span className="flex items-center gap-2 min-w-0"><Poster title={r.movie.title} posterPath={r.movie.posterPath} className="w-6" /><span className="min-w-0"><span className="font-display font-semibold text-[13px] leading-tight clamp1 block">{r.movie.title}</span><span className="num text-[11px] text-mute">{r.movie.releaseDate ? fmtDate(r.movie.releaseDate) : 'TBD'}</span></span></span>
            ) : <span className="text-mute text-xs">Open</span>}
          </li>
        ))}
      </ul>
    </aside>
  );
}

/** Pickup league: the draft is just your tentpoles. They score double, and the weekly pickup fills out the rest. */
function TentpoleRail({ s, poolById }: { s: LeagueState; poolById: Map<string, PoolEntry> }) {
  const rules = resolveRules(s.league).pickup;
  const mine = s.draft!.picks.filter((x) => x.teamId === s.me?.id);
  const size = s.season!.rounds;
  return (
    <aside className="card awning-top pt-5 p-3 sm:p-4 sm:pt-5 lg:sticky lg:top-20" aria-label="Your tentpoles">
      <div className="flex items-baseline justify-between">
        <h2 className="hd text-3xl whitespace-nowrap">Your tentpoles</h2>
        <span className="num text-sm text-mute whitespace-nowrap"><span className="text-gold font-semibold">{mine.length}</span> / {size}</span>
      </div>
      <div className="h-1.5 bg-ink/10 mt-2 overflow-hidden"><div className="h-full bg-gold transition-[width] duration-200" style={{ width: `${(mine.length / size) * 100}%` }} /></div>
      <p className="text-xs text-mute mt-3">Tentpoles score {rules.tentpoleMultiplier}× their points. After the draft you add one film a week through blind bids.</p>
      <ul className="flex flex-col gap-1.5 mt-3">
        {Array.from({ length: size }, (_, i) => {
          const m = mine[i] ? poolById.get(mine[i].movieId)?.movie ?? null : null;
          return (
            <li key={i} className={`grid grid-cols-[64px_minmax(0,1fr)] gap-2 items-center border px-2 py-1.5 ${m ? 'border-line bg-panel2/60' : 'border-dashed border-line'}`}>
              <span className="label">Pick {i + 1}</span>
              {m ? <span className="flex items-center gap-2 min-w-0"><Poster title={m.title} posterPath={m.posterPath} className="w-6" /><span className="min-w-0"><span className="font-display font-semibold text-[14px] leading-tight clamp1 block">{m.title}</span><span className="num text-[11px] text-mute">{m.releaseDate ? fmtDate(m.releaseDate) : 'TBD'}</span></span></span> : <span className="text-mute text-xs">Open</span>}
            </li>
          );
        })}
      </ul>
    </aside>
  );
}

function FullBoard({ s, poolById, snake }: { s: LeagueState; poolById: Map<string, PoolEntry>; snake: boolean }) {
  const season = s.season!;
  const draft = s.draft!;
  const n = season.draftOrder.length;
  const name = (id: string) => s.teams.find((t) => t.id === id)?.name ?? '?';
  return (
    <div className="scroll-x mt-3">
      <table className="w-full min-w-[560px] text-xs border-separate border-spacing-1">
        <thead><tr><th className="w-10" />{season.draftOrder.map((id) => <th key={id} className={`label text-left px-2 py-1 ${id === s.me?.id ? '!text-gold' : ''}`}>{name(id)}</th>)}</tr></thead>
        <tbody>
          {Array.from({ length: season.rounds }, (_, r) => (
            <tr key={r}>
              <td className="text-mute num text-center">R{r + 1}{snake && r % 2 ? ' ←' : ' →'}</td>
              {Array.from({ length: n }, (_, c) => {
                const ix = r * n + (snake && r % 2 ? n - 1 - c : c);
                const m = draft.picks[ix] ? poolById.get(draft.picks[ix].movieId)?.movie : null;
                const cur = ix === draft.picks.length && !draft.complete;
                return <td key={c} className={`rounded px-2 py-1.5 align-top h-11 ${cur ? 'border border-gold bg-gold/10' : m ? (season.draftOrder[c] === s.me?.id ? 'bg-gold/10' : 'bg-panel2') : 'bg-ink/[.03]'}`}><span className="flex items-start gap-2">{m && <Poster title={m.title} posterPath={m.posterPath} className="w-7" />}<span className="min-w-0"><span className="num text-mute block">{ix + 1}</span>{m && <span className="font-medium line-clamp-2">{m.title}</span>}</span></span></td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Sheet({ entry, hint, watching, onWatch, isDemo, myTurn, busy, onClose, onDraft }: { entry: PoolEntry; hint: ReturnType<typeof tasteHint>; watching: boolean; onWatch: () => void; isDemo: boolean; myTurn: boolean; busy: boolean; onClose: () => void; onDraft: () => void }) {
  const m = entry.movie!;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const facts: Array<[string, string]> = [
    ['Director', directorOf(m) || 'TBC'], ['Lead', leadOf(m) || 'TBC'], ['Genre', m.genres.join(', ') || 'Genre TBC'], ['Studio', m.studio ?? 'TBC'],
    ['Opens', m.releaseDate ? fmtDate(m.releaseDate) : 'TBD'], ['Counts as', entry.category === 'Other' ? 'Other (Flex only)' : entry.category],
  ];
  const more = m.cast.filter((c) => c.character !== 'Director').slice(1, 5).map((c) => c.name);
  return (
    <div className="fixed inset-0 z-50 bg-ink/50 flex items-end sm:items-center justify-center sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={m.title} onClick={(e) => e.stopPropagation()} className="card w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto p-4 sm:p-5 rounded-b-none sm:rounded-b-lg animate-rise">
        <div className="flex gap-4">
          <Poster title={m.title} posterPath={m.posterPath} year={m.releaseDate?.slice(0, 4)} className="w-28 sm:w-[200px]" />
          <div className="min-w-0 flex-1 flex flex-col gap-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0"><div className="flex gap-1.5 flex-wrap mb-1"><Chip cat={entry.category} /><IrBadge movie={m} /></div><h2 className="hd text-4xl leading-tight">{m.title}</h2></div>
              <button type="button" autoFocus onClick={onClose} aria-label="Close details" className="size-8 shrink-0 grid place-items-center rounded-md border border-line hover:border-mute"><XMark /></button>
            </div>
            <p className="flex items-baseline gap-2"><span className="label">Proj. opening</span><span className="num text-xl font-semibold">{fmtM(entry.projOpeningWw)}</span><span className="text-xs text-mute">demo estimate</span></p>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              {facts.map(([k, v]) => <div key={k} className="min-w-0"><dt className="label">{k}</dt><dd className="font-medium break-words">{v}</dd></div>)}
            </dl>
            {more.length > 0 && <p className="text-sm text-mute">Also starring {more.join(', ')}.</p>}
            {m.overview && <p className="text-sm">{m.overview}</p>}
            {hint?.fit && <p className="text-sm text-gold">Matches your diary: you rate {hint.liked.join(' and ').toLowerCase()} highly.</p>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 mt-4">
          {movieLinks(m, isDemo).map((l) => (
            <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer" className="rounded-full border border-line px-3 py-1 text-sm font-semibold hover:border-gold hover:text-gold">
              {l.label}{l.note ? <span className="font-normal text-mute text-xs"> · {l.note}</span> : null}
            </a>
          ))}
        </div>
        {isDemo && <p className="text-xs text-mute mt-2">Links open searches for this title, since the demo pool has no IMDb or YouTube ids. With TMDB connected they go straight to the trailer and cast.</p>}
        <div className="mt-4 flex flex-col gap-2"><Btn full onClick={onWatch}>{watching ? 'On your watchlist ✓ (tap to remove)' : 'Want to see: add to watchlist'}</Btn><Btn kind="gold" full disabled={!myTurn || busy} onClick={onDraft}>{myTurn ? `Draft ${m.title}` : 'Wait for your pick to draft'}</Btn></div>
      </div>
    </div>
  );
}

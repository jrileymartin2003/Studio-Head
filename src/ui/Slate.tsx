'use client';
import { useState } from 'react';
import { weekendIndex } from '../lib/calendar';
import { slotAccepts } from '../lib/lineup';
import type { ActiveSlot, Category } from '../lib/types';
import { buildTaste } from '../lib/club';
import type { DiaryEntry } from '../lib/club';
import { slateTaste, studioToClub, tasteHint } from '../lib/clubExtras';
import { Btn, Chip, isFlagged, Poster } from './Atoms';
import { LogDialog } from './club/LogDialog';
import { StarText } from './club/Stars';
import { useDiary } from './club/useDiary';
import { useWatchlist } from './club/useWatchlist';
import { delta, fmtDate, fmtGross, fmtM, fmtShort, screenLabel, slotLabel, activeSlots, currentSquad } from './format';
import type { LeagueState, SlateFilm, SlateView } from './types';

type Status = 'Upcoming' | 'In theaters' | 'Wrapped' | 'IR';
function statusOf(f: SlateFilm, asOf: string | null): Status {
  if (isFlagged(f.movie)) return 'IR';
  if (!f.movie.releaseDate || !asOf) return 'Upcoming';
  const k = weekendIndex(f.movie.releaseDate, asOf);
  return k < 1 ? 'Upcoming' : k > 4 ? 'Wrapped' : 'In theaters';
}
const STATUS_CLS: Record<Status, string> = { Upcoming: 'bg-ink/10 !text-ink', 'In theaters': 'bg-good/15 !text-good', Wrapped: 'bg-ink/5', IR: 'bg-bad/15 !text-bad' };

export function Slate(p: {
  s: LeagueState; slate: SlateView | null; isDemo: boolean; busy: boolean; error: string | null;
  saveLineup: (slots: Record<ActiveSlot, string>, bench: string[]) => void; moveRelease: (movieId: string, restore: boolean) => void;
  discography?: boolean; // pickup league: one list of every film, no screens or bench
}) {
  const [demoMovie, setDemoMovie] = useState('');
  const [logFilm, setLogFilm] = useState<SlateFilm | null>(null);
  const diary = useDiary();
  const watch = useWatchlist();
  const { slate } = p;
  if (!slate) return <p className="card p-8 text-center text-mute">{p.s.draft?.complete ? 'Loading your slate…' : 'Finish the draft to see your slate.'}</p>;
  const films = slate.films;
  const byId = new Map(films.map((f) => [f.movie.id, f]));
  const active = activeSlots().map((sl) => films.find((f) => f.slot === sl)).filter((f): f is SlateFilm => !!f);
  const bench = films.filter((f) => f.slot === 'bench').sort((a, b) => (a.benchOrder ?? 0) - (b.benchOrder ?? 0));
  const slotsNow = Object.fromEntries(activeSlots().map((sl) => [sl, films.find((f) => f.slot === sl)?.movie.id ?? ''])) as Record<string, string>;
  const benchIds = bench.map((b) => b.movie.id);
  const swap = (benchId: string, slot: ActiveSlot) => {
    const slots = { ...slotsNow };
    const nextBench = [...benchIds];
    nextBench[nextBench.indexOf(benchId)] = slots[slot];
    slots[slot] = benchId;
    p.saveLineup(slots, nextBench);
  };
  const flagged = active.filter((f) => isFlagged(f.movie));
  const m = slate.multipliers;
  const emphasisName = slate.emphasis === 'box_heavy' ? 'Box-office heavy' : slate.emphasis === 'critics_choice' ? 'Critics’ choice' : 'Balanced';
  const asOf = slate.asOfWeekend;
  const canEdit = slate.editable && !p.busy;
  const taste = buildTaste(diary.entries);
  const tasteCheck = slateTaste(diary.entries, films.map((f) => ({ movie: f.movie, criticsPct: f.criticsPct })));
  const extras = (f: SlateFilm, asOfW: string | null) => ({
    mine: diary.entries.find((e) => e.key === `studio:${f.movie.id}`), fit: !!tasteHint(f.movie.genres, taste)?.fit,
    watching: watch.has(`studio:${f.movie.id}`), onLog: () => setLogFilm(f), onWatch: () => (watch.has(`studio:${f.movie.id}`) ? watch.remove(`studio:${f.movie.id}`) : watch.add(studioToClub(f.movie))),
    released: statusOf(f, asOfW) === 'In theaters' || statusOf(f, asOfW) === 'Wrapped',
  });

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 lg:grid-cols-2 items-stretch">
      <div className="band band-cream flex flex-col justify-between gap-3">
        <div>
          <p className="text-sm">{p.discography ? 'Every film in your discography scores in its four-weekend window.' : `${activeSlots().length} active screens score each weekend. Bench films step in when an active film is not in its four-weekend window.`}{asOf ? ` Status as of the weekend of ${fmtShort(asOf)}.` : ''}</p>
        </div>
        <p className="text-xs text-mute num">{emphasisName} · box office ×{m.bo} · critics ×{m.cr} · audience ×{m.au}</p>
      </div>

      <div className="band bg-panel border border-line flex flex-col gap-1">
        <p className="eyebrow">Taste check</p>
        {tasteCheck ? (
          <>
            <p className="text-sm"><strong>{tasteCheck.fit} of {tasteCheck.total}</strong> films on your slate match the genres you rate highly in your diary.</p>
            {tasteCheck.myAvgPct !== null && <p className="text-xs text-mute">You rated {tasteCheck.ratedCount} of them, averaging <span className="num">{Math.round(tasteCheck.myAvgPct)}%</span>{tasteCheck.criticsAvgPct !== null && <> against critics at <span className="num">{Math.round(tasteCheck.criticsAvgPct)}%</span></>}.</p>}
          </>
        ) : <p className="text-sm text-mute">Rate 3 films in your Cinema club diary to see how your slate fits your taste. Genre data in the demo pool is partial, so matches are approximate.</p>}
      </div>
      </div>

      {p.error && <p role="alert" className="rounded-lg border border-bad/40 bg-bad/10 px-4 py-2 text-bad">{p.error}</p>}

      {p.discography ? (
        <section aria-label="Your discography" className="band band-curtain sm:p-7">
          <h3 className="hd text-5xl mb-4 flex items-baseline justify-between gap-4">Your discography<span className="num text-base font-normal tracking-normal text-mute">{films.length} films</span></h3>
          <p className="text-sm text-mute mb-4">Every film you own scores on its first four weekends. Tentpoles, the films you drafted, are multiplied. Add and cut films on The pickup.</p>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {[...films].sort((a, b) => (a.movie.releaseDate ?? '9').localeCompare(b.movie.releaseDate ?? '9')).map((f) => (
              <FilmCard key={f.movie.id} f={f} asOf={asOf} mult={m} x={extras(f, asOf)} benchLabel={f.tentpole ? 'Tentpole' : 'Pickup'}>{null}</FilmCard>
            ))}
          </ul>
        </section>
      ) : (<>
      {flagged.length > 0 && (
        <div role="alert" className="rounded-lg border border-bad/40 bg-bad/10 p-3 sm:p-4">
          <p className="font-semibold text-bad">Release change: swap to your bench</p>
          <ul className="mt-1 text-sm flex flex-col gap-1.5">
            {flagged.map((f) => {
              const sub = bench.find((b) => slotAccepts(f.slot as ActiveSlot, b.category, currentSquad()) && !isFlagged(b.movie));
              return (
                <li key={f.movie.id} className="flex flex-wrap items-center gap-2">
                  <span><strong>{f.movie.title}</strong> is flagged {f.movie.releaseStatus.replace(/_/g, ' ')}{f.movie.releaseDate ? ` (now ${fmtDate(f.movie.releaseDate)})` : ''} and scores nothing in the {slotLabel(f.slot)} slot.</span>
                  {canEdit && sub && <Btn small onClick={() => swap(sub.movie.id, f.slot as ActiveSlot)}>Swap in {sub.movie.title}</Btn>}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <section aria-label="Active slate" className="band band-curtain sm:p-7">
        <h3 className="hd text-5xl mb-4 flex items-baseline justify-between gap-4">Now showing<span className="num text-base font-normal tracking-normal text-mute">{active.length} of 6 screens</span></h3>
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {active.map((f) => (
            <FilmCard key={f.movie.id} f={f} asOf={asOf} mult={m} x={extras(f, asOf)}>
              <label className="sr-only" htmlFor={`sw-${f.movie.id}`}>Swap {f.movie.title} with a bench film</label>
              <select id={`sw-${f.movie.id}`} disabled={!canEdit} value="" onChange={(e) => e.target.value && swap(e.target.value, f.slot as ActiveSlot)}
                className="w-full rounded-md border border-line bg-panel2 px-2 py-1 text-xs disabled:opacity-40">
                <option value="">Swap with bench…</option>
                {bench.filter((b) => slotAccepts(f.slot as ActiveSlot, b.category, currentSquad())).map((b) => <option key={b.movie.id} value={b.movie.id}>{b.movie.title}</option>)}
              </select>
            </FilmCard>
          ))}
        </ul>
      </section>

      <section aria-label="Bench" className="band bg-panel/60 border border-line sm:p-7">
        <h3 className="hd text-5xl">The backlot</h3>
        <p className="text-sm text-mute mt-2 mb-4">Bench, in auto-sub order</p>
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {bench.map((f) => (
            <FilmCard key={f.movie.id} f={f} asOf={asOf} mult={m} x={extras(f, asOf)} benchLabel={`${screenLabel('bench', f.benchOrder)} · bench`}>
              <label className="sr-only" htmlFor={`st-${f.movie.id}`}>Start {f.movie.title} in a slot</label>
              <select id={`st-${f.movie.id}`} disabled={!canEdit} value="" onChange={(e) => e.target.value && swap(f.movie.id, e.target.value as ActiveSlot)}
                className="w-full rounded-md border border-line bg-panel2 px-2 py-1 text-xs disabled:opacity-40">
                <option value="">Start in a slot…</option>
                {activeSlots().filter((sl) => slotAccepts(sl, f.category as Category, currentSquad())).map((sl) => <option key={sl} value={sl}>{slotLabel(sl)}{slotsNow[sl] ? ` (replaces ${byId.get(slotsNow[sl])?.movie.title})` : ''}</option>)}
              </select>
            </FilmCard>
          ))}
        </ul>
      </section>
      {!slate.editable && <p className="text-xs text-mute">The season is over, so lineups are closed.</p>}
      </>)}

      {p.isDemo && (
        <details className="card p-3 sm:p-4">
          <summary className="cursor-pointer hd text-2xl">Demo controls: simulate a release delay</summary>
          <p className="text-xs text-mute mt-2 max-w-2xl">Pretend TMDB just moved one of your films three weeks later. The daily release watch flags it Postponed / IR and you swap it to the bench. Restoring puts the original date back.</p>
          <div className="flex flex-wrap items-center gap-2 mt-3">
            <label className="sr-only" htmlFor="dm">Film</label>
            <select id="dm" value={demoMovie} onChange={(e) => setDemoMovie(e.target.value)} className="rounded-md border border-line bg-panel2 px-2 py-1.5 max-w-full">
              <option value="">Choose one of your films</option>
              {films.map((f) => <option key={f.movie.id} value={f.movie.id}>{f.movie.title}</option>)}
            </select>
            <Btn small disabled={!demoMovie || p.busy} onClick={() => p.moveRelease(demoMovie, false)}>Delay 3 weeks</Btn>
            <Btn small disabled={!demoMovie || p.busy} onClick={() => p.moveRelease(demoMovie, true)}>Restore date</Btn>
          </div>
        </details>
      )}
      {logFilm && (() => {
        const movie = studioToClub(logFilm.movie);
        const existing = diary.entries.find((e) => e.key === movie.key);
        return <LogDialog key={movie.key} movie={existing ?? movie} existing={existing} onSave={(d) => { diary.save(existing ?? movie, d); watch.remove(movie.key); }} onRemove={existing ? () => diary.remove(movie.key) : undefined} onClose={() => setLogFilm(null)} />;
      })()}
    </div>
  );
}

function FilmCard({ f, asOf, mult, x, benchLabel, children }: { f: SlateFilm; asOf: string | null; mult: { bo: number; cr: number; au: number }; x: { mine?: DiaryEntry; fit: boolean; watching: boolean; onLog: () => void; onWatch: () => void; released: boolean }; benchLabel?: string; children: React.ReactNode }) {
  const st = statusOf(f, asOf);
  const opening = f.weeks.find((w) => w.k === 1);
  const opened = f.weeks.length > 0;
  return (
    <li className="card card-hover p-4 flex gap-4 min-w-0">
      <Poster title={f.movie.title} posterPath={f.movie.posterPath} year={f.movie.releaseDate?.slice(0, 4)} className="w-[84px] sm:w-24 self-start shadow-lg" />
      <div className="min-w-0 flex-1 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="label clamp1">{benchLabel ?? `${screenLabel(f.slot)}${slotLabel(f.slot) === 'Flex' ? ' · Flex' : ''}`}</span>
          <span className={`rounded-[4px] px-1.5 label whitespace-nowrap ${STATUS_CLS[st]}`}>{st === 'IR' ? 'IR · ' + f.movie.releaseStatus.replace(/_/g, ' ') : st}</span>
        </div>
        <p className="hd text-3xl line-clamp-2">{f.movie.title}</p>
        <p className="flex items-center gap-1.5 text-xs text-mute"><Chip cat={f.category} /><span className="num">{f.movie.releaseDate ? fmtShort(f.movie.releaseDate) : 'TBD'}</span></p>
        {opening ? (
          <p className="flex items-baseline justify-between gap-2"><span className="label">Opening</span><span className="num text-sm"><span className="text-mute">{fmtGross(opening.grossWw)} </span><span className="text-good font-semibold">{delta(opening.points.total)}</span></span></p>
        ) : (
          <p className="flex items-baseline justify-between gap-2"><span className="label">Proj. opening</span><span className="num text-sm font-semibold">{fmtM(f.projOpeningWw)}</span></p>
        )}
        <p className="flex flex-wrap gap-1.5">
          {opened && f.criticsPct !== null ? <span className="num rounded-[4px] bg-ink/5 px-1.5 py-0.5 text-[11px]">Critics {f.criticsPct}% <span className="text-mute">×{mult.cr}</span></span> : <span className="text-[11px] text-mute">Reviews after opening</span>}
          {opened && f.audiencePct !== null && <span className="num rounded-[4px] bg-ink/5 px-1.5 py-0.5 text-[11px]">Audience {f.audiencePct}% <span className="text-mute">×{mult.au}</span></span>}
        </p>
        {opened && <p className="flex items-baseline justify-between"><span className="label">Season points</span><span className="num text-sm font-semibold">{f.totalPoints.toFixed(1)}</span></p>}
        <div className="flex flex-wrap items-center gap-1.5">
          {x.mine && x.mine.rating > 0 && <span className="text-xs">You <StarText rating={x.mine.rating} /></span>}
          {x.released ? <Btn small onClick={x.onLog}>{x.mine ? 'Edit my log' : 'Log it'}</Btn> : <Btn small onClick={x.onWatch}>{x.watching ? 'On watchlist ✓' : 'Want to see'}</Btn>}
          {x.fit && <span className="label !text-gold">Your kind of film</span>}
        </div>
        <div className="mt-auto pt-1">{children}</div>
      </div>
    </li>
  );
}

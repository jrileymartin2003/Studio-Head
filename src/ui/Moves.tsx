'use client';
import { Poster } from './Atoms';
import { useCallback, useEffect, useState } from 'react';
import type { MovesView } from '../server/moves';
import { api, ApiError } from './api';
import { Btn } from './Atoms';
import { fmtShort } from './format';

const input = 'rounded-md border border-line bg-panel2 px-2 py-1.5 text-sm min-w-0 w-full';
const when = (d: string | null) => (d ? fmtShort(d.slice(0, 10)) : 'TBD');
const KIND: Record<string, string> = { swap: 'Swap', late_drop: 'Late drop', claim: 'Claim' };

export function Moves({ leagueId, onChange }: { leagueId: string; onChange: () => void }) {
  const [v, setV] = useState<MovesView | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [swapOut, setSwapOut] = useState(''); const [swapIn, setSwapIn] = useState('');
  const [dropOut, setDropOut] = useState(''); const [dropIn, setDropIn] = useState('');
  const [give, setGive] = useState<Record<string, string>>({});

  const load = useCallback(async () => { try { setV(await api<MovesView>('GET', `/api/leagues/${leagueId}/moves`)); } catch (e) { setErr(e instanceof ApiError ? e.message : String(e)); } }, [leagueId]);
  useEffect(() => { load(); }, [load]);

  const act = async (body: Record<string, string>) => {
    setBusy(true); setErr(null);
    try { setV(await api<MovesView>('POST', `/api/leagues/${leagueId}/moves`, body)); setSwapOut(''); setSwapIn(''); setDropOut(''); setDropIn(''); onChange(); }
    catch (e) { setErr(e instanceof ApiError ? e.message : String(e)); }
    setBusy(false);
  };
  if (!v) return err ? <p role="alert" className="text-bad">{err}</p> : null;

  const swappable = v.mine.filter((m) => m.canSwap);
  const droppable = v.mine.filter((m) => m.canLateDrop);
  const freeNow = v.free.filter((f) => f.canSwap);
  const left = { swaps: Math.max(0, v.rules.swapsPerWeek - v.used.swapsThisWeek), pickups: Math.max(0, v.rules.pickupsPerSeason - v.used.pickups), drops: Math.max(0, v.rules.lateDropsPerSeason - v.used.lateDrops) };

  return (
    <section className="card p-3 sm:p-4 grid gap-4" aria-labelledby="mv">
      <div>
        <h3 id="mv" className="hd text-3xl">Roster moves</h3>
        <p className="text-sm text-mute">Your roster stays at {v.mine.length} films, so every move is one-for-one. This week: {left.swaps} swap{left.swaps === 1 ? '' : 's'} left. Season: {left.pickups} pickup{left.pickups === 1 ? '' : 's'} and {left.drops} late drop{left.drops === 1 ? '' : 's'} left. Points follow the film you own, so a film you give up takes its points with it.</p>
      </div>
      {err && <p role="alert" className="rounded-lg border border-bad/40 bg-bad/10 px-3 py-2 text-sm text-bad">{err}</p>}

      <div className="grid gap-4 md:grid-cols-2">
        <div className="grid gap-2 content-start">
          <h4 className="font-semibold">Swap</h4>
          <p className="text-xs text-mute">Trade a film that has not opened for a free film that has not opened. Closes the Monday of the film’s release week.</p>
          <select aria-label="Film to give up" className={input} value={swapOut} onChange={(e) => setSwapOut(e.target.value)}>
            <option value="">Give up…</option>{swappable.map((m) => <option key={m.movieId} value={m.movieId}>{m.title} · {m.category} · opens {when(m.releaseDate)}</option>)}
          </select>
          <select aria-label="Free film to take" className={input} value={swapIn} onChange={(e) => setSwapIn(e.target.value)}>
            <option value="">Take…</option>{freeNow.map((m) => <option key={m.movieId} value={m.movieId}>{m.title} · {m.category} · opens {when(m.releaseDate)}</option>)}
          </select>
          <Btn small kind="gold" disabled={busy || !swapOut || !swapIn} onClick={() => act({ action: 'swap', out: swapOut, in: swapIn })}>Swap</Btn>
        </div>

        <div className="grid gap-2 content-start">
          <h4 className="font-semibold">Late drop</h4>
          <p className="text-xs text-mute">{v.rules.lateDropsPerSeason === 0 ? 'Late drops are turned off in this league.' : 'From a film’s Friday release until Sunday ends, drop it for a free unreleased film. It goes on the claim list.'}</p>
          <select aria-label="Film to late-drop" className={input} value={dropOut} disabled={!droppable.length} onChange={(e) => setDropOut(e.target.value)}>
            <option value="">{droppable.length ? 'Drop…' : 'No film of yours is in its window'}</option>{droppable.map((m) => <option key={m.movieId} value={m.movieId}>{m.title} · {m.category}</option>)}
          </select>
          <select aria-label="Free film to take after a late drop" className={input} value={dropIn} disabled={!droppable.length} onChange={(e) => setDropIn(e.target.value)}>
            <option value="">Take…</option>{freeNow.map((m) => <option key={m.movieId} value={m.movieId}>{m.title} · {m.category} · opens {when(m.releaseDate)}</option>)}
          </select>
          <Btn small disabled={busy || !dropOut || !dropIn || v.rules.lateDropsPerSeason === 0} onClick={() => act({ action: 'late_drop', out: dropOut, in: dropIn })}>Late drop</Btn>
        </div>
      </div>

      <div className="grid gap-2">
        <h4 className="font-semibold">Claim list</h4>
        {v.listed.length === 0 && <p className="text-sm text-mute">Nothing listed. Films appear here when a manager late-drops them.</p>}
        {v.listed.map((l) => (
          <div key={l.movieId} className="rounded-lg border border-line bg-panel2 p-3 grid gap-2 sm:grid-cols-[1fr_auto] sm:items-center">
            <div className="min-w-0 flex items-start gap-3"><Poster title={l.title} posterPath={l.posterPath} year={l.releaseDate?.slice(0, 4)} className="w-10" /><div className="min-w-0"><p className="font-medium clamp1">{l.title} <span className="label">· {l.category}</span></p><p className="text-xs text-mute">Dropped by {l.dropper}. Claims resolve at Monday’s scoring run. If several studios claim it, the one with the fewest points gets it.</p></div></div>
            {l.myClaim ? <span className="label !text-gold">Your claim is in</span> : (
              <div className="flex flex-wrap gap-2">
                <select aria-label={`Film to give up for ${l.title}`} className={`${input} sm:w-56`} value={give[l.movieId] ?? ''} onChange={(e) => setGive({ ...give, [l.movieId]: e.target.value })}>
                  <option value="">Give up…</option>{swappable.map((m) => <option key={m.movieId} value={m.movieId}>{m.title}</option>)}
                </select>
                <Btn small kind="gold" disabled={busy || !give[l.movieId]} onClick={() => act({ action: 'claim', film: l.movieId, give: give[l.movieId] })}>Claim</Btn>
              </div>
            )}
          </div>
        ))}
      </div>

      {v.history.length > 0 && (
        <div>
          <h4 className="font-semibold mb-1">Recent moves</h4>
          <ul className="text-sm divide-y divide-line">
            {v.history.map((h) => <li key={h.id} className="py-1.5 flex flex-wrap gap-x-2"><span className="font-medium">{h.team}</span><span className="text-mute">{KIND[h.kind]}: {h.out}{h.in ? ` → ${h.in}` : ''}</span><span className="label ml-auto">{h.status}</span></li>)}
          </ul>
        </div>
      )}
    </section>
  );
}

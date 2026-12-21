'use client';
import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import { Poster } from './Atoms';
import { f1, fmtShort } from './format';
import type { StudioDiscography as View } from './types';

/** Any studio's discography, opened from the league page: tentpoles, pickups and what they paid, cuts, and points so far. */
export function StudioDiscography({ leagueId, teamId, onClose }: { leagueId: string; teamId: string; onClose: () => void }) {
  const [v, setV] = useState<View | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    let live = true;
    setV(null); setErr(null);
    api<View>('GET', `/api/leagues/${leagueId}/studios/${teamId}`).then((x) => live && setV(x)).catch((e) => live && setErr(e instanceof Error ? e.message : String(e)));
    return () => { live = false; };
  }, [leagueId, teamId]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close.current();
    window.addEventListener('keydown', onKey);
    ref.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const live = v?.films.filter((f) => !f.cut) ?? [];
  const total = live.reduce((a, f) => a + f.points, 0);
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="sd-h" className="card w-full sm:max-w-3xl max-h-[88vh] overflow-y-auto p-4 sm:p-6 outline-none">
        <div className="flex items-start justify-between gap-3 mb-1">
          <div className="min-w-0">
            <p className="label">Discography{v?.mine ? ' · you' : ''}</p>
            <h2 id="sd-h" className="titlecard text-[30px] sm:text-[36px] leading-tight clamp1">{v?.teamName ?? '…'}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="size-9 shrink-0 border border-line text-lg">×</button>
        </div>
        {err && <p className="text-ember text-sm">{err}</p>}
        {!v && !err && <p className="text-mute text-sm py-6">Pulling the reels…</p>}
        {v && (
          <>
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-line border border-line my-4 text-sm">
              {[
                ['Films', String(live.length)],
                ['Points from films', f1(total)],
                ['Budget left', `$${v.budget.left}M of $${v.budget.total}M`],
                ['Cuts used', `${v.cuts.used} of ${v.cuts.allowed}`],
              ].map(([k, val]) => (
                <div key={k} className="bg-panel px-3 py-2"><dt className="label !text-[10px]">{k}</dt><dd className="num text-base">{val}</dd></div>
              ))}
            </dl>
            {v.films.length === 0 ? <p className="text-mute text-sm">No films yet.</p> : (
              <ul className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {v.films.map((f) => (
                  <li key={f.movieId + (f.cut ? '-cut' : '')} className={`flex flex-col gap-1 ${f.cut ? 'opacity-55' : ''}`}>
                    <div className="relative">
                      <Poster title={f.title} posterPath={f.posterPath} year={f.releaseDate?.slice(0, 4)} className="w-full" />
                      {f.cut && <span aria-hidden="true" className="absolute inset-0 grid place-items-center"><span className="marker text-[24px] text-ember -rotate-12 border-2 border-ember px-2">cut</span></span>}
                    </div>
                    <span className={`label !text-[10px] ${f.origin === 'drafted' ? '!text-gold' : ''}`}>
                      {f.cut ? 'Cut' : f.origin === 'drafted' ? `Tentpole · ${v.tentpoleMultiplier}×` : f.bid === 0 ? `Wk ${(f.pickupWeek ?? 0) + 1} · free add` : `Wk ${(f.pickupWeek ?? 0) + 1} · $${f.bid}M`}
                    </span>
                    <span className={`font-display font-semibold text-[15px] leading-tight ${f.cut ? 'line-through' : ''}`}>{f.title}</span>
                    <span className="text-[11px] text-mute">{f.category} · {f.releaseDate ? `${f.weeksScored ? 'Opened' : 'Opens'} ${fmtShort(f.releaseDate)}` : 'Date TBC'}</span>
                    {!f.cut && <span className="num text-sm text-gold">{f.weeksScored ? `${f1(f.points)} pts · ${f.weeksScored} wk${f.weeksScored === 1 ? '' : 's'}` : 'Not scored yet'}</span>}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </div>
  );
}

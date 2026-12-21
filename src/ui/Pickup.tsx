'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, ApiError } from './api';
import { Btn, Chip, Poster } from './Atoms';
import { fmtDate, fmtM, fmtShort } from './format';
import type { DiscographyFilm, PickupFilm, PickupView } from './types';

const MAX = 3;
const msg = (e: unknown) => (e instanceof ApiError || e instanceof Error ? e.message : 'something went wrong');
/** "Thu Dec 24, 6:00 PM" in the viewer's own time zone. */
const when = (iso: string) => new Date(iso).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
function until(iso: string, now = Date.now()) {
  const ms = Date.parse(iso) - now;
  if (ms <= 0) return 'now';
  const h = Math.floor(ms / 3_600_000), d = Math.floor(h / 24);
  return d >= 1 ? `${d} day${d === 1 ? '' : 's'}, ${h % 24} hour${h % 24 === 1 ? '' : 's'}` : `${h} hour${h === 1 ? '' : 's'}, ${Math.floor((ms % 3_600_000) / 60_000)} min`;
}

/**
 * The Pickup: each week every studio bids blind on one film opening soon. Highest bid wins; ties go to the studio lower in the table.
 * Films stay in your discography all season. Cuts drop a film before it opens.
 */
export function Pickup({ leagueId, refreshKey, onChange }: { leagueId: string; refreshKey: number; onChange: () => void }) {
  const [v, setV] = useState<PickupView | null>(null);
  const [sheet, setSheet] = useState<Array<{ movieId: string; amount: number }>>([]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const take = useCallback((next: PickupView) => {
    setV(next);
    setSheet(next.myBids.map((b) => ({ movieId: b.movieId, amount: b.amount })));
    setDirty(false);
  }, []);
  const load = useCallback(async () => { try { take(await api<PickupView>('GET', `/api/leagues/${leagueId}/pickup`)); } catch (e) { setErr(msg(e)); } }, [leagueId, take]);
  useEffect(() => { load(); }, [load, refreshKey]);
  const act = async (body: Record<string, unknown>) => {
    setBusy(true); setErr(null);
    try { take(await api<PickupView>('POST', `/api/leagues/${leagueId}/pickup`, body)); onChange(); } catch (e) { setErr(msg(e)); } finally { setBusy(false); }
  };

  const byId = useMemo(() => new Map((v?.wire ?? []).map((f) => [f.movieId, f])), [v]);
  if (!v) return <p className="card p-8 text-center text-mute">{err ?? 'Opening the wire…'}</p>;
  const left = v.budget?.left ?? 0;
  const total = sheet.reduce((a, b) => a + b.amount, 0);
  const over = total > left;
  const sealed = !dirty && v.myBids.length > 0;
  const toggle = (f: PickupFilm) => {
    setDirty(true);
    setSheet((s) => (s.some((b) => b.movieId === f.movieId) ? s.filter((b) => b.movieId !== f.movieId) : s.length >= MAX ? s : [...s, { movieId: f.movieId, amount: 1 }]));
  };
  const setAmount = (id: string, amount: number) => { setDirty(true); setSheet((s) => s.map((b) => (b.movieId === id ? { ...b, amount: Math.max(0, Math.min(left, Math.round(amount) || 0)) } : b))); };
  const move = (i: number, d: -1 | 1) => { setDirty(true); setSheet((s) => { const n = [...s]; const j = i + d; if (j < 0 || j >= n.length) return s; [n[i], n[j]] = [n[j], n[i]]; return n; }); };
  const opens = (f: PickupFilm) => (f.releaseDate ? fmtDate(f.releaseDate) : 'Date TBC');

  return (
    <div className="flex flex-col gap-6">
      {err && <p role="alert" className="border border-bad/40 bg-bad/10 px-4 py-2 text-bad text-sm">{err}</p>}

      <section className="grid gap-4 md:grid-cols-[minmax(0,1fr)_320px]" aria-label="This week">
        <div className="card p-5 flex flex-col gap-3 justify-center">
          {v.week ? (
            <>
              <p className="label">Week {v.week.number} of {v.totalWeeks} · weekend of {fmtShort(v.week.weekendStart)}</p>
              <p className="font-display font-semibold text-[28px] leading-tight">One film a week. Bid blind. The highest bid takes it.</p>
              <p className="text-sm text-mute">Films opening in the next {v.rules.windowWeekends} weekend{v.rules.windowWeekends === 1 ? '' : 's'} that nobody owns are on the wire. Rank up to {MAX}; if you lose your first choice, the next is tried. Ties go to the studio lower in the table.</p>
            </>
          ) : (
            <p className="font-display font-semibold text-[26px] leading-tight">{v.seasonStatus === 'complete' ? 'The season is over. The wire is closed.' : 'Bidding opens once the draft is done.'}</p>
          )}
        </div>
        <div className="flex flex-col gap-3">
          {v.week && (
            <div className="border-2 border-[#b8322a] px-4 py-3 -rotate-1">
              <p className="label !text-[#e0705f]">Bids lock</p>
              <p className="font-display font-semibold text-[30px] leading-tight">{when(v.week.locksAt)}</p>
              <p className="text-xs text-mute">{until(v.week.locksAt)} from now</p>
            </div>
          )}
          {v.budget && (
            <div>
              <div className="flex justify-between label"><span>Studio budget</span><span className="!text-ink">${left}M of ${v.budget.total}M left</span></div>
              <div className="h-1.5 bg-ink/10 mt-2"><div className="h-full bg-gold" style={{ width: `${Math.max(0, (left / v.budget.total) * 100)}%` }} /></div>
              <p className="text-xs text-mute mt-2">{v.cuts.used} of {v.cuts.allowed} cuts used · pickup streak {v.streak} week{v.streak === 1 ? '' : 's'}{v.streak >= v.rules.bonus.streakAfter ? ' · streak bonus live' : ` · ${v.rules.bonus.streakAfter} in a row earns +${v.rules.bonus.streak} a week`}</p>
            </div>
          )}
        </div>
      </section>

      {v.freeAdd && v.freeAdd.films.length > 0 && (
        <section className="card p-5" aria-labelledby="free-h">
          <h2 id="free-h" className="titlecard text-[26px]">Free add · week {v.freeAdd.weekNumber}</h2>
          <p className="text-sm text-mute mt-1">You won nothing at the lock, so you may take one unclaimed film for $0 until {when(v.freeAdd.closesAt)}.</p>
          <ul className="mt-3 flex flex-wrap gap-3">
            {v.freeAdd.films.map((f) => (
              <li key={f.movieId} className="flex items-center gap-3 border border-line px-3 py-2">
                <Poster title={f.title} posterPath={f.posterPath} className="w-9" />
                <span className="min-w-0"><span className="font-display font-semibold block leading-tight">{f.title}</span><span className="text-xs text-mute">{opens(f)}</span></span>
                <Btn small disabled={busy} onClick={() => act({ action: 'free_add', movieId: f.movieId })}>Add for $0</Btn>
              </li>
            ))}
          </ul>
        </section>
      )}

      {v.week && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] items-start">
          <section aria-labelledby="wire-h" className="flex flex-col gap-3 min-w-0">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="wire-h" className="titlecard text-[34px]">On the wire</h2>
              <p className="label">{v.wire.length} film{v.wire.length === 1 ? '' : 's'} · click to bid</p>
            </div>
            {v.wire.length === 0 ? <p className="card p-6 text-mute text-center">Nothing unowned opens in the window this week. Check back after the weekend.</p> : (
              <ul className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-6 bg-[#050505] p-4 pt-6" style={{ background: 'repeating-linear-gradient(90deg, #0a0b09 0 10px, transparent 10px 22px) 0 6px / 100% 8px repeat-x, #050505' }}>
                {v.wire.map((f) => {
                  const rank = sheet.findIndex((b) => b.movieId === f.movieId) + 1;
                  return (
                    <li key={f.movieId} className="relative">
                      <button type="button" onClick={() => toggle(f)} aria-pressed={rank > 0} disabled={!rank && sheet.length >= MAX}
                        className={`group w-full text-left disabled:cursor-not-allowed ${rank ? '' : 'disabled:opacity-50'}`}>
                        <div className={`transition-[filter] duration-300 ${rank ? '' : 'grayscale-[.55] brightness-[.8] group-hover:grayscale-0 group-hover:brightness-100'}`}><Poster title={f.title} posterPath={f.posterPath} year={f.releaseDate?.slice(0, 4)} className="w-full" /></div>
                        <span className="block mt-2 font-display font-semibold leading-tight">{f.title}</span>
                        <span className="block text-[11px] text-mute">{opens(f)} · proj {fmtM(f.projOpeningWw)}</span>
                        <span className="block mt-1"><Chip cat={f.category} /></span>
                      </button>
                      {rank > 0 && <>
                        <span aria-hidden="true" className="absolute -inset-x-2 -top-3 bottom-16 border-[3px] border-[#b8322a] -rotate-2 pointer-events-none" style={{ borderRadius: '48% 52% 46% 54% / 55% 45% 55% 45%' }} />
                        <span aria-hidden="true" className="marker absolute -right-1 -top-5 text-[18px] text-ember rotate-6">bid #{rank}</span>
                      </>}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section aria-labelledby="sheet-h" className="band-cream relative py-6 pr-5 pl-[66px] rotate-[.4deg] shadow-[0_30px_60px_-30px_#000] lg:sticky lg:top-24">
            <span aria-hidden="true" className="absolute -top-[18px] right-12 w-[18px] h-[52px] border-[3px] border-[#9b9a92] border-b-transparent rounded-[10px] rotate-[4deg]" />
            <h2 id="sheet-h" className="marker text-[24px] text-[#5a1a12]">your bid sheet</h2>
            <p className="text-xs mt-1 mb-3">Up to {MAX} films, best first. Whole millions. You pay only if you win.</p>
            {sheet.length === 0 && <p className="text-sm text-mute py-4">Circle a film on the wire to start.</p>}
            <ol className="flex flex-col">
              {sheet.map((b, i) => {
                const f = byId.get(b.movieId);
                return (
                  <li key={b.movieId} className="py-2.5 border-b border-dashed border-[#8d8670] flex flex-wrap items-center gap-x-2 gap-y-1.5">
                    <span className="marker text-[20px] text-[#8a2c22] w-5">{i + 1}</span>
                    <span className="flex-1 min-w-[140px] font-display font-semibold leading-tight">{f?.title ?? 'Film'}</span>
                    <span className="flex items-center gap-1 ml-auto">
                      <button type="button" aria-label={`Move ${f?.title} up`} disabled={i === 0} onClick={() => move(i, -1)} className="size-8 border border-[#1d1b16]/40 disabled:opacity-30">↑</button>
                      <button type="button" aria-label={`Move ${f?.title} down`} disabled={i === sheet.length - 1} onClick={() => move(i, 1)} className="size-8 border border-[#1d1b16]/40 disabled:opacity-30">↓</button>
                      <button type="button" aria-label={`Lower bid on ${f?.title}`} onClick={() => setAmount(b.movieId, b.amount - 1)} className="size-9 border border-[#1d1b16]">−</button>
                      <label className="sr-only" htmlFor={`bid-${b.movieId}`}>Bid on {f?.title} in $M</label>
                      <span className="flex items-center">$<input id={`bid-${b.movieId}`} type="number" min={0} max={left} step={1} value={b.amount} onChange={(e) => setAmount(b.movieId, Number(e.target.value))} className="w-12 bg-transparent text-center num font-semibold border-b border-[#1d1b16]" />M</span>
                      <button type="button" aria-label={`Raise bid on ${f?.title}`} onClick={() => setAmount(b.movieId, b.amount + 1)} className="size-9 border border-[#1d1b16]">+</button>
                    </span>
                  </li>
                );
              })}
            </ol>
            <p className={`text-xs mt-3 ${over ? 'text-[#a3241c] font-semibold' : ''}`}>Total ${total}M of ${left}M left{over ? ': lower a bid' : ''}</p>
            <button type="button" disabled={busy || over || (!dirty && sheet.length === v.myBids.length)} onClick={() => act({ action: 'bid', bids: sheet })}
              className={`press mt-3 w-full py-3.5 text-[12px] uppercase tracking-[.3em] disabled:opacity-60 ${sealed ? 'bg-[#2f5a52] text-[#f4eedc]' : 'bg-[#1d1b16] text-[#e6e1d1]'}`}>
              {sealed ? 'Bids sealed ✓' : sheet.length === 0 && v.myBids.length ? 'Withdraw my bids' : 'Seal my bids'}
            </button>
            {sealed && <p className="text-xs mt-2">You can change them until the lock.</p>}
          </section>
        </div>
      )}

      {v.lastWeek && (
        <section aria-labelledby="last-h" className="flex flex-col gap-3">
          <h2 id="last-h" className="titlecard text-[28px]">Week {v.lastWeek.number} · every bid</h2>
          <div className="scroll-x">
            <table className="w-full min-w-[520px] text-sm" style={{ background: 'linear-gradient(#efe9d8 0 30px, #b8322a 30px 32px, #efe9d8 32px)', color: '#1d1b16' }}>
              <thead><tr className="text-left label !text-[#57513f]"><th className="px-3 py-2">Film</th><th className="px-3 py-2">Studio</th><th className="px-3 py-2">Choice</th><th className="px-3 py-2 text-right">Bid</th><th className="px-3 py-2">Result</th></tr></thead>
              <tbody>
                {v.lastWeek.bids.map((b, i) => (
                  <tr key={i} className={`border-t border-[#c8bdad] ${b.mine ? 'font-semibold' : ''}`}>
                    <td className="px-3 py-2 font-display text-[16px]">{b.title}</td><td className="px-3 py-2">{b.team}{b.mine ? ' (you)' : ''}</td><td className="px-3 py-2 num">#{b.rank}</td>
                    <td className="px-3 py-2 num text-right">${b.amount}M</td><td className={`px-3 py-2 ${b.won ? 'text-[#2f6b3c]' : 'text-[#57513f]'}`}>{b.won ? 'Won' : 'Lost'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <Discography films={v.discography} rules={v.rules} cuts={v.cuts} busy={busy} onCut={(f) => {
        const refund = f.origin === 'drafted' ? 'Tentpoles refund nothing, but you may win a second pickup this week.' : `Half your bid comes back: $${Math.round((f.bid ?? 0) * 50) / 100}M.`;
        if (window.confirm(`Cut ${f.title}? ${refund} It goes back on the wire. ${v.cuts.allowed - v.cuts.used - 1} cut${v.cuts.allowed - v.cuts.used - 1 === 1 ? '' : 's'} left after this.`)) act({ action: 'cut', movieId: f.movieId });
      }} />
    </div>
  );
}

function Discography({ films, rules, cuts, busy, onCut }: { films: DiscographyFilm[]; rules: PickupView['rules']; cuts: PickupView['cuts']; busy: boolean; onCut: (f: DiscographyFilm) => void }) {
  const drafted = films.filter((f) => f.origin === 'drafted' && !f.cut).length;
  const picked = films.filter((f) => f.origin === 'pickup' && !f.cut).length;
  return (
    <section aria-labelledby="disc-h" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="disc-h" className="titlecard text-[34px]">Your discography</h2>
        <p className="label">{drafted} drafted · {picked} picked up · {cuts.used}/{cuts.allowed} cuts</p>
      </div>
      <p className="text-sm text-mute">Every film scores on its first four weekends. Tentpoles count {rules.tentpoleMultiplier}×. A film can be cut until its opening weekend locks.</p>
      <ul className="flex gap-3 overflow-x-auto py-6 px-3" style={{ background: 'repeating-linear-gradient(90deg, #050505 0 12px, transparent 12px 26px) 0 7px / 100% 8px repeat-x, repeating-linear-gradient(90deg, #050505 0 12px, transparent 12px 26px) 0 calc(100% - 7px) / 100% 8px repeat-x, #1a1b16' }}>
        {films.map((f) => (
          <li key={f.movieId + (f.cut ? '-cut' : '')} className={`w-[132px] shrink-0 flex flex-col gap-1.5 ${f.cut ? 'opacity-55' : ''}`}>
            <div className="relative">
              <Poster title={f.title} posterPath={f.posterPath} year={f.releaseDate?.slice(0, 4)} className="w-full" />
              {f.cut && <span aria-hidden="true" className="absolute inset-0 grid place-items-center"><span className="marker text-[26px] text-ember -rotate-12 border-2 border-ember px-2">cut</span></span>}
            </div>
            <span className={`label !text-[10px] ${f.origin === 'drafted' ? '!text-gold' : ''}`}>{f.origin === 'drafted' ? `Tentpole · ${rules.tentpoleMultiplier}×` : f.bid === 0 ? `Wk ${(f.pickupWeek ?? 0) + 1} · free add` : `Wk ${(f.pickupWeek ?? 0) + 1} · $${f.bid}M`}</span>
            <span className={`font-display font-semibold text-[14px] leading-tight ${f.cut ? 'line-through' : ''}`}>{f.title}</span>
            <span className="text-[11px] text-mute">{f.releaseDate ? `Opens ${fmtShort(f.releaseDate)}` : 'Date TBC'}</span>
            {f.canCut && <button type="button" disabled={busy} onClick={() => onCut(f)} className="self-start text-[11px] uppercase tracking-[.2em] text-mute hover:text-ember underline underline-offset-2">Cut</button>}
          </li>
        ))}
      </ul>
    </section>
  );
}

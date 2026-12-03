'use client';
import { TIERS, boxOfficePoints } from '../lib/season';
import type { ScoringWeights } from '../lib/types';
import { Btn } from './Atoms';

const M = 1_000_000;
const ROWS = ['90 or higher', '75 to 89', '60 to 74', '40 to 59', 'Under 40'];
const n = (v: string, fallback = 0) => (v === '' || Number.isNaN(Number(v)) ? fallback : Number(v));
const field = 'rounded-md border border-line bg-panel2 px-2 py-1.5 w-full num disabled:opacity-50';
const money = (x: number) => (x >= 1000 * M ? `$${x / (1000 * M)}B` : `$${x / M}M`);

/** Commissioner's scoring editor: box office, projection tiers and review points. Locked once a weekend has been scored. */
export function Weights({ w, set, disabled, windowWeekends, setWindow, reset, preset }: {
  w: ScoringWeights; set: (w: ScoringWeights) => void; disabled: boolean; windowWeekends: number; setWindow: (n: number) => void; reset: () => void; preset: string;
}) {
  const tier = (k: keyof ScoringWeights['tiers'], v: number) => set({ ...w, tiers: { ...w.tiers, [k]: v } });
  const row = (who: 'critics' | 'audience', i: number, v: number) => set({ ...w, [who]: w[who].map((x, j) => (j === i ? v : x)) as ScoringWeights['critics'] });
  return (
    <section className="card p-3 sm:p-4 flex flex-col gap-5" aria-labelledby="wt">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="max-w-2xl">
          <h3 id="wt" className="font-display font-semibold text-xl">Scoring weights</h3>
          <p className="text-sm text-mute">{disabled ? 'A weekend has been scored, so the points are locked for this season.' : `Every number below is yours to change. Picking a scoring mode above fills in its numbers (${preset}); edit anything after that to make the league your own.`}</p>
        </div>
        <Btn small disabled={disabled} onClick={reset}>Reset to {preset}</Btn>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex flex-col gap-1.5 text-sm"><span className="label">Box office method</span>
          <select disabled={disabled} value={w.boMethod} onChange={(e) => set({ ...w, boMethod: e.target.value === 'linear' ? 'linear' : 'curve' })} className={field}>
            <option value="curve">Diminishing (square root)</option><option value="linear">Straight (same per $10M)</option>
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm"><span className="label">{w.boMethod === 'linear' ? 'Points per $10M' : 'Curve strength'}</span>
          <input className={field} type="number" min={0} max={100} step={0.5} disabled={disabled} value={w.boPoints} onChange={(e) => set({ ...w, boPoints: n(e.target.value) })} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm"><span className="label">Cap per film (0 = none)</span>
          <input className={field} type="number" min={0} max={1000} step={5} disabled={disabled} value={w.boCap} onChange={(e) => set({ ...w, boCap: n(e.target.value) })} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm"><span className="label">Weekend #1 bonus</span>
          <input className={field} type="number" min={0} max={100} step={1} disabled={disabled} value={w.weekendWin} onChange={(e) => set({ ...w, weekendWin: n(e.target.value) })} />
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,200px)_1fr] items-end">
        <label className="flex flex-col gap-1.5 text-sm"><span className="label">Weekends counted</span>
          <input className={field} type="number" min={1} max={8} step={1} disabled={disabled} value={windowWeekends} onChange={(e) => setWindow(Math.round(n(e.target.value, 4)))} />
        </label>
        <p className="text-xs text-mute num">Box office points for a film’s gross over those weekends: {[40 * M, 100 * M, 250 * M, 500 * M, 1000 * M].map((g) => `${money(g)} → ${boxOfficePoints(g, w)}`).join(' · ')}.
          {w.boMethod === 'curve' ? ' The curve gives big films more points but with diminishing returns.' : ' Straight: every $10M earns the same, so blockbusters count for a lot.'}</p>
      </div>

      <div>
        <p className="label mb-1.5">Projection tiers (opening weekend against the film’s own projection)</p>
        <div className="grid gap-2 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
          {TIERS.map((t) => (
            <label key={t.key} className="flex flex-col gap-1 text-sm"><span className="text-xs text-mute">{t.label}</span>
              <input aria-label={`${t.label} tier points`} className={field} type="number" min={-200} max={200} step={1} disabled={disabled} value={w.tiers[t.key]} onChange={(e) => tier(t.key, n(e.target.value))} /></label>
          ))}
        </div>
      </div>

      <div>
        <p className="label mb-1.5">Review points</p>
        <div className="grid grid-cols-[minmax(0,1fr)_96px_96px] gap-2 items-center text-sm max-w-md">
          <span className="text-xs text-mute">Score</span><span className="text-xs text-mute">Critics</span><span className="text-xs text-mute">Audience</span>
          {ROWS.map((r, i) => (
            <div key={r} className="contents">
              <span>{r}</span>
              <input aria-label={`Critics points, score ${r}`} className={field} type="number" min={-100} max={100} step={0.5} disabled={disabled} value={w.critics[i]} onChange={(e) => row('critics', i, n(e.target.value))} />
              <input aria-label={`Audience points, score ${r}`} className={field} type="number" min={-100} max={100} step={0.5} disabled={disabled} value={w.audience[i]} onChange={(e) => row('audience', i, n(e.target.value))} />
            </div>
          ))}
        </div>
        <p className="text-xs text-mute mt-2 max-w-2xl">A low critic score can mislead (plenty of cult favorites). Set the bottom rows to 0 so a bad score never hurts, or set the whole Critics column to 0 to ignore critics and score on audience alone.</p>
      </div>

      <div>
        <p className="label mb-1.5">Award bonuses (points added to the winning studio at season end; 0 makes it a trophy only)</p>
        <div className="grid gap-2 grid-cols-2 sm:grid-cols-4">
          {([['crown', 'Genre Crown (per genre)'], ['eye', 'Eye for Talent'], ['sleeper', 'Sleeper of the Year'], ['pickup', 'Best Pickup']] as const).map(([k, label]) => (
            <label key={k} className="flex flex-col gap-1 text-sm"><span className="text-xs text-mute">{label}</span>
              <input aria-label={`${label} bonus`} className={field} type="number" min={0} max={100} step={1} disabled={disabled} value={w.awards[k]} onChange={(e) => set({ ...w, awards: { ...w.awards, [k]: n(e.target.value) } })} /></label>
          ))}
        </div>
      </div>
    </section>
  );
}

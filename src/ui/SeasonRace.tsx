'use client';
import { useState } from 'react';
import type { RaceFilm, RaceView } from '../server/seasonBoard';
import { Poster } from './Atoms';
import { CountUp } from './motion/CountUp';
import { f1, fmtGross } from './format';

const MODE: Record<string, string> = { balanced: 'Balanced', box_heavy: 'Box-office heavy', critics_choice: 'Critics heavy' };
const TIER_CLS: Record<string, string> = {
  bust: 'bg-bad/20 text-bad', miss: 'bg-bad/10 text-bad', on_target: 'bg-white/10 text-mute', beat: 'bg-good/15 text-good', smash: 'bg-good/25 text-good', breakout: 'bg-gold/25 text-gold',
};
const sign = (n: number) => (n > 0 ? `+${f1(n)}` : f1(n));

function Film({ f }: { f: RaceFilm }) {
  const s = f.score;
  return (
    <li className="flex items-center gap-2.5 min-w-0 py-2 border-t border-line first:border-0">
      <Poster title={f.title} posterPath={f.posterPath} year={f.releaseDate?.slice(0, 4)} className="w-8" />
      <div className="min-w-0 flex-1">
        <p className="font-medium clamp1">{f.title}{f.bench && <span className="label"> · bench</span>}</p>
        <p className="text-xs text-mute">
          {s ? <>Opened {fmtGross(f.opening)} vs {fmtGross(f.bar)} projected · {f.weekends} of 4 weekends · {fmtGross(f.windowGross)} total</> : f.explain}
        </p>
        {s && <p className="text-[11px] text-mute num mt-0.5">{f1(s.base)} base{s.weekendBonus ? ` · +${s.weekendBonus} #1 weekend` : ''}{s.critics ? ` · ${sign(s.critics)} critics` : ''}{s.audience ? ` · ${sign(s.audience)} audience` : ''}</p>}
      </div>
      {s?.tier && <span className={`px-2 py-0.5 rounded text-[11px] font-semibold whitespace-nowrap ${TIER_CLS[s.tier.key]}`} title={`${Math.round((s.ratio ?? 0) * 100)}% of projection`}>{s.tier.label} {sign(s.tierPoints)}</span>}
      <span className="num text-lg font-semibold text-gold w-14 text-right">{s ? f1(s.total) : '—'}</span>
    </li>
  );
}

export function SeasonRace({ v, meId }: { v: RaceView | null; meId: string | null }) {
  const [open, setOpen] = useState<string | null>(null);
  const teams = v?.teams ?? [];
  return (
    <section className="card awning-top pt-5 p-3 sm:p-4 sm:pt-5" aria-label="Season race">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
        <h2 className="hd text-3xl">The season race</h2>
        <p className="text-xs text-mute">{MODE[v?.mode ?? 'balanced']} · {v?.weekendsScored ? `${v.weekendsScored} weekend${v.weekendsScored === 1 ? '' : 's'} scored` : 'No weekends scored yet'}</p>
      </div>
      <p className="text-sm text-mute mb-3">Every film is judged against its own projection, so a small film that beats its bar can outscore a giant that misses. One total per studio.</p>
      <ol className="grid gap-2">
        {teams.map((t) => {
          const isOpen = open === t.teamId;
          return (
            <li key={t.teamId} className={`rounded-lg border border-line ${t.teamId === meId ? 'bg-gold/[.06]' : 'bg-panel2'}`}>
              <button type="button" className="w-full flex items-center gap-3 px-3 py-3 text-left" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : t.teamId)}>
                <span className="num font-semibold text-gold w-6">{t.rank}</span>
                <span className="flex-1 min-w-0">
                  <span className="font-semibold clamp1">{t.teamName}{t.teamId === meId && <span className="label !text-gold"> · you</span>}</span>
                  {t.best && <span className="block text-xs text-mute clamp1">Best film: {t.best}{t.bonus > 0 && ` · includes ${f1(t.bonus)} award bonus`}</span>}
                </span>
                <CountUp value={t.total} format={f1} className="num text-2xl font-semibold text-gold glow" />
                <span aria-hidden="true" className="text-mute">{isOpen ? '▾' : '▸'}</span>
              </button>
              {isOpen && <ul className="px-3 pb-2">{t.films.map((f) => <Film key={f.movieId} f={f} />)}</ul>}
            </li>
          );
        })}
        {teams.length === 0 && <li className="py-6 text-center text-mute">Loading the race…</li>}
      </ol>
      <p className="text-xs text-mute mt-3">Tiers compare the opening weekend with its projection: Bust under 60%, Miss 60–90%, On target 90–110%, Beat 110–150%, Smash 150–250%, Breakout over 250%. Tap a studio to see each film’s points.</p>
    </section>
  );
}

'use client';
import { useMemo, useState } from 'react';
import { dateKey, streak } from '../../lib/games/daily';
import { levelTag, logName, type Level } from '../../lib/games/level';

import { fmtGross } from '../../lib/games/facts';
import { MAX_PICK, MIN_PICK, bjShare, winPct, dailyRound, makeRound, score } from '../../lib/games/blackjack';
import { Btn } from '../Atoms';
import type { Route } from '../Shell';
import { Result } from './Result';
import { Extras } from './Spotlight';
import { useGameLog } from './useGameLog';

export function Blackjack({ go, level = 'medium' }: { go: (r: Route) => void; level?: Level }) {
  const today = dateKey();
  const [practice, setPractice] = useState<string | null>(null);
  return <Table level={level} go={go} key={practice ?? today} seed={practice} today={today} onPractice={() => setPractice(String(Date.now()))} onDaily={() => setPractice(null)} />;
}

function Table({ level, seed, today, onPractice, onDaily, go }: { level: Level; go: (r: Route) => void; seed: string | null; today: string; onPractice: () => void; onDaily: () => void }) {
  const { log, ready, record } = useGameLog(logName('blackjack', level));
  const WIN_PCT = winPct(level);
  const daily = !seed;
  const round = useMemo(() => (seed ? makeRound(`practice:${seed}`, level) : dailyRound(today, level)), [seed, today, level]);
  const [picked, setPicked] = useState<number[]>([]);
  const [done, setDone] = useState(false);
  const saved = daily && ready ? log[today] : undefined;
  const chosen = round.pool.filter((e) => picked.includes(e.id));
  const outcome = done ? score(chosen, round, level) : null;
  const toggle = (id: number) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < MAX_PICK ? [...p, id] : p));
  const lock = () => {
    const o = score(chosen, round, level);
    if (o.kind === 'invalid') return;
    setDone(true);
    if (daily) record(today, { won: o.kind === 'ok' && o.win, score: o.kind === 'ok' ? o.pct : 0, par: 100, hints: 0 });
  };
  const st = streak(log, today);
  const reveal = done || !!saved;
  const best = round.best.ids.map((id) => round.pool.find((e) => e.id === id)!);
  const shown = outcome ?? (saved ? ({ kind: saved.score > 0 ? 'ok' : 'bust', total: 0, pct: saved.score, win: saved.won, perfect: false } as ReturnType<typeof score>) : null);
  return (
    <div className="flex flex-col gap-4 max-w-3xl">
      <div className="card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2"><p className="label">{daily ? `Today's table · ${today}` : 'Practice table'}</p>{daily && ready && <p className="label">streak {st.current} (best {st.best})</p>}</div>
        <p className="mt-2 font-display text-2xl">Limit: <span className="text-gold">{fmtGross(round.limit)}</span></p>
        <p className="text-sm text-mute mt-1">Pick {MIN_PICK} to {MAX_PICK} films whose worldwide grosses add up as close to the limit as you can without going over. Beat {WIN_PCT}% of the limit to win. Grosses stay hidden until you lock in, so go with what you know.</p>
      </div>
      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2" aria-label="Films on the table">
        {round.pool.map((e) => {
          const on = picked.includes(e.id);
          return (
            <li key={e.id} className={`card px-3 py-2 flex items-center gap-3 ${on ? '!border-gold bg-gold/10' : ''}`}>
              <button type="button" disabled={reveal || (!on && picked.length >= MAX_PICK)} onClick={() => toggle(e.id)} aria-pressed={on} className="min-w-0 flex-1 text-left disabled:cursor-default">
                <span className="block font-semibold leading-tight">{e.title}</span><span className="block text-xs text-mute num">{e.year} · {e.studio}</span>
              </button>
              {reveal && <span className="num font-semibold text-gold shrink-0">{fmtGross(e.gross)}</span>}
            </li>
          );
        })}
      </ul>
      {!reveal && (
        <div className="card p-4 flex flex-wrap items-center gap-3">
          <p className="text-sm"><span className="font-semibold">{picked.length}</span> picked{picked.length < MIN_PICK ? `, need at least ${MIN_PICK}` : ''}</p>
          <div className="ml-auto"><Btn kind="gold" disabled={picked.length < MIN_PICK} onClick={lock}>Lock it in</Btn></div>
        </div>
      )}
      {reveal && shown && (
        <Result won={shown.kind === 'ok' && shown.win} daily={daily} onPractice={onPractice} onDaily={onDaily}
          headline={shown.kind === 'bust' ? 'Bust!' : shown.kind === 'ok' ? `${shown.pct}% of the limit` : ''}
          sub={shown.kind === 'bust' ? `You went over ${fmtGross(round.limit)}.` : shown.kind === 'ok' ? (shown.perfect ? 'The best possible hand.' : shown.win ? 'Close to the limit without busting.' : 'Safe, but short of the limit.') : ''}
          stats={[['Limit', fmtGross(round.limit)], [saved && !outcome ? 'Result' : 'Your total', outcome && 'total' in outcome ? fmtGross(outcome.total) : `${shown.kind === 'ok' ? shown.pct : 0}%`], ['Best hand', fmtGross(round.best.total)]]}
          shareText={outcome ? bjShare(outcome, round, chosen.length, today, levelTag(level)) : `Studio Head · Box Office Blackjack${levelTag(level)} · ${today}\n${saved?.won ? `🃏 ${saved.score}% of the limit` : '💥 Missed the table'}`}>
          <p className="text-sm text-mute">Best hand: {best.map((e) => `${e.title} (${fmtGross(e.gross)})`).join(', ')}.</p>
        </Result>
      )}
      {reveal && (() => {
        const hand = chosen.length ? chosen : best;
        const actors = [...new Set(hand.map((e) => e.cast[0]))].slice(0, 6);
        return <Extras go={go} films={hand.map((e) => ({ title: e.title, year: e.year }))} heading={chosen.length ? 'Films in your hand' : 'The best hand'} actors={actors} />;
      })()}
      {!reveal && !daily && <div><Btn small onClick={onDaily}>Back to today</Btn></div>}
    </div>
  );
}

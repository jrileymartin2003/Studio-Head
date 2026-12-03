'use client';
import { useMemo, useState } from 'react';
import { dateKey, streak } from '../../lib/games/daily';
import { ENTRIES, fmtGross, type Entry } from '../../lib/games/facts';
import type { Film } from '../../lib/games/films';
import { levelTag, logName, type Level } from '../../lib/games/level';
import { ROUNDS, WIN_TOTAL, dailyPrompts, extremes, practicePrompts, rareShare, rankOf, rarity, tierOf, totalOf, whyNot, type Answer } from '../../lib/games/rare';
import { Btn } from '../Atoms';
import type { Route } from '../Shell';
import { FilmInput } from './FilmInput';
import { withFacts } from './filmLookup';
import { Result } from './Result';
import { Extras } from './Spotlight';
import { useGameLog } from './useGameLog';

export function DeepCut({ go, level = 'medium' }: { go: (r: Route) => void; level?: Level }) {
  const today = dateKey();
  const [practice, setPractice] = useState<string | null>(null);
  return <Board level={level} go={go} key={practice ?? today} seed={practice} today={today} onPractice={() => setPractice(String(Date.now()))} onDaily={() => setPractice(null)} />;
}

function Board({ level, seed, today, onPractice, onDaily, go }: { level: Level; go: (r: Route) => void; seed: string | null; today: string; onPractice: () => void; onDaily: () => void }) {
  const { log, ready, record } = useGameLog(logName('deepcut', level));
  const daily = !seed;
  const prompts = useMemo(() => (seed ? practicePrompts(seed, level) : dailyPrompts(today, level)), [seed, today, level]);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [looking, setLooking] = useState(false);
  const [note, setNote] = useState('');
  const saved = daily && ready ? log[today] : undefined;
  const i = answers.length;
  const over = i >= prompts.length || !!saved;
  const total = saved && !answers.length ? saved.score : totalOf(answers);
  const won = total >= WIN_TOTAL;
  const st = streak(log, today);

  const finish = (next: Answer[]) => { if (daily && next.length >= prompts.length) record(today, { won: totalOf(next) >= WIN_TOTAL, score: totalOf(next), par: WIN_TOTAL, hints: 0 }); };
  const take = (e: Entry) => {
    const p = prompts[i];
    if (answers.some((a) => a.title === e.title)) { setNote('You already used that film today. Pick a different one.'); return; }
    if (!p.test(e)) { setNote(`${whyNot(e)} That does not match "${p.text}". Try another.`); return; }
    const next = [...answers, { prompt: p.text, title: e.title, points: rarity(e.gross) }];
    setNote(''); setEntries([...entries, e]); setAnswers(next); finish(next);
  };
  const pass = () => { const next = [...answers, { prompt: prompts[i].text, title: null, points: 0 }]; setNote(''); setAnswers(next); finish(next); };
  const pick = async (f: Film) => {
    setNote('');
    let e: Entry | undefined = ENTRIES.find((x) => x.id === f.id);
    if (!e) {
      setLooking(true); e = (await withFacts(f)) ?? undefined; setLooking(false);
      if (!e) { setNote(`${f.title} is missing a gross or director in TMDB, so it can't be scored. Try another film.`); return; }
    }
    take(e);
  };

  return (
    <div className="flex flex-col gap-4 max-w-3xl">
      <div className="card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2"><p className="label">{daily ? `Today's prompts · ${today}` : 'Practice prompts'}</p>
          <p className="label">{Math.min(i + (over ? 0 : 1), ROUNDS)} of {ROUNDS}{daily && ready ? ` · streak ${st.current} (best ${st.best})` : ''}</p></div>
        <p className="mt-2 text-sm text-mute">Name any film that fits each prompt. The less famous your pick, the more points (up to 100). Safe blockbusters score close to zero, so dig for the deep cut. Average 40 a prompt to beat the crowd. You can't reuse a film.</p>
      </div>

      {answers.length > 0 && (
        <ol className="flex flex-col gap-2" aria-label="Your answers">
          {answers.map((a, n) => { const t = tierOf(a.points); return (
            <li key={n} className="card px-3 py-2 flex items-center gap-3 animate-rise">
              <span aria-hidden="true" className="text-lg">{a.title ? t.emoji : '⬛'}</span>
              <span className="min-w-0 flex-1"><span className="block text-xs text-mute">{a.prompt}</span><span className="block font-semibold leading-tight">{a.title ?? 'Passed'}</span></span>
              <span className="text-right shrink-0"><span className="num font-display font-semibold text-xl text-gold">{a.points}</span><span className="block text-[10px] label">{a.title ? t.label : ''}</span></span>
            </li>); })}
        </ol>
      )}

      {!over && (
        <div className="card p-4 flex flex-col gap-3">
          <p className="label">Prompt {i + 1}</p>
          <p className="font-display text-2xl leading-snug">{prompts[i].text}</p>
          <FilmInput live label="Your answer" disabled={looking} onPick={(f) => { void pick(f); }} exclude={ENTRIES.filter((e) => answers.some((a) => a.title === e.title)).map((e) => e.id)} />
          {looking && <p className="text-sm text-mute" role="status">Looking up that film…</p>}
          {note && <p role="alert" className="text-sm text-bad">{note}</p>}
          <div><Btn small onClick={pass}>Pass (0 points)</Btn></div>
        </div>
      )}

      {over && (
        <Result won={won} daily={daily} onPractice={onPractice} onDaily={onDaily}
          headline={`${total} points · ${rankOf(total)}`}
          sub={won ? 'You beat the crowd with the rarer answers.' : 'Mostly well-known picks. Dig deeper next time.'}
          stats={[['Total', String(total)], ['Rank', rankOf(total)], ['To beat', String(WIN_TOTAL)]]}
          shareText={answers.length ? rareShare(answers, today, levelTag(level)) : `Studio Head · Deep Cut${levelTag(level)} · ${today}\n${saved?.won ? '💎' : '🟥'} ${total} points · ${rankOf(total)}`}>
          {answers.length > 0 && (
            <ul className="flex flex-col gap-1.5 text-sm text-mute">
              {prompts.map((p, n) => { const x = extremes(p); return (
                <li key={p.id}><span className="text-ink font-semibold">{p.text}.</span> {x.common && <>Everyone says <span className="text-ink">{x.common.title}</span> ({fmtGross(x.common.gross)}). </>}{x.rarest && x.rarest !== x.common && <>Rarest we know: <span className="text-gold">{x.rarest.title}</span> ({fmtGross(x.rarest.gross)}, {rarity(x.rarest.gross)} points).</>}{answers[n]?.title === null && ' You passed.'}</li>); })}
            </ul>
          )}
          <p className="text-xs text-mute">Rarity is estimated from worldwide gross: the smaller the film, the rarer the answer.</p>
        </Result>
      )}
      {over && entries.length > 0 && <Extras go={go} films={entries.map((e) => ({ title: e.title, year: e.year }))} heading="Films you named" actors={[...new Set(entries.map((e) => e.cast[0]))].slice(0, 6)} />}
      {!daily && !over && <div><Btn small onClick={onDaily}>Back to today</Btn></div>}
    </div>
  );
}

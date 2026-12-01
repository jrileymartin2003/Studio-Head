'use client';
import { useMemo, useState } from 'react';
import { ACTORS, MAX_FILMS, checkFilm, dailyPuzzle, grade, practicePuzzle, shareText, shortest, type Step } from '../../lib/games/connect';
import { dateKey, streak } from '../../lib/games/daily';
import { FILMS } from '../../lib/games/films';
import { Avatar } from '../Avatar';
import { Btn } from '../Atoms';
import type { Route } from '../Shell';
import { FilmInput } from './FilmInput';
import { Result } from './Result';
import { Extras } from './Spotlight';
import { usePerson } from './usePerson';
import { useGameLog } from './useGameLog';

const HEAD = { perfect: 'Right on par', great: 'One over par', 'made-it': 'The long way round', lost: 'Out of film' } as const;
const SUB = { perfect: 'You found the shortest route. Roll credits.', great: 'One film over par. Nicely done.', 'made-it': 'You got there, just not the short way.', lost: 'You ran out of films before reaching the target.' } as const;

function Face({ name, size = 40 }: { name: string; size?: number }) {
  const { person } = usePerson(name);
  return <Avatar name={name} src={person?.photo} size={size} />;
}

export function SixDegrees({ go }: { go: (r: Route) => void }) {
  const today = dateKey();
  const { log, ready, record } = useGameLog('sixdegrees');
  const [practice, setPractice] = useState<string | null>(null);
  const puzzle = useMemo(() => (practice ? practicePuzzle(practice) : dailyPuzzle(today)), [practice, today]);
  return <Board key={practice ?? today} puzzle={puzzle} daily={!practice} today={today} log={log} ready={ready} record={record} go={go}
    onPractice={() => setPractice(String(Date.now()))} onDaily={() => setPractice(null)} />;
}

function Board({ puzzle, daily, today, log, ready, record, onPractice, onDaily, go }: {
  puzzle: ReturnType<typeof dailyPuzzle>; daily: boolean; today: string; log: ReturnType<typeof useGameLog>['log']; ready: boolean;
  record: ReturnType<typeof useGameLog>['record']; onPractice: () => void; onDaily: () => void; go: (r: Route) => void;
}) {
  const [steps, setSteps] = useState<Step[]>([]);
  const [pending, setPending] = useState<Extract<ReturnType<typeof checkFilm>, { ok: true }> | null>(null);
  const [error, setError] = useState('');
  const [hints, setHints] = useState(0);
  const [hintFilm, setHintFilm] = useState<string | null>(null);

  const current = steps.length ? steps[steps.length - 1].actor : puzzle.from;
  const saved = daily && ready ? log[today] : undefined;
  const won = steps.length > 0 && steps[steps.length - 1].actor === puzzle.to;
  const lost = !won && steps.length >= MAX_FILMS;
  const over = won || lost || !!saved;
  const used = new Set([puzzle.from, ...steps.map((s) => s.actor)]);
  const solution = useMemo(() => shortest(puzzle.from, puzzle.to)!, [puzzle]);

  const finish = (nextSteps: Step[], didWin: boolean) => { if (daily) record(today, { won: didWin, score: nextSteps.length, par: puzzle.par, hints }); };
  const submit = (id: number) => {
    const film = FILMS.find((f) => f.id === id)!;
    const r = checkFilm(current, film.title, puzzle.to);
    if (!r.ok) { setError(r.reason); return; }
    if (steps.some((s) => s.film.id === r.film.id)) { setError('You already used that film.'); return; }
    setError(''); setHintFilm(null);
    if (r.done) { const next = [...steps, { film: r.film, actor: puzzle.to }]; setSteps(next); finish(next, true); return; }
    setPending(r);
  };
  const choose = (actor: string) => {
    if (!pending) return;
    const next = [...steps, { film: pending.film, actor }];
    setSteps(next); setPending(null);
    if (next.length >= MAX_FILMS) finish(next, false);
  };
  const hint = () => { setHints((h) => h + 1); setHintFilm(shortest(current, puzzle.to)!.path[0].film.title); };

  const shownWon = saved ? saved.won : won;
  const shownFilms = saved ? saved.score : steps.length;
  const g = grade(shownFilms, puzzle.par, shownWon);
  const st = streak(log, today);
  const chain = steps.length ? steps : saved ? solution.path : [];
  const chainActors = [puzzle.from, ...chain.map((s) => s.actor)].filter((a, i, all) => all.indexOf(a) === i);

  return (
    <div className="flex flex-col gap-4 max-w-2xl">
      <div className="card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2"><p className="label">{daily ? `Today's reel · ${today}` : 'Practice reel'}</p>
          <p className="label">Par {puzzle.par} · up to {MAX_FILMS} films{daily && ready ? ` · streak ${st.current} (best ${st.best})` : ''}</p></div>
        <div className="mt-3 flex items-center gap-3 sm:gap-4">
          <div className="flex flex-col items-center gap-1 w-20 text-center"><Face name={puzzle.from} size={64} /><span className="text-xs font-semibold leading-tight">{puzzle.from}</span></div>
          <span aria-hidden="true" className="text-gold text-2xl">➜</span>
          <div className="flex flex-col items-center gap-1 w-20 text-center"><Face name={puzzle.to} size={64} /><span className="text-xs font-semibold leading-tight text-gold">{puzzle.to}</span></div>
        </div>
        <p className="sr-only">Connect {puzzle.from} to {puzzle.to}</p>
        <p className="mt-3 text-sm text-mute">Name a film {current} was in, then pick a co-star from it. Reach {puzzle.to} in the fewest films. Top-billed cast only.</p>
      </div>

      {chain.length > 0 && (
        <ol className="flex flex-col gap-1.5" aria-label={saved && !steps.length ? 'A par route' : 'Your chain'}>
          <li className="card px-3 py-2 flex items-center gap-3"><Face name={puzzle.from} /><span className="font-semibold">{puzzle.from}</span><span className="label ml-auto">Start</span></li>
          {chain.map((s, i) => (
            <li key={s.film.id} className="card px-3 py-2 flex items-center gap-3">
              <Face name={s.actor} /><div className="min-w-0"><p className={`font-semibold leading-tight ${s.actor === puzzle.to ? 'text-gold' : ''}`}>{s.actor}</p><p className="text-xs text-mute clamp1">🎬 {s.film.title} ({s.film.year})</p></div>
              <span className="label ml-auto shrink-0">Film {i + 1}</span>
            </li>
          ))}
        </ol>
      )}
      {saved && !steps.length && <p className="text-xs text-mute -mt-2">You already played today. Above is a par route.</p>}

      {!over && (
        <div className="card p-4 flex flex-col gap-3">
          {pending ? (
            <>
              <p className="text-sm">Nice, <span className="font-semibold">{pending.film.title}</span> ({pending.film.year}). Pick a co-star to continue from:</p>
              <div className="flex flex-wrap gap-2">{pending.film.cast.filter((a) => !used.has(a)).map((a) => <button key={a} type="button" onClick={() => choose(a)} className="flex items-center gap-2 rounded-md border border-line px-2 py-1.5 hover:border-gold text-sm font-semibold"><Face name={a} size={28} />{a}</button>)}</div>
              <div><Btn small onClick={() => setPending(null)}>Pick a different film</Btn></div>
            </>
          ) : (
            <>
              <FilmInput label={`A film with ${current}`} onPick={(f) => submit(f.id)} />
              <div className="flex flex-wrap items-center gap-3"><Btn small onClick={hint} disabled={steps.length >= MAX_FILMS}>Hint</Btn>
                {hintFilm && <p className="text-sm text-gold">Try: {hintFilm}</p>}
                {steps.length > 0 && <Btn small onClick={() => { setSteps(steps.slice(0, -1)); setHintFilm(null); setError(''); }}>Undo last</Btn>}</div>
            </>
          )}
          {error && <p role="alert" className="text-sm text-bad">{error}</p>}
        </div>
      )}

      {over && (
        <>
          <Result won={shownWon} daily={daily} onPractice={onPractice} onDaily={onDaily} headline={HEAD[g]} sub={SUB[g]}
            stats={[['Films', shownWon ? String(shownFilms) : '–'], ['Par', String(puzzle.par)], ['Hints', String(saved?.hints ?? hints)], ['Streak', daily ? String(st.current) : '–']]}
            shareText={shareText(puzzle, shownFilms, shownWon, saved?.hints ?? hints, today)}>
            {!(shownWon && g === 'perfect') && (
              <p className="text-sm text-mute"><span className="font-semibold text-ink">Par route:</span> {puzzle.from}{solution.path.map((p) => ` → ${p.film.title} → ${p.actor}`).join('')}</p>
            )}
          </Result>
          <Extras go={go} heading="Films on your route" films={chain.map((c) => ({ title: c.film.title, year: c.film.year }))} actors={chainActors.length > 1 ? chainActors : [puzzle.from, puzzle.to]} />
        </>
      )}
      {!over && !daily && <div><Btn small onClick={onDaily}>Back to today&apos;s reel</Btn></div>}
      <p className="text-xs text-mute">{ACTORS.length} actors and {FILMS.length} films in the Matinee list.</p>
    </div>
  );
}

'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { GENRE_GROUPS, buildSquad, rosterSize, type Category, type EmphasisKey, type LeagueRules, type ScoringConfig } from '../lib/types';
import { api, ApiError } from './api';
import { Btn, XMark } from './Atoms';
import { presetWeights } from '../lib/season';
import type { ScoringWeights } from '../lib/types';
import { ResultsDesk } from './ResultsDesk';
import { Weights } from './Weights';
import type { LeagueState } from './types';

interface Settings {
  name: string; isCommissioner: boolean; rules: LeagueRules; scoring: ScoringConfig;
  draftStarted: boolean; scoringStarted: boolean; seasonStatus: string | null;
  maxTeams: number; teamCount: number; commissioner: string | null; weights: ScoringWeights; customWeights: boolean;
}

const PRESETS: Array<{ name: string; hint: string; groups: Array<Category | null>; bench: number }> = [
  { name: 'Classic', hint: 'Five genres and a Flex, two on the bench', groups: ['Action & Adventure', 'Comedy', 'Drama', 'Horror & Thriller', 'Sci-Fi & Fantasy', null], bench: 2 },
  { name: 'Compact', hint: 'Four genres and a Flex, one on the bench', groups: ['Action & Adventure', 'Comedy', 'Drama', null], bench: 1 },
  { name: 'Open house', hint: 'Three genres and three Flex, two on the bench', groups: ['Comedy', 'Drama', 'Action & Adventure', null, null, null], bench: 2 },
];
const EMPHASIS: Array<{ id: EmphasisKey; name: string; hint: string }> = [
  { id: 'balanced', name: 'Balanced', hint: 'Gross, critics and audience count at face value' },
  { id: 'box_heavy', name: 'Box-office heavy', hint: 'Gross-based points ×1.3, critic and audience points ×0.5' },
  { id: 'critics_choice', name: 'Critics’ choice', hint: 'Gross-based points ×0.7, critic points ×1.6' },
];
const msg = (e: unknown) => (e instanceof ApiError || e instanceof Error ? e.message : 'something went wrong');
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <label className="flex flex-col gap-1.5 text-sm"><span className="label">{label}</span>{children}{hint && <span className="text-xs text-mute">{hint}</span>}</label>;
}
const input = 'rounded-md border border-line bg-panel2 px-3 py-1.5 w-full num disabled:opacity-50';

export function Commish({ s, leagueId, isDemo, reload, restartDraft }: { s: LeagueState; leagueId: string; isDemo: boolean; reload: () => Promise<unknown>; restartDraft: () => void }) {
  const [cfg, setCfg] = useState<Settings | null>(null);
  const [rules, setRules] = useState<LeagueRules | null>(null);
  const [scoring, setScoring] = useState<ScoringConfig | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [size, setSize] = useState<number | null>(null);
  const [weights, setWeights] = useState<ScoringWeights | null>(null);
  const picksMade = s.draft?.picks.length ?? 0;

  const load = useCallback(async () => {
    try {
      const d = await api<Settings>('GET', `/api/leagues/${leagueId}/settings`);
      setCfg(d); setRules(d.rules); setScoring(d.scoring); setSize(d.maxTeams); setWeights(d.weights);
    } catch (e) { setErr(msg(e)); }
  }, [leagueId]);
  // Reload when the draft starts or restarts so the lock notices stay accurate.
  useEffect(() => { load(); }, [load, picksMade]);

  const poolSize = s.pool?.length ?? 0;
  const teams = s.teams.length;
  const dirtyRules = !!cfg && !!rules && !same(rules, cfg.rules);
  const dirtyScoring = !!cfg && !!scoring && !same({ ...scoring }, { ...cfg.scoring });
  const dirtyWeights = !!cfg && !!weights && !same(weights, cfg.weights);
  const dirtySize = !!cfg && size !== null && size !== cfg.maxTeams;
  const need = useMemo(() => (rules ? Math.max(teams, size ?? teams) * (rules.format === 'pickup' ? rules.pickup.draftRounds : rosterSize(rules.squad)) : 0), [rules, teams, size]);

  if (!cfg || !rules || !scoring || size === null || !weights) return err ? <p role="alert" className="rounded-lg border border-bad/40 bg-bad/10 px-4 py-2 text-bad">{err}</p> : <p className="text-mute">Opening the Head of Production’s office…</p>;

  const can = cfg.isCommissioner;
  const lockRules = !can || cfg.draftStarted;
  const lockScoring = !can || cfg.scoringStarted;
  const groups = rules.squad.slots.map((x) => x.group);
  const setSquad = (g: Array<Category | null>, bench = rules.squad.bench) => setRules({ ...rules, squad: buildSquad(g, bench) });
  const pickup = rules.format === 'pickup';
  const roster = pickup ? rules.pickup.draftRounds : rosterSize(rules.squad);
  const setPick = (patch: Partial<LeagueRules['pickup']>) => setRules({ ...rules, pickup: { ...rules.pickup, ...patch } });
  const setBonus = (patch: Partial<LeagueRules['pickup']['bonus']>) => setRules({ ...rules, pickup: { ...rules.pickup, bonus: { ...rules.pickup.bonus, ...patch } } });

  const save = async () => {
    setBusy(true); setErr(null); setOk(null);
    try {
      const body: Record<string, unknown> = {};
      if (dirtySize && !cfg.draftStarted) body.maxTeams = size;
      if (dirtyRules) {
        const r: Record<string, unknown> = { pickSeconds: rules.pickSeconds, lateDropsPerSeason: rules.lateDropsPerSeason, razzie: rules.razzie, biggestLoser: rules.biggestLoser };
        if (!cfg.draftStarted && !pickup) { r.snake = rules.snake; r.strictGenres = rules.strictGenres; r.squad = { groups, bench: rules.squad.bench }; }
        if (!cfg.draftStarted && pickup) r.snake = rules.snake;
        if (pickup) {
          const { draftRounds, seasonWeekends, ...rest } = rules.pickup;
          r.pickup = cfg.draftStarted ? rest : { draftRounds, seasonWeekends, ...rest };
        }
        body.rules = r;
      }
      if ((dirtyScoring || dirtyWeights) && !cfg.scoringStarted) {
        const sc: Record<string, unknown> = {};
        if (dirtyScoring) Object.assign(sc, { boDivisor: scoring.boDivisor, boCap: scoring.boCap, windowWeekends: scoring.windowWeekends, drawMargin: scoring.drawMargin, surpriseFactor: scoring.surpriseFactor, surpriseMax: scoring.surpriseMax, emphasis: scoring.emphasis });
        if (dirtyWeights || dirtyScoring) sc.weights = same(weights, presetWeights(scoring.emphasis)) ? null : weights; // matching the mode's own numbers means no custom weights
        body.scoring = sc;
      }
      const d = await api<Settings>('PUT', `/api/leagues/${leagueId}/settings`, body);
      setCfg(d); setRules(d.rules); setScoring(d.scoring); setSize(d.maxTeams); setWeights(d.weights); setOk('Saved. The league sees the new rules right away.');
      await reload();
    } catch (e) { setErr(msg(e)); } finally { setBusy(false); }
  };
  const revert = () => { setRules(cfg.rules); setScoring(cfg.scoring); setSize(cfg.maxTeams); setWeights(cfg.weights); setErr(null); setOk(null); };
  const num = (v: string, fallback: number) => (v === '' || Number.isNaN(Number(v)) ? fallback : Number(v));

  return (
    <div className="flex flex-col gap-4">
      <div className="card p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="label !text-gold">{can ? 'You are the Head of Production: you can change these' : `View only: ${cfg.commissioner ?? 'the Head of Production'} runs this league`}</p>
          <p className="hd text-3xl clamp1">{cfg.name}</p>
          <p className="text-xs text-mute">{teams} studios · {poolSize} films in the pool · {cfg.draftStarted ? (cfg.seasonStatus === 'drafting' ? 'draft in progress' : 'draft complete') : 'draft not started'}</p>
        </div>
        {can && (
          <div className="flex gap-2 flex-wrap">
            <Btn small onClick={revert} disabled={busy || (!dirtyRules && !dirtyScoring && !dirtySize && !dirtyWeights)}>Undo changes</Btn>
            <Btn small kind="gold" onClick={save} disabled={busy || (!dirtyRules && !dirtyScoring && !dirtySize && !dirtyWeights)}>Save settings</Btn>
          </div>
        )}
      </div>
      {err && <p role="alert" className="rounded-lg border border-bad/40 bg-bad/10 px-4 py-2 text-bad">{err}</p>}
      {ok && <p role="status" className="rounded-lg border border-good/40 bg-good/10 px-4 py-2 text-good">{ok}</p>}

      {cfg.draftStarted && can && (
        <div className="card p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3 border-gold/40">
          <p className="text-sm max-w-xl">The draft has started, so {pickup ? 'the draft rounds, season length and pick order are' : 'the squad, pick order and genre rule are'} locked. The pick timer can still change{isDemo ? '. In the demo you can restart the practice draft and keep every setting.' : '.'}</p>
          {isDemo && <Btn small kind="gold" disabled={busy} onClick={restartDraft}>Restart practice draft</Btn>}
        </div>
      )}

      <section className="card p-3 sm:p-4 grid gap-3 sm:grid-cols-[minmax(0,260px)_1fr] items-start" aria-labelledby="ls">
        <Field label="Studios in the league" hint={cfg.draftStarted ? 'Locked: the draft has started.' : `2 to 10. ${cfg.teamCount} joined so far, so it cannot go lower than that.`}>
          <select id="ls" disabled={lockRules} value={size} onChange={(e) => setSize(Number(e.target.value))} className={input}>
            {Array.from({ length: 9 }, (_, i) => i + 2).map((n) => <option key={n} value={n} disabled={n < cfg.teamCount}>{n === 2 ? '2 (head to head)' : n}</option>)}
          </select>
        </Field>
        <p className="text-sm text-mute sm:pt-6">With {roster} films each, {size} studios draft {size * roster}{poolSize > 0 ? ` of the ${poolSize} films in the pool` : ' films'}. Fewer studios means more choice for everyone; more studios means a deeper, more competitive board. {size * roster > poolSize && poolSize > 0 ? <span className="text-bad">The pool is too small for that.</span> : null}</p>
      </section>

      {pickup ? (
      <section className="card p-3 sm:p-4 grid gap-4 sm:grid-cols-2 awning-top pt-5" aria-labelledby="pk">
        <div className="sm:col-span-2">
          <h3 id="pk" className="hd text-3xl">The weekly pickup</h3>
          <p className="text-sm text-mute">Studios draft a few tentpoles, then add one film a week by blind bid. Draft rounds and season length lock at the first pick; the rest can change any time.</p>
        </div>
        <Field label="Tentpoles drafted" hint="3 to 5 draft rounds.">
          <select disabled={lockRules} value={rules.pickup.draftRounds} onChange={(e) => setPick({ draftRounds: Number(e.target.value) })} className={input}>{[3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}</select>
        </Field>
        <Field label="Season length (weekends)" hint={`8 to 52. Takes effect when the draft opens${isDemo ? ', or when you restart the practice draft' : ''}.`}>
          <input className={input} type="number" min={8} max={52} disabled={lockRules} value={rules.pickup.seasonWeekends} onChange={(e) => setPick({ seasonWeekends: num(e.target.value, 16) })} />
        </Field>
        <Field label="Tentpole multiplier" hint="Drafted films score this many times their points. 1× to 3×.">
          <select disabled={!can} value={rules.pickup.tentpoleMultiplier} onChange={(e) => setPick({ tentpoleMultiplier: Number(e.target.value) })} className={input}>{[1, 1.5, 2, 2.5, 3].map((n) => <option key={n} value={n}>{n}×</option>)}</select>
        </Field>
        <Field label="Pickup budget ($M)" hint="Play money for the whole season's bids. 50 to 500.">
          <input className={input} type="number" min={50} max={500} step={10} disabled={!can} value={rules.pickup.budget} onChange={(e) => setPick({ budget: num(e.target.value, 100) })} />
        </Field>
        <Field label="Pickup window" hint="Films opening in this many upcoming weekends are on the wire.">
          <select disabled={!can} value={rules.pickup.windowWeekends} onChange={(e) => setPick({ windowWeekends: Number(e.target.value) })} className={input}>{[1, 2, 3].map((n) => <option key={n} value={n}>Next {n} weekend{n === 1 ? '' : 's'}</option>)}</select>
        </Field>
        <Field label="Cuts per season" hint="Films a studio may drop before they open. 0 to 5.">
          <input className={input} type="number" min={0} max={5} disabled={!can} value={rules.pickup.cutsPerSeason} onChange={(e) => setPick({ cutsPerSeason: num(e.target.value, 2) })} />
        </Field>
        <div className="sm:col-span-2 grid gap-3 sm:grid-cols-3">
          <p className="label sm:col-span-3">Bonus points</p>
          <Field label="Number one film"><input className={input} type="number" min={0} max={20} disabled={!can} value={rules.pickup.bonus.numberOne} onChange={(e) => setBonus({ numberOne: num(e.target.value, 3) })} /></Field>
          <Field label={`Sleeper (bid $${rules.pickup.bonus.sleeperMaxBid}M or less)`}><input className={input} type="number" min={0} max={20} disabled={!can} value={rules.pickup.bonus.sleeper} onChange={(e) => setBonus({ sleeper: num(e.target.value, 2) })} /></Field>
          <Field label="Sleeper bid ceiling ($M)"><input className={input} type="number" min={0} max={50} disabled={!can} value={rules.pickup.bonus.sleeperMaxBid} onChange={(e) => setBonus({ sleeperMaxBid: num(e.target.value, 5) })} /></Field>
          <Field label={`Streak (after ${rules.pickup.bonus.streakAfter} weeks)`}><input className={input} type="number" min={0} max={10} disabled={!can} value={rules.pickup.bonus.streak} onChange={(e) => setBonus({ streak: num(e.target.value, 1) })} /></Field>
          <Field label="Two or more openings"><input className={input} type="number" min={0} max={10} disabled={!can} value={rules.pickup.bonus.openingNight} onChange={(e) => setBonus({ openingNight: num(e.target.value, 1) })} /></Field>
          <Field label="Full slate (every genre)"><input className={input} type="number" min={0} max={50} disabled={!can} value={rules.pickup.bonus.fullSlate} onChange={(e) => setBonus({ fullSlate: num(e.target.value, 5) })} /></Field>
          <Field label={`Ranking bonus per place (1st = +${(s.teams?.length ?? 2) - 1 > 0 ? ((s.teams?.length ?? 2) - 1) * rules.pickup.bonus.rankScale : 0})`}><select className={input} disabled={!can} value={rules.pickup.bonus.rankScale} onChange={(e) => setBonus({ rankScale: Number(e.target.value) })}>{[0, 0.5, 1, 1.5, 2].map((v) => <option key={v} value={v}>{v === 0 ? 'Off' : `${v} a place`}</option>)}</select></Field>
        </div>
        {need > poolSize && poolSize > 0 && <p role="alert" className="text-sm text-bad sm:col-span-2">{Math.max(teams, size)} studios drafting {roster} tentpoles need {need} films but the pool has {poolSize}.</p>}
      </section>
      ) : (
      <section className="card p-3 sm:p-4 flex flex-col gap-4 awning-top pt-5" aria-labelledby="sq">
        <div>
          <h3 id="sq" className="hd text-3xl">Squad: a film per genre</h3>
          <p className="text-sm text-mute">Each screen shows one genre. A film can only start on a screen of its own genre; Flex takes anything. Films with no clear genre count as Other and can only play Flex or sit on the bench.</p>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Squad presets">
          {PRESETS.map((p) => (
            <button key={p.name} type="button" disabled={lockRules} onClick={() => setSquad(p.groups, p.bench)} title={p.hint}
              className="rounded-md border border-line px-2.5 py-1 text-xs font-semibold text-mute hover:text-ink hover:border-mute disabled:opacity-40 disabled:cursor-not-allowed">{p.name}</button>
          ))}
        </div>
        <ol className="flex flex-col gap-1.5" aria-label="Screens">
          {rules.squad.slots.map((sl, i) => (
            <li key={sl.key + i} className="grid grid-cols-[72px_minmax(0,1fr)_auto] items-center gap-2 rounded-md border border-line bg-panel2/60 px-2 py-1.5">
              <span className="label">Screen {i + 1}</span>
              <select aria-label={`Screen ${i + 1} genre`} disabled={lockRules} value={sl.group ?? ''} onChange={(e) => setSquad(groups.map((g, j) => (j === i ? ((e.target.value || null) as Category | null) : g)))}
                className="rounded-md border border-line bg-panel2 px-2 py-1.5 min-w-0 disabled:opacity-50">
                {GENRE_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
                <option value="">Flex (any film)</option>
              </select>
              <button type="button" aria-label={`Remove screen ${i + 1}`} disabled={lockRules || groups.length <= 3} onClick={() => setSquad(groups.filter((_, j) => j !== i))}
                className="size-8 grid place-items-center rounded-md border border-line text-mute hover:text-ink disabled:opacity-30 disabled:cursor-not-allowed"><XMark /></button>
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap items-end gap-3">
          <Btn small disabled={lockRules || groups.length >= 8} onClick={() => setSquad([...groups, null])}>Add a screen</Btn>
          <Field label="Backlot (bench) size">
            <select disabled={lockRules} value={rules.squad.bench} onChange={(e) => setSquad(groups, Number(e.target.value))} className="rounded-md border border-line bg-panel2 px-2 py-1.5 disabled:opacity-50">
              {[0, 1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </Field>
          <p className="text-sm num ml-auto"><span className="text-gold font-semibold">{roster}</span> films per studio · {roster} draft rounds</p>
        </div>
        {need > poolSize && poolSize > 0 && <p role="alert" className="text-sm text-bad">This squad needs {need} films across {Math.max(teams, size)} studios but the pool has {poolSize}. Remove a screen or shrink the bench.</p>}
      </section>
      )}

      <section className="card p-3 sm:p-4 grid gap-4 sm:grid-cols-2" aria-labelledby="dr">
        <div className="sm:col-span-2"><h3 id="dr" className="hd text-3xl">Draft rules</h3></div>
        <Field label="Pick timer (seconds)" hint="Time on the clock per pick. 5 to 300. Can change during the draft.">
          <input className={input} type="number" min={5} max={300} step={5} disabled={!can} value={rules.pickSeconds} onChange={(e) => setRules({ ...rules, pickSeconds: num(e.target.value, 30) })} />
        </Field>
        <Field label="Pick order">
          <select disabled={lockRules} value={rules.snake ? 'snake' : 'linear'} onChange={(e) => setRules({ ...rules, snake: e.target.value === 'snake' })} className={input}>
            <option value="snake">Snake (reverses each round)</option>
            <option value="linear">Same order every round</option>
          </select>
          <span className="text-xs text-mute">Order is drawn when the season starts.</span>
        </Field>
        {!pickup && <Field label="Genre coverage" hint={rules.strictGenres ? 'A pick is refused if it would leave a genre screen impossible to fill. If the board runs out of options, any film is allowed so nobody gets stuck.' : 'Any film at any time. Screens you cannot fill score nothing, so draft carefully.'}>
          <select disabled={lockRules} value={rules.strictGenres ? 'strict' : 'open'} onChange={(e) => setRules({ ...rules, strictGenres: e.target.value === 'strict' })} className={input}>
            <option value="strict">Required: every genre screen must be fillable</option>
            <option value="open">Optional: draft anyone</option>
          </select>
        </Field>}
        {!pickup && <Field label="Late drops per manager" hint="After a film's Friday release a manager may drop it until Sunday, and others can claim it until Monday. 0 turns late drops off. Default 2. Can change any time.">
          <input className={input} type="number" min={0} max={6} step={1} disabled={!can} value={rules.lateDropsPerSeason} onChange={(e) => setRules({ ...rules, lateDropsPerSeason: num(e.target.value, 2) })} />
        </Field>}
        <Field label="The Razzie" hint="Joke award for the biggest miss against projection among films projected at $100M or more.">
          <select disabled={!can} value={rules.razzie ? 'on' : 'off'} onChange={(e) => setRules({ ...rules, razzie: e.target.value === 'on' })} className={input}>
            <option value="on">On</option><option value="off">Off</option>
          </select>
        </Field>
        <Field label="Biggest Loser" hint="Joke trophy for last place. Turn it off if your league would rather skip it.">
          <select disabled={!can} value={rules.biggestLoser ? 'on' : 'off'} onChange={(e) => setRules({ ...rules, biggestLoser: e.target.value === 'on' })} className={input}>
            <option value="on">On</option><option value="off">Off</option>
          </select>
        </Field>
      </section>

      <section className="card p-3 sm:p-4 grid gap-3" aria-labelledby="sc">
        <div>
          <h3 id="sc" className="hd text-3xl">Scoring mode</h3>
          <p className="text-sm text-mute">{cfg.scoringStarted ? 'A weekend has been scored, so the mode is locked for this season.' : 'Every film is scored against its own projection. The mode changes how much box office and reviews count. Set it before the first weekend is scored.'}</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Scoring mode">
          {EMPHASIS.map((e) => (
            <button key={e.id} type="button" role="radio" aria-checked={scoring.emphasis === e.id} disabled={lockScoring} onClick={() => { setScoring({ ...scoring, emphasis: e.id }); setWeights(presetWeights(e.id)); }}
              className={`rounded-md border p-2.5 text-left transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${scoring.emphasis === e.id ? 'border-gold bg-gold/10' : 'border-line hover:border-mute'}`}>
              <span className={`block font-semibold ${scoring.emphasis === e.id ? 'text-gold' : ''}`}>{e.name}</span><span className="block text-xs text-mute">{e.hint}</span>
            </button>
          ))}
        </div>
      </section>

      <Weights w={weights} set={setWeights} disabled={lockScoring} windowWeekends={scoring.windowWeekends} setWindow={(n) => setScoring({ ...scoring, windowWeekends: n })} reset={() => setWeights(presetWeights(scoring.emphasis))} preset={EMPHASIS.find((e) => e.id === scoring.emphasis)!.name} />

      {cfg.isCommissioner && s.season && <ResultsDesk leagueId={leagueId} />}
    </div>
  );
}

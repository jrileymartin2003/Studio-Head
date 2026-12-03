'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { GENRE_GROUPS, buildSquad, rosterSize, type Category, type EmphasisKey, type LeagueRules, type ScoringConfig } from '../lib/types';
import { api, ApiError } from './api';
import { Btn } from './Atoms';
import type { LeagueState } from './types';

interface Settings {
  name: string; isCommissioner: boolean; rules: LeagueRules; scoring: ScoringConfig;
  draftStarted: boolean; scoringStarted: boolean; seasonStatus: string | null;
}

const PRESETS: Array<{ name: string; hint: string; groups: Array<Category | null>; bench: number }> = [
  { name: 'Classic', hint: 'Five genres and a Flex, two on the bench', groups: ['Action & Adventure', 'Comedy', 'Drama', 'Horror & Thriller', 'Sci-Fi & Fantasy', null], bench: 2 },
  { name: 'Compact', hint: 'Four genres and a Flex, one on the bench', groups: ['Action & Adventure', 'Comedy', 'Drama', null], bench: 1 },
  { name: 'Open house', hint: 'Three genres and three Flex, two on the bench', groups: ['Comedy', 'Drama', 'Action & Adventure', null, null, null], bench: 2 },
];
const EMPHASIS: Array<{ id: EmphasisKey; name: string; hint: string }> = [
  { id: 'balanced', name: 'Balanced', hint: 'Box office, critics and audience count equally' },
  { id: 'box_heavy', name: 'Box-office heavy', hint: 'Box office ×1.5, reviews ×0.6' },
  { id: 'critics_choice', name: 'Critics’ choice', hint: 'Critics ×1.6, box office ×0.6' },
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
  const picksMade = s.draft?.picks.length ?? 0;

  const load = useCallback(async () => {
    try {
      const d = await api<Settings>('GET', `/api/leagues/${leagueId}/settings`);
      setCfg(d); setRules(d.rules); setScoring(d.scoring);
    } catch (e) { setErr(msg(e)); }
  }, [leagueId]);
  // Reload when the draft starts or restarts so the lock notices stay accurate.
  useEffect(() => { load(); }, [load, picksMade]);

  const poolSize = s.pool?.length ?? 0;
  const teams = s.teams.length;
  const dirtyRules = !!cfg && !!rules && !same(rules, cfg.rules);
  const dirtyScoring = !!cfg && !!scoring && !same({ ...scoring }, { ...cfg.scoring });
  const need = useMemo(() => (rules ? teams * rosterSize(rules.squad) : 0), [rules, teams]);

  if (!cfg || !rules || !scoring) return err ? <p role="alert" className="rounded-lg border border-bad/40 bg-bad/10 px-4 py-2 text-bad">{err}</p> : <p className="text-mute">Opening the commissioner’s office…</p>;

  const can = cfg.isCommissioner;
  const lockRules = !can || cfg.draftStarted;
  const lockScoring = !can || cfg.scoringStarted;
  const groups = rules.squad.slots.map((x) => x.group);
  const setSquad = (g: Array<Category | null>, bench = rules.squad.bench) => setRules({ ...rules, squad: buildSquad(g, bench) });
  const roster = rosterSize(rules.squad);

  const save = async () => {
    setBusy(true); setErr(null); setOk(null);
    try {
      const body: Record<string, unknown> = {};
      if (dirtyRules) {
        const r: Record<string, unknown> = { pickSeconds: rules.pickSeconds, lateDropsPerSeason: rules.lateDropsPerSeason, razzie: rules.razzie, biggestLoser: rules.biggestLoser };
        if (!cfg.draftStarted) { r.snake = rules.snake; r.strictGenres = rules.strictGenres; r.squad = { groups, bench: rules.squad.bench }; }
        body.rules = r;
      }
      if (dirtyScoring && !cfg.scoringStarted) body.scoring = { boDivisor: scoring.boDivisor, boCap: scoring.boCap, windowWeekends: scoring.windowWeekends, drawMargin: scoring.drawMargin, surpriseFactor: scoring.surpriseFactor, surpriseMax: scoring.surpriseMax, emphasis: scoring.emphasis };
      const d = await api<Settings>('PUT', `/api/leagues/${leagueId}/settings`, body);
      setCfg(d); setRules(d.rules); setScoring(d.scoring); setOk('Saved. The league sees the new rules right away.');
      await reload();
    } catch (e) { setErr(msg(e)); } finally { setBusy(false); }
  };
  const revert = () => { setRules(cfg.rules); setScoring(cfg.scoring); setErr(null); setOk(null); };
  const num = (v: string, fallback: number) => (v === '' || Number.isNaN(Number(v)) ? fallback : Number(v));

  return (
    <div className="flex flex-col gap-4">
      <div className="card p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="label !text-gold">{can ? 'You are the commissioner' : 'Read-only: only the commissioner can change these'}</p>
          <p className="font-display font-semibold text-xl clamp1">{cfg.name}</p>
          <p className="text-xs text-mute">{teams} studios · {poolSize} films in the pool · {cfg.draftStarted ? (cfg.seasonStatus === 'drafting' ? 'draft in progress' : 'draft complete') : 'draft not started'}</p>
        </div>
        {can && (
          <div className="flex gap-2 flex-wrap">
            <Btn small onClick={revert} disabled={busy || (!dirtyRules && !dirtyScoring)}>Undo changes</Btn>
            <Btn small kind="gold" onClick={save} disabled={busy || (!dirtyRules && !dirtyScoring)}>Save settings</Btn>
          </div>
        )}
      </div>
      {err && <p role="alert" className="rounded-lg border border-bad/40 bg-bad/10 px-4 py-2 text-bad">{err}</p>}
      {ok && <p role="status" className="rounded-lg border border-good/40 bg-good/10 px-4 py-2 text-good">{ok}</p>}

      {cfg.draftStarted && can && (
        <div className="card p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3 border-gold/40">
          <p className="text-sm max-w-xl">The draft has started, so the squad, pick order and genre rule are locked. The pick timer can still change{isDemo ? '. In the demo you can restart the practice draft and keep every setting.' : '.'}</p>
          {isDemo && <Btn small kind="gold" disabled={busy} onClick={restartDraft}>Restart practice draft</Btn>}
        </div>
      )}

      <section className="card p-3 sm:p-4 flex flex-col gap-4 awning-top pt-5" aria-labelledby="sq">
        <div>
          <h3 id="sq" className="font-display font-semibold text-xl">Squad: a film per genre</h3>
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
                className="size-8 grid place-items-center rounded-md border border-line text-mute hover:text-ink disabled:opacity-30 disabled:cursor-not-allowed">✕</button>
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
        {need > poolSize && <p role="alert" className="text-sm text-bad">This squad needs {need} films across {teams} studios but the pool has {poolSize}. Remove a screen or shrink the bench.</p>}
      </section>

      <section className="card p-3 sm:p-4 grid gap-4 sm:grid-cols-2" aria-labelledby="dr">
        <div className="sm:col-span-2"><h3 id="dr" className="font-display font-semibold text-xl">Draft rules</h3></div>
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
        <Field label="Genre coverage" hint={rules.strictGenres ? 'A pick is refused if it would leave a genre screen impossible to fill. If the board runs out of options, any film is allowed so nobody gets stuck.' : 'Any film at any time. Screens you cannot fill score nothing, so draft carefully.'}>
          <select disabled={lockRules} value={rules.strictGenres ? 'strict' : 'open'} onChange={(e) => setRules({ ...rules, strictGenres: e.target.value === 'strict' })} className={input}>
            <option value="strict">Required: every genre screen must be fillable</option>
            <option value="open">Optional: draft anyone</option>
          </select>
        </Field>
        <Field label="Late drops per manager" hint="After a film's Friday release a manager may drop it until Sunday, and others can claim it until Monday. 0 turns late drops off. Default 2. Can change any time.">
          <input className={input} type="number" min={0} max={6} step={1} disabled={!can} value={rules.lateDropsPerSeason} onChange={(e) => setRules({ ...rules, lateDropsPerSeason: num(e.target.value, 2) })} />
        </Field>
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

      <section className="card p-3 sm:p-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-labelledby="sc">
        <div className="sm:col-span-2 lg:col-span-3">
          <h3 id="sc" className="font-display font-semibold text-xl">League scoring</h3>
          <p className="text-sm text-mute">{cfg.scoringStarted ? 'A weekend has been scored, so scoring is locked for this season.' : 'Changes apply to every weekend, so set them before the first one is scored.'}</p>
        </div>
        <Field label="Box office: $ millions per point" hint="Worldwide gross it takes to earn 1 point">
          <input className={input} type="number" min={1} max={200} step={1} disabled={lockScoring} value={scoring.boDivisor / 1e6} onChange={(e) => setScoring({ ...scoring, boDivisor: num(e.target.value, 20) * 1e6 })} />
        </Field>
        <Field label="Box office points cap per film" hint="Lifetime ceiling for one film">
          <input className={input} type="number" min={5} max={500} step={5} disabled={lockScoring} value={scoring.boCap} onChange={(e) => setScoring({ ...scoring, boCap: num(e.target.value, 50) })} />
        </Field>
        <Field label="Scoring window (weekends)" hint="A film scores on its first N weekends">
          <input className={input} type="number" min={1} max={8} step={1} disabled={lockScoring} value={scoring.windowWeekends} onChange={(e) => setScoring({ ...scoring, windowWeekends: num(e.target.value, 4) })} />
        </Field>
        <Field label="Draw margin (points)" hint="Matchups closer than this are a draw">
          <input className={input} type="number" min={0} max={10} step={0.5} disabled={lockScoring} value={scoring.drawMargin} onChange={(e) => setScoring({ ...scoring, drawMargin: num(e.target.value, 1) })} />
        </Field>
        <Field label="Surprise bonus per 100% beat" hint="Extra points for beating the projected opening">
          <input className={input} type="number" min={0} max={100} step={1} disabled={lockScoring} value={scoring.surpriseFactor} onChange={(e) => setScoring({ ...scoring, surpriseFactor: num(e.target.value, 20) })} />
        </Field>
        <Field label="Surprise bonus cap" hint="Most a film can earn from surprise">
          <input className={input} type="number" min={0} max={50} step={1} disabled={lockScoring} value={scoring.surpriseMax} onChange={(e) => setScoring({ ...scoring, surpriseMax: num(e.target.value, 10) })} />
        </Field>
        <div className="sm:col-span-2 lg:col-span-3 flex flex-col gap-2">
          <span className="label">Scoring emphasis</span>
          <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Scoring emphasis">
            {EMPHASIS.map((e) => (
              <button key={e.id} type="button" role="radio" aria-checked={scoring.emphasis === e.id} disabled={lockScoring} onClick={() => setScoring({ ...scoring, emphasis: e.id })}
                className={`rounded-md border p-2.5 text-left transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${scoring.emphasis === e.id ? 'border-gold bg-gold/10' : 'border-line hover:border-mute'}`}>
                <span className={`block font-semibold ${scoring.emphasis === e.id ? 'text-gold' : ''}`}>{e.name}</span><span className="block text-xs text-mute">{e.hint}</span>
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { resolveRules } from '../lib/types';
import { api, ApiError, setToken } from './api';
import { Btn } from './Atoms';
import { Draft } from './Draft';
import { fmtShort, setSquad } from './format';
import { Hub, type HubTab } from './Hub';
import { Moves } from './Moves';
import { Slate } from './Slate';
import { Loading } from './Loading';
import { Shell } from './Shell';
import type { Route } from './Shell';
import { StudioCard } from './StudioCard';
import { WaitingRoom } from './WaitingRoom';
import { Pickup } from './Pickup';
import { WeekBoard } from './WeekBoard';
import { useProfile } from './useProfile';
import type { RaceView } from '../server/seasonBoard';
import type { PollView } from '../lib/awards';
import type { LeagueState, MatchupView, SlateView, StandingsView } from './types';

type Tab = 'hub' | 'draft' | 'pickup' | 'slate' | 'commish';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const msg = (e: unknown) => (e instanceof ApiError || e instanceof Error ? e.message : 'something went wrong');

/** `live` is set for a real (signed-in) league. Without it, the app runs the shared demo league. */
export function App({ route, go, live }: { route: Tab; go: (r: Route) => void; live?: { leagueId: string; leave: () => void } }) {
  const [leagueId, setLeagueId] = useState<string | null>(null);
  const [isDemo, setIsDemo] = useState(false);
  const [s, setS] = useState<LeagueState | null>(null);
  const [standings, setStandings] = useState<StandingsView | null>(null);
  const [race, setRace] = useState<RaceView | null>(null);
  const [poll, setPoll] = useState<PollView | null>(null);
  const [view, setView] = useState<MatchupView | null>(null);
  const [slate, setSlate] = useState<SlateView | null>(null);
  const tab: Tab = route === 'commish' ? 'hub' : route; // old #commish links open League settings
  const setTab = (t: Tab) => go(t);
  const [hubTab, setHubTab] = useState<HubTab>(route === 'commish' ? 'settings' : 'season');
  useEffect(() => { if (route === 'commish') setHubTab('settings'); }, [route]);
  const [week, setWeek] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [paused, setPaused] = useState(false);
  const pausedLeft = useRef(0);
  const deadline = useRef(Date.now() + 30_000);
  const lastPick = useRef<number | null>(null);
  const weekInit = useRef(false);

  // Share the @handle from this browser's profile with the league, so it can appear on award statuettes.
  const { profile } = useProfile();
  const myHandle = s?.members?.find((m) => m.teamId === s?.me?.id)?.username ?? null;
  useEffect(() => {
    if (!leagueId || !s?.me || !profile?.username || profile.username === myHandle) return;
    api('PATCH', '/api/me', { username: profile.username }).then(() => loadState(leagueId)).catch(() => { /* not shared: awards fall back to the studio name */ });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leagueId, s?.me?.id, profile?.username, myHandle]);
  const loadState = useCallback(async (id: string) => { const next = await api<LeagueState>('GET', `/api/leagues/${id}/state`); setS(next); return next; }, []);
  const loadStandings = useCallback(async (id: string) => setStandings(await api<StandingsView>('GET', `/api/leagues/${id}/standings`)), []);
  const loadRace = useCallback(async (id: string) => { try { setRace(await api<RaceView>('GET', `/api/leagues/${id}/race`)); } catch (e) { setError(msg(e)); } }, []);
  const loadPoll = useCallback(async (id: string) => { try { setPoll(await api<PollView>('GET', `/api/leagues/${id}/poll`)); } catch (e) { setError(msg(e)); } }, []);
  const loadView = useCallback(async (id: string, w: number) => { try { setView(await api<MatchupView>('GET', `/api/leagues/${id}/matchups/${w}`)); } catch (e) { setError(msg(e)); } }, []);
  const loadSlate = useCallback(async (id: string) => { try { setSlate(await api<SlateView>('GET', `/api/leagues/${id}/slate`)); } catch (e) { setError(msg(e)); } }, []);

  const bootstrap = useCallback(async () => {
    if (live) { setIsDemo(false); setLeagueId(live.leagueId); return; }
    const boot = await api<{ leagueId: string; token: string }>('GET', '/api/dev/bootstrap').catch(() => null);
    if (!boot) { setFatal('The demo league is not available on this server. Use Sign in from the home page to open your leagues.'); return; }
    setToken(boot.token); setIsDemo(true); setLeagueId(boot.leagueId);
  }, [live]);
  useEffect(() => { bootstrap().catch((e) => setFatal(msg(e))); }, [bootstrap]);
  useEffect(() => { if (leagueId) loadState(leagueId).catch((e) => setFatal(msg(e))); }, [leagueId, loadState]);
  // In a real league waiting to start, watch for new studios joining and for the Head of Production opening the draft.
  const waiting = !!live && !!s && !s.season;
  const wasWaiting = useRef(false);
  useEffect(() => { // when the Head of Production opens the draft, everyone waiting lands in the greenlight room
    if (waiting) wasWaiting.current = true;
    else if (wasWaiting.current && s?.season) { wasWaiting.current = false; go('draft'); }
  }, [waiting, s?.season, go]);
  useEffect(() => {
    if (!waiting || !leagueId) return;
    const t = setInterval(() => { loadState(leagueId).catch(() => {}); }, 5000);
    return () => clearInterval(t);
  }, [waiting, leagueId, loadState]);

  const rules = resolveRules(s?.league);
  const pickupLeague = rules.format === 'pickup';
  const PICK_SECS = rules.pickSeconds;
  setSquad(rules.squad);
  const draft = s?.draft;
  const drafted = !!draft?.complete;
  const meId = s?.me?.id ?? null;
  const myTurn = !!draft && !draft.complete && draft.onTheClock === meId;

  useEffect(() => { if (draft && lastPick.current !== draft.picks.length) { lastPick.current = draft.picks.length; deadline.current = Date.now() + PICK_SECS * 1000; } }, [draft, PICK_SECS]);
  const togglePause = () => {
    if (!paused) { pausedLeft.current = Math.max(0, deadline.current - Date.now()); setPaused(true); }
    else { deadline.current = Date.now() + pausedLeft.current; setNow(Date.now()); setPaused(false); }
  };
  useEffect(() => { if (drafted) return; const id = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(id); }, [drafted]);

  const guard = useCallback(async (fn: () => Promise<unknown>) => {
    setBusy(true); setError(null);
    try { await fn(); } catch (e) { setError(msg(e)); } finally { setBusy(false); }
  }, []);

  // Other studios: bots pick in demo mode; otherwise poll for other managers' picks.
  useEffect(() => {
    if (!leagueId || !draft || draft.complete || myTurn || paused) return;
    const t = setTimeout(async () => {
      try { if (isDemo) await api('POST', '/api/dev/bots'); await loadState(leagueId); } catch (e) { setError(msg(e)); }
    }, isDemo ? 650 + Math.random() * 600 : 3000);
    return () => clearTimeout(t);
  }, [leagueId, draft, myTurn, isDemo, loadState, paused]);

  // Auto-pick for me when my clock runs out.
  useEffect(() => {
    if (!leagueId || !myTurn || paused) return;
    const t = setTimeout(() => { guard(async () => { await api('POST', `/api/leagues/${leagueId}/draft/autopick`); await loadState(leagueId); }); }, Math.max(0, deadline.current - Date.now()) + 50);
    return () => clearTimeout(t);
  }, [leagueId, myTurn, draft?.picks.length, guard, loadState, paused]);

  const pick = (movieId: string) => guard(async () => { await api('POST', `/api/leagues/${leagueId}/draft/pick`, { movieId }); await loadState(leagueId!); });
  const autoPickMe = () => guard(async () => { await api('POST', `/api/leagues/${leagueId}/draft/autopick`); await loadState(leagueId!); });
  const draftRest = () => guard(async () => {
    for (let i = 0; i < 80; i++) {
      const cur = await loadState(leagueId!);
      if (!cur.draft || cur.draft.complete) break;
      if (cur.draft.onTheClock === cur.me?.id) await api('POST', `/api/leagues/${leagueId}/draft/autopick`);
      else if (isDemo) await api('POST', '/api/dev/bots');
      else break;
    }
    await loadState(leagueId!);
  });

  // Scores, matchup and slate load once the draft is done and refresh after anything that changes them.
  const refreshScores = useCallback(async () => {
    if (!leagueId) return;
    await Promise.all([loadStandings(leagueId), loadRace(leagueId), loadPoll(leagueId), loadSlate(leagueId)]);
    setScoreTick((t) => t + 1);
  }, [leagueId, loadStandings, loadRace, loadPoll, loadSlate]);
  useEffect(() => { if (leagueId && drafted) refreshScores(); }, [leagueId, drafted, refreshScores]);
  // Pickup leagues show one weekend ranked across the whole league on the league page.
  const [scoreTick, setScoreTick] = useState(0);
  useEffect(() => { if (leagueId && drafted && pickupLeague) loadView(leagueId, week); }, [leagueId, drafted, pickupLeague, week, loadView, scoreTick]);
  useEffect(() => {
    if (drafted && !weekInit.current && s?.matchweeks) { const first = s.matchweeks.find((m) => m.status === 'open'); if (first) { setWeek(first.idx + 1); weekInit.current = true; } }
  }, [drafted, s?.matchweeks]);

  const simWeek = () => guard(async () => { const r = await api<{ simulated: number | null }>('POST', '/api/dev/sim-week'); await loadState(leagueId!); if (r.simulated) setWeek(r.simulated); await refreshScores(); });
  const simToEnd = () => guard(async () => {
    let last = 0;
    for (let i = 0; i < 40; i++) { const r = await api<{ simulated: number | null }>('POST', '/api/dev/sim-week'); if (r.simulated === null) break; last = r.simulated; await sleep(10); }
    await loadState(leagueId!); if (last) setWeek(last); await refreshScores();
  });
  const resetDemo = (fresh = true, stay = false) => guard(async () => {
    await api('POST', `/api/dev/reset${fresh ? '?fresh=1' : ''}`);
    // A restart that keeps your settings comes back paused, so you can tweak rules before the bots start picking.
    pausedLeft.current = PICK_SECS * 1000; setPaused(!fresh);
    setS(null); setStandings(null); setRace(null); setPoll(null); setView(null); setSlate(null); weekInit.current = false; lastPick.current = null; setWeek(1); if (!stay) setTab('draft');
    await bootstrap();
    await loadState(leagueId!); // the rebuilt league can reuse the same id, so reload explicitly
  });
  const saveLineup = (slots: Record<string, string>, bench: string[]) => guard(async () => {
    await api('PUT', `/api/teams/${s!.me!.id}/lineup`, { slots, bench });
    await loadState(leagueId!); await refreshScores();
  });
  const moveRelease = (movieId: string, restore: boolean) => guard(async () => {
    await api('POST', '/api/dev/postpone', { movieId, restore, days: 21 });
    await loadState(leagueId!); await refreshScores();
  });

  if (fatal) return <main className="max-w-xl mx-auto mt-16 px-4"><div className="card p-6"><h1 className="hd text-4xl">Studio Head</h1><p className="text-mute mt-2">{fatal}</p>{live && <div className="mt-4"><Btn small onClick={live.leave}>Back to your leagues</Btn></div>}</div></main>;
  if (!s) return <Loading label="Loading the league…" />;
  if (!s.season || !draft) {
    if (!live) return <Loading label="Loading the league…" />;
    return (
      <Shell route={tab} go={go} title="The waiting room"
        sidebarTop={<div className="rounded-md border border-line bg-panel2 px-3 py-2"><p className="label !text-gold">Studio head</p><p className="font-display font-semibold leading-tight clamp1">{s.me?.name ?? 'Your Studio'}</p><p className="text-[11px] text-mute clamp1">{s.league.name}</p></div>}
        sidebarBottom={<Btn small onClick={live.leave}>All my leagues</Btn>}>
        <WaitingRoom s={s} leagueId={leagueId!} reload={() => loadState(leagueId!)} />
      </Shell>
    );
  }

  const left = paused ? pausedLeft.current : deadline.current - now;
  const secs = Math.max(0, Math.ceil(left / 1000));
  const pct = Math.max(0, Math.min(100, (left / (PICK_SECS * 1000)) * 100));
  const total = s.season.matchweeks;
  const played = standings?.playedWeeks ?? 0;
  const nextOpen = s.matchweeks?.find((m) => m.status === 'open') ?? null;
  const demoBar = isDemo && (
    <div className="flex flex-wrap gap-2">
      {!drafted && <Btn small kind={paused ? 'gold' : undefined} onClick={togglePause}>{paused ? 'Resume draft' : 'Pause draft'}</Btn>}
      <Btn small kind="gold" disabled={!drafted || busy || !nextOpen} onClick={simWeek}>Simulate next weekend{nextOpen ? ` · wk ${nextOpen.idx + 1}` : ''}</Btn>
      <Btn small disabled={!drafted || busy || !nextOpen} onClick={simToEnd}>Sim to end</Btn>
      <Btn small disabled={busy} onClick={() => resetDemo(false)}>Restart practice draft</Btn>
      <Btn small disabled={busy} onClick={() => resetDemo(true)}>Reset all settings</Btn>
    </div>
  );

  const title = tab === 'hub' ? (hubTab === 'rules' ? 'Rules & scoring' : hubTab === 'settings' ? 'League settings' : pickupLeague ? 'The league table' : 'The season race & opening night') : tab === 'draft' ? 'The greenlight room' : tab === 'pickup' ? 'The pickup' : pickupLeague ? 'My discography' : 'My release slate';
  return (
    <Shell route={tab} go={go} disabled={pickupLeague ? (drafted ? [] : ['slate', 'pickup']) : drafted ? ['pickup'] : ['slate', 'pickup']} title={title}
      mobileInfo={<p className="text-xs text-mute num">{drafted ? `Week ${Math.min(played + 1, total)} of ${total}` : `Pick ${Math.min(draft.picks.length + 1, draft.total)} of ${draft.total}`}</p>}
      sidebarTop={<>
        <div className="rounded-md border border-line bg-panel2 px-3 py-2">
          <p className="label !text-gold">Studio head</p>
          <p className="font-display font-semibold leading-tight clamp1">{s.me?.name ?? 'Your Studio'}</p>
          <p className="text-[11px] text-mute clamp1">{s.league.name}</p>
        </div>
        <div>
          <p className="label mb-1.5">Season 1 · {drafted ? `week ${Math.min(played + 1, total)} of ${total}` : 'casting'}</p>
          <div className="h-1.5 rounded bg-ink/10 overflow-hidden"><div className="h-full bg-gold transition-[width] duration-300" style={{ width: `${drafted ? (played / total) * 100 : (draft.picks.length / draft.total) * 100}%` }} /></div>
          <p className="text-xs text-mute mt-1.5 num">{drafted ? `${fmtShort(s.season.startWeekend)} → ${fmtShort(s.matchweeks?.at(-1)?.weekendStart ?? s.season.startWeekend)}` : `${draft.picks.length} of ${draft.total} picks`}</p>
        </div>
      </>}
      sidebarBottom={isDemo ? <div className="flex flex-col gap-2"><p className="label">Demo controls</p>{demoBar}<p className="text-[11px] text-mute">Simulated results. Data resets when the server restarts.</p></div> : live ? <Btn small onClick={live.leave}>All my leagues</Btn> : undefined}
      footer={<footer className="text-xs text-mute leading-relaxed border-t border-line pt-3 max-w-3xl">
        {isDemo ? 'Local demo: data lives in memory and resets when the server restarts. ' : ''}{isDemo ? 'Release dates, studios and credits are compiled from Wikipedia (CC BY-SA 4.0) as of Dec 14, 2026, and dates can still move. Opening projections are illustrative demo estimates, not box-office forecasts. These films have not opened, so every box-office, critic and audience number after the draft is simulated.' : 'Release dates, studios and credits are compiled from Wikipedia (CC BY-SA 4.0) and TMDB, and can still move. Box-office and review numbers are entered by your Head of Production.'} See Credits & data at the bottom of the page.
      </footer>}>
      {isDemo && <p className="-mt-6 sm:-mt-10 flex flex-wrap items-baseline gap-x-3 gap-y-1"><span className="stamp text-[15px] !text-gold">Practice league</span><span className="aside !text-[16px]">You’re playing against bots with simulated results. Sign in to start a real league with friends.</span></p>}
      {error && tab !== 'slate' && <p role="alert" className="rounded-lg border border-bad/40 bg-bad/10 px-4 py-2 text-bad">{error}</p>}

      {tab === 'hub' && <Hub board={pickupLeague && drafted ? <WeekBoard s={s} standings={standings} view={view} week={week} setWeek={setWeek} /> : undefined} s={s} race={race} poll={poll} drafted={drafted} tab={hubTab} setTab={setHubTab} leagueId={leagueId!} isDemo={isDemo} reload={() => loadState(leagueId!)} restartDraft={() => resetDemo(false, true)} goDraft={() => setTab('draft')} />}
      {tab === 'draft' && <Draft paused={paused} togglePause={togglePause} pickSeconds={PICK_SECS} isDemo={isDemo} s={s} secs={secs} pct={pct} busy={busy} pick={pick} autoPickMe={autoPickMe} draftRest={draftRest} goHub={() => { setHubTab('season'); setTab('hub'); }} goRules={() => { setHubTab('rules'); setTab('hub'); }} goSettings={() => { setHubTab('settings'); setTab('hub'); }} />}
      {tab === 'pickup' && drafted && pickupLeague && <Pickup leagueId={leagueId!} refreshKey={played} onChange={() => { loadState(leagueId!); refreshScores(); }} />}
      {tab === 'pickup' && (!drafted || !pickupLeague) && <div className="card p-8 text-center text-mute">{pickupLeague ? 'The weekly pickup opens once the draft is done.' : 'This league plays the classic format, with genre screens and a bench, so it has no weekly pickup.'}</div>}
      {tab === 'slate' && drafted && pickupLeague && <Slate s={s} slate={slate} isDemo={isDemo} busy={busy} error={error} saveLineup={saveLineup} moveRelease={moveRelease} discography />}
      {tab === 'slate' && drafted && !pickupLeague && <><Slate s={s} slate={slate} isDemo={isDemo} busy={busy} error={error} saveLineup={saveLineup} moveRelease={moveRelease} /><Moves leagueId={leagueId!} onChange={refreshScores} /></>}
      {tab === 'slate' && !drafted && <div className="card p-8 text-center text-mute">Finish the draft to unlock this screen. <Btn small onClick={() => setTab('draft')}>Back to the draft</Btn></div>}
      {isDemo && tab === 'hub' && <div className="lg:hidden flex flex-col gap-2 border-t border-line pt-4"><p className="label">Demo controls</p>{demoBar}</div>}
    </Shell>
  );
}

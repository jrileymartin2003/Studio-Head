'use client';
import { useEffect, useState } from 'react';
import { App } from './App';
import { api } from './api';
import { useAuth } from './Auth';
import { Btn } from './Atoms';
import { Loading } from './Loading';
import { Lobby } from './Lobby';
import { Shell, type Route } from './Shell';
import { SignIn } from './SignIn';

// The league you last had open, remembered per account so a shared browser never opens someone else's league.
const lastKey = (userId: string) => `studiohead.lastLeague.v1.${userId}`;
const readLast = (userId: string | undefined): string | null => { try { return userId ? localStorage.getItem(lastKey(userId)) : null; } catch { return null; } };
const writeLast = (userId: string | undefined, id: string | null) => {
  try { if (!userId) return; if (id) localStorage.setItem(lastKey(userId), id); else localStorage.removeItem(lastKey(userId)); } catch { /* storage unavailable */ }
};

type Tab = 'hub' | 'draft' | 'pickup' | 'slate' | 'commish';

/**
 * The front door to The Studio. A server without Supabase runs the shared demo league straight away. A real server asks you
 * to sign in, then shows your leagues (or an invite you followed), and opens the one you pick.
 */
export function StudioGate({ route, go, joinId }: { route: Tab; go: (r: Route) => void; joinId: string | null }) {
  const auth = useAuth();
  const [mode, setMode] = useState<'checking' | 'demo' | 'live'>('checking');
  const [fault, setFault] = useState<string | null>(null);
  const [leagueId, setLeagueId] = useState<string | null>(null);

  useEffect(() => {
    api<{ demo: boolean }>('GET', '/api/health').then((h) => setMode(h.demo ? 'demo' : 'live'))
      .catch((e) => setFault(e instanceof Error ? e.message : 'could not reach the server'));
  }, []);
  useEffect(() => { if (mode === 'live' && !joinId) setLeagueId(readLast(auth.user?.id)); }, [mode, joinId, auth.user?.id]);

  const open = (id: string) => { writeLast(auth.user?.id, id); setLeagueId(id); if (joinId) window.location.hash = route; };
  const leave = () => { writeLast(auth.user?.id, null); setLeagueId(null); };

  if (fault) return <Frame route={route} go={go} title="The studio"><div className="card p-6 text-mute">{fault} <Btn small onClick={() => window.location.reload()}>Try again</Btn></div></Frame>;
  if (mode === 'checking') return <Loading label="Opening the studio…" />;
  if (mode === 'demo') return <App route={route} go={go} />;

  if (!auth.configured) return <Frame route={route} go={go} title="Studio doors"><div className="card p-6 text-mute max-w-xl">Real leagues need sign-in, which isn’t switched on for this site yet. The Daily Matinee games and Cinema club work without it.</div></Frame>;
  if (!auth.ready) return <Loading label="Checking your pass…" />;
  if (!auth.user) {
    return (
      <Frame route={route} go={go} title={joinId ? 'You’re invited' : 'Sign in'}>
        <SignIn next={joinId ? `join=${joinId}` : route} note={joinId ? 'Sign in (or make an account) to pick your studio name and join this league.' : undefined} />
      </Frame>
    );
  }
  if (!leagueId) return <Frame route={route} go={go} title="Your leagues"><Lobby joinId={joinId} onOpen={open} onJoined={() => { if (joinId) window.location.hash = route; }} /></Frame>;
  return <App key={leagueId} route={route} go={go} live={{ leagueId, leave }} />;
}

function Frame({ route, go, title, children }: { route: Tab; go: (r: Route) => void; title: string; children: React.ReactNode }) {
  return <Shell route={route === 'commish' ? 'hub' : route} go={go} title={title}>{children}</Shell>;
}

'use client';
import { useCallback, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { AuthProvider } from './Auth';
import { ClubApp } from './club/ClubApp';
import type { ClubRoute } from './club/ClubApp';
import { isStudio, Shell } from './Shell';
import { SignIn } from './SignIn';
import { StudioGate } from './StudioGate';
import { useAuth } from './Auth';
import dynamic from 'next/dynamic';
// Loaded on demand so the big film list stays out of the other pages.
const GamesApp = dynamic(() => import('./games/GamesApp').then((m) => m.GamesApp), { ssr: false, loading: () => <Loading label="Setting up the matinee…" /> });
import { Loading } from './Loading';
import { Faq } from './Faq';
import { Home } from './Home';
import { SmoothScroll, scrollToTop } from './motion/SmoothScroll';
import { ProfileApp } from './profile/ProfileApp';
import type { Route } from './Shell';

const ROUTES: Route[] = ['home', 'hub', 'draft', 'pickup', 'slate', 'commish', 'profile', 'diary', 'watchlist', 'top10', 'discover', 'stats', 'compare', 'matinee', 'signin'];
type Loc = { route: Route; payload: string | null; join: string | null };
const fromHash = (): Loc => {
  const raw = window.location.hash.slice(1);
  if (raw.startsWith('p=')) return { route: 'profile', payload: raw.slice(2), join: null }; // a shared profile link
  if (raw.startsWith('join=')) return { route: 'hub', payload: null, join: raw.slice(5) || null }; // a league invite link
  return { route: ROUTES.includes(raw as Route) ? (raw as Route) : 'home', payload: null, join: null };
};

/** One app, one sidebar: The Studio (fantasy league) and Cinema club. The URL hash keeps your place on refresh. */
export function Root() {
  return <SmoothScroll><AuthProvider><Routes /><Faq /></AuthProvider></SmoothScroll>;
}

function SignInPage({ go }: { go: (r: Route) => void }) {
  const auth = useAuth();
  return (
    <Shell route="signin" go={go} title="Sign in">
      {auth.user ? <div className="card p-6 max-w-md"><p>You’re signed in as <b>{auth.user.email ?? 'your account'}</b>.</p><button type="button" className="pill bg-ink text-bg px-5 py-2.5 font-medium text-sm mt-4" onClick={() => go('hub')}>Open The Studio</button></div> : <SignIn next="hub" />}
    </Shell>
  );
}

function Routes() {
  const [loc, setLoc] = useState<Loc | null>(null);
  useEffect(() => {
    setLoc(fromHash());
    const on = () => setLoc(fromHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  // Route changes turn the page: a View Transition when the browser has one, an instant swap otherwise.
  const go = useCallback((r: Route) => {
    const turn = () => { window.location.hash = r; setLoc(fromHash()); scrollToTop(); };
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
    if (doc.startViewTransition && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) doc.startViewTransition(() => flushSync(turn));
    else turn();
  }, []);
  if (!loc) return null;
  const { route, payload, join } = loc;
  if (route === 'home') return <Home go={go} />;
  if (route === 'signin') return <SignInPage go={go} />;
  if (route === 'profile') return <ProfileApp go={go} payload={payload} />;
  if (route === 'matinee') return <GamesApp go={go} />;
  return isStudio(route) ? <StudioGate route={route as 'hub' | 'draft' | 'pickup' | 'slate' | 'commish'} go={go} joinId={join} /> : <ClubApp route={route as ClubRoute} go={go} />;
}

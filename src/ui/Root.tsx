'use client';
import { useCallback, useEffect, useState } from 'react';
import { App } from './App';
import { ClubApp } from './club/ClubApp';
import type { ClubRoute } from './club/ClubApp';
import { isStudio } from './Shell';
import dynamic from 'next/dynamic';
// Loaded on demand so the big film list stays out of the other pages.
const GamesApp = dynamic(() => import('./games/GamesApp').then((m) => m.GamesApp), { ssr: false, loading: () => <Loading label="Setting up the matinee…" /> });
import { Loading } from './Loading';
import { Faq } from './Faq';
import { Home } from './Home';
import { ProfileApp } from './profile/ProfileApp';
import type { Route } from './Shell';

const ROUTES: Route[] = ['home', 'hub', 'draft', 'slate', 'commish', 'profile', 'diary', 'watchlist', 'top10', 'discover', 'stats', 'compare', 'matinee'];
const fromHash = (): { route: Route; payload: string | null } => {
  const raw = window.location.hash.slice(1);
  if (raw.startsWith('p=')) return { route: 'profile', payload: raw.slice(2) }; // a shared profile link
  return { route: ROUTES.includes(raw as Route) ? (raw as Route) : 'home', payload: null };
};

/** One app, one sidebar: The Studio (fantasy league) and Cinema club. The URL hash keeps your place on refresh. */
export function Root() {
  return <><Routes /><Faq /></>;
}

function Routes() {
  const [loc, setLoc] = useState<{ route: Route; payload: string | null } | null>(null);
  useEffect(() => {
    setLoc(fromHash());
    const on = () => setLoc(fromHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const go = useCallback((r: Route) => { window.location.hash = r; window.scrollTo(0, 0); }, []);
  if (!loc) return null;
  const { route, payload } = loc;
  if (route === 'home') return <Home go={go} />;
  if (route === 'profile') return <ProfileApp go={go} payload={payload} />;
  if (route === 'matinee') return <GamesApp go={go} />;
  return isStudio(route) ? <App route={route as 'hub' | 'draft' | 'slate' | 'commish'} go={go} /> : <ClubApp route={route as ClubRoute} go={go} />;
}

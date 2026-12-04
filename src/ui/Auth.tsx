'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { setToken } from './api';
import { authConfigured, supabaseBrowser } from './authClient';

export interface AuthState {
  /** Sign-in is set up on this deployment. */
  configured: boolean;
  /** The saved session has been checked. */
  ready: boolean;
  user: { id: string; email: string | null } | null;
  signOut: () => Promise<void>;
}
const Ctx = createContext<AuthState>({ configured: false, ready: true, user: null, signOut: async () => {} });
export const useAuth = () => useContext(Ctx);

// Where to land after the sign-in finishes. An emailed link opens a new tab, so this lives in localStorage rather than session storage.
const NEXT_KEY = 'studiohead.afterSignIn';
export function rememberNext(hash: string) { try { localStorage.setItem(NEXT_KEY, hash); } catch { /* storage unavailable */ } }
function takeNext(): string | null {
  try { const v = localStorage.getItem(NEXT_KEY); localStorage.removeItem(NEXT_KEY); return v; } catch { return null; }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(!authConfigured);
  const [user, setUser] = useState<AuthState['user']>(null);

  useEffect(() => {
    const sb = supabaseBrowser();
    if (!sb) return;
    let alive = true;
    const apply = (session: { access_token: string; user: { id: string; email?: string | null } } | null) => {
      setToken(session?.access_token ?? ''); // every API call carries this token; refreshes arrive through the listener below
      setUser((prev) => {
        const next = session?.user ? { id: session.user.id, email: session.user.email ?? null } : null;
        return prev?.id === next?.id && prev?.email === next?.email ? prev : next;
      });
      setReady(true);
    };
    sb.auth.getSession().then(({ data }) => { if (alive) apply(data.session); });
    const { data } = sb.auth.onAuthStateChange((event, session) => {
      apply(session);
      if (event === 'SIGNED_IN') {
        const next = takeNext() ?? (window.location.hash === '#signin' ? 'hub' : null);
        if (next) window.location.hash = next;
      }
    });
    return () => { alive = false; data.subscription.unsubscribe(); };
  }, []);

  const signOut = useCallback(async () => {
    await supabaseBrowser()?.auth.signOut();
    setToken('');
    setUser(null);
    window.location.hash = 'home';
  }, []);

  const value = useMemo<AuthState>(() => ({ configured: authConfigured, ready, user, signOut }), [ready, user, signOut]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

'use client';
import { useState } from 'react';
import { rememberNext } from './Auth';
import { googleEnabled, supabaseBrowser } from './authClient';

const field = 'rounded-md border border-line bg-panel2 px-3 py-2 w-full';
const alertCls = 'rounded-lg border border-bad/40 bg-bad/10 px-4 py-2 text-bad text-sm';

/** Email link, email and password, or Google. `next` is the hash to open once you are in (for example an invite). */
export function SignIn({ next, note }: { next?: string; note?: string }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'link' | 'password'>('link');
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const sb = supabaseBrowser();
  if (!sb) return <p className={alertCls}>Sign-in is not set up on this site yet.</p>;
  const redirectTo = window.location.origin;

  const run = async (fn: () => Promise<{ error: { message: string } | null; notice?: string }>) => {
    setBusy(true); setError(null); setNotice(null);
    if (next) rememberNext(next);
    try {
      const r = await fn();
      if (r.error) setError(r.error.message); else if (r.notice) setNotice(r.notice);
    } catch (e) { setError(e instanceof Error ? e.message : 'something went wrong'); } finally { setBusy(false); }
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const address = email.trim();
    if (!address) return setError('Enter your email address.');
    if (mode === 'link') {
      return run(async () => {
        const { error: err } = await sb.auth.signInWithOtp({ email: address, options: { emailRedirectTo: redirectTo, shouldCreateUser: true } });
        return { error: err, notice: `We sent a sign-in link to ${address}. Open it on this device to finish.` };
      });
    }
    if (password.length < 8) return setError('Use a password of at least 8 characters.');
    return run(async () => {
      if (creating) {
        const { data, error: err } = await sb.auth.signUp({ email: address, password, options: { emailRedirectTo: redirectTo } });
        return { error: err, notice: data.session ? undefined : `Almost there: we sent a confirmation link to ${address}.` };
      }
      const { error: err } = await sb.auth.signInWithPassword({ email: address, password });
      return { error: err };
    });
  };
  const google = () => run(async () => {
    const { error: err } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
    return { error: err };
  });

  return (
    <div className="card p-6 sm:p-8 max-w-md w-full mx-auto flex flex-col gap-4">
      <div>
        <h2 className="hd text-4xl">Sign in to <span className="accent-gold">play</span></h2>
        <p className="text-sm text-mute mt-2">{note ?? 'An account saves your studios and lets friends join your league. The games, Cinema club and your profile work without one.'}</p>
      </div>
      {googleEnabled && (
        <>
          <button type="button" disabled={busy} onClick={google} className="pill border border-line bg-panel2 px-4 py-2.5 font-semibold text-sm hover:border-mute disabled:opacity-50">Continue with Google</button>
          <p className="label text-center">or use your email</p>
        </>
      )}
      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        <label className="flex flex-col gap-1.5 text-sm"><span className="label">Email</span>
          <input type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} className={field} placeholder="you@example.com" required />
        </label>
        {mode === 'password' && (
          <label className="flex flex-col gap-1.5 text-sm"><span className="label">Password</span>
            <input type="password" autoComplete={creating ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} className={field} minLength={8} required />
          </label>
        )}
        <button type="submit" disabled={busy} className="pill bg-gold text-[color:var(--on-gold)] px-5 py-2.5 font-semibold text-sm transition-[filter] hover:brightness-110 disabled:opacity-50">
          {busy ? 'One moment…' : mode === 'link' ? 'Email me a sign-in link' : creating ? 'Create my account' : 'Sign in'}
        </button>
      </form>
      <p className="text-xs text-mute leading-relaxed">By continuing, you confirm you are 13 or older and agree to the <a href="/terms" target="_blank" className="underline underline-offset-2 hover:text-ink">Terms of Use</a> and <a href="/privacy" target="_blank" className="underline underline-offset-2 hover:text-ink">Privacy Policy</a>. Studio Head is free and uses play money only.</p>
      {error && <p role="alert" className={alertCls}>{error}</p>}
      {notice && <p role="status" className="rounded-lg border border-gold/40 bg-gold/10 px-4 py-2 text-sm">{notice}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-mute">
        <button type="button" className="underline underline-offset-2 hover:text-ink" onClick={() => { setMode(mode === 'link' ? 'password' : 'link'); setError(null); setNotice(null); }}>
          {mode === 'link' ? 'Use a password instead' : 'Email me a link instead'}
        </button>
        {mode === 'password' && (
          <button type="button" className="underline underline-offset-2 hover:text-ink" onClick={() => { setCreating(!creating); setError(null); }}>
            {creating ? 'I already have an account' : 'Create an account'}
          </button>
        )}
      </div>
    </div>
  );
}

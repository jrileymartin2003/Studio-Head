// The browser's Supabase client, used only for signing in. It needs the project's public URL and anon key (safe to expose;
// the secret service-role key stays on the server). When they are not set the app shows no sign-in and runs as before.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// These must be written out in full so Next.js can inline them at build time.
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const authConfigured = !!URL && !!ANON;
/** Show the "Continue with Google" button. Turn it on only after enabling the Google provider in Supabase. */
export const googleEnabled = process.env.NEXT_PUBLIC_AUTH_GOOGLE === '1';

let client: SupabaseClient | null = null;
export function supabaseBrowser(): SupabaseClient | null {
  if (!authConfigured) return null;
  // PKCE keeps the session out of the URL hash, which the app's hash router uses for page names.
  return (client ??= createClient(URL!, ANON!, { auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }));
}

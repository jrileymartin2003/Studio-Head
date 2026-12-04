// Who may change numbers that every league scores from. Weekend grosses and review scores are stored once per film, not per league,
// so on a real server only the site owner can enter them; a league commissioner could otherwise change another league's scores.
import { isDevMode } from './dev';

/** Demo mode (no Supabase): everyone. Otherwise only the Supabase user ids listed in ADMIN_USER_IDS (comma separated). */
export function isSiteAdmin(userId: string): boolean {
  if (isDevMode()) return true;
  return (process.env.ADMIN_USER_IDS ?? '').split(',').map((s) => s.trim()).filter(Boolean).includes(userId);
}

// Two kinds of caller: Vercel Cron (shared secret) and signed-in users (Supabase JWT).
import { timingSafeEqual } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { HttpError } from './errors';

/** Vercel Cron sends `Authorization: Bearer $CRON_SECRET` when the CRON_SECRET env var is set on the project. */
export function verifyCronRequest(req: Request, secret = process.env.CRON_SECRET): void {
  if (!secret) throw new HttpError(500, 'CRON_SECRET is not configured');
  const header = req.headers.get('authorization') ?? '';
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw new HttpError(401, 'unauthorized');
}

export type UserResolver = (req: Request) => Promise<string>;

/** Resolves the Supabase user id from the request's bearer JWT. Throws 401 when missing or invalid. */
export function supabaseUserResolver(url = process.env.SUPABASE_URL!, serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!): UserResolver {
  const client = createClient(url, serviceKey, { auth: { persistSession: false } });
  return async (req) => {
    const m = /^Bearer (.+)$/i.exec(req.headers.get('authorization') ?? '');
    if (!m) throw new HttpError(401, 'missing bearer token');
    const { data, error } = await client.auth.getUser(m[1]);
    if (error || !data.user) throw new HttpError(401, 'invalid token');
    return data.user.id;
  };
}

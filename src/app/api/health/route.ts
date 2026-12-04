// GET /api/health  liveness check for the hosting platform. `demo` tells the app whether this server runs the shared demo league (no Supabase) or real leagues.
import { isDevMode } from '../../../server/dev';

export const dynamic = 'force-dynamic';
export async function GET(): Promise<Response> { return Response.json({ ok: true, demo: isDevMode() }); }

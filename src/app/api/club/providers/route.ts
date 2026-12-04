// GET /api/club/providers?id=603&region=US  where to stream, rent or buy a film (TMDB / JustWatch data).
import { clubEnv } from '../../../../server/club';
import { fetchWatch } from '../../../../server/watch';
import { isRegion } from '../../../../lib/watch';
import { errorResponse } from '../../../../server/errors';

export const dynamic = 'force-dynamic';

export async function GET(req: Request): Promise<Response> {
  try {
    const sp = new URL(req.url).searchParams;
    const env = clubEnv();
    if (!env.tmdbToken) return Response.json({ available: false, watch: null });
    const region = (sp.get('region') ?? 'US').toUpperCase();
    return Response.json({ available: true, watch: await fetchWatch(Number(sp.get('id')), isRegion(region) ? region : 'US', env) });
  } catch (e) {
    return errorResponse(e);
  }
}

// GET /api/club/details?ids=1,2,3  cast, director, studio and genres for TMDB film ids (max 30). Local-prototype route: no sign-in yet.
import { clubEnv, fetchDetails } from '../../../../server/club';
import { errorResponse } from '../../../../server/errors';

export const dynamic = 'force-dynamic';

export async function GET(req: Request): Promise<Response> {
  try {
    const raw = new URL(req.url).searchParams.get('ids') ?? '';
    const ids = raw.split(',').map((x) => Number(x)).filter((n) => Number.isInteger(n) && n > 0).slice(0, 30);
    const env = clubEnv();
    if (!env.tmdbToken) return Response.json({ details: {}, available: false });
    return Response.json({ details: await fetchDetails(ids, env), available: true });
  } catch (e) {
    return errorResponse(e);
  }
}

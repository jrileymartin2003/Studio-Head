// GET /api/games/poster?title=Heat&year=1995  TMDB poster path for the Poster Zoom game.
import { clubEnv } from '../../../../server/club';
import { movieFor } from '../../../../server/games';
import { errorResponse } from '../../../../server/errors';

export const dynamic = 'force-dynamic';

export async function GET(req: Request): Promise<Response> {
  try {
    const sp = new URL(req.url).searchParams;
    const env = clubEnv();
    if (!env.tmdbToken) return Response.json({ available: false, posterPath: null, movie: null });
    const movie = await movieFor((sp.get('title') ?? '').slice(0, 120), (sp.get('year') ?? '').slice(0, 4), env);
    return Response.json({ available: true, posterPath: movie?.posterPath ?? null, movie });
  } catch (e) {
    return errorResponse(e);
  }
}

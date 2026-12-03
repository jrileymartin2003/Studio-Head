// GET /api/games/film?q=title            matching movies (live TMDB search)
// GET /api/games/film?id=123             billed cast of one movie
// GET /api/games/film?title=T&year=Y     billed cast of the best match
// GET /api/games/film?id=123&facts=1     year, cast, director, studio, gross and genre (Guess Who)
import { clubEnv } from '../../../../server/club';
import { filmCast, filmFacts, filmSearch } from '../../../../server/games';
import { errorResponse } from '../../../../server/errors';

export const dynamic = 'force-dynamic';

export async function GET(req: Request): Promise<Response> {
  try {
    const sp = new URL(req.url).searchParams;
    const env = clubEnv();
    if (!env.tmdbToken) return Response.json({ available: false, results: [], film: null });
    const id = Number(sp.get('id'));
    if (sp.get('q') !== null) return Response.json({ available: true, results: await filmSearch(sp.get('q') ?? '', env) });
    if (sp.get('facts') === '1') return Response.json({ available: true, facts: await filmFacts(id, env, undefined, undefined, sp.get('loose') === '1') });
    const year = Number(sp.get('year'));
    const film = await filmCast({ id: Number.isInteger(id) && id > 0 ? id : undefined, title: sp.get('title') ?? undefined, year: year > 1800 ? year : undefined }, env);
    return Response.json({ available: true, film });
  } catch (e) {
    return errorResponse(e);
  }
}

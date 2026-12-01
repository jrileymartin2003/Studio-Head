// GET /api/cron/sync-movies?mode=full|release  (Vercel Cron: daily 06:00 UTC full, 07:00 UTC release watch)
import { verifyCronRequest } from '../../../../server/auth';
import { getDeps } from '../../../../server/deps';
import { errorResponse } from '../../../../server/errors';
import { runSyncMovies } from '../../../../server/jobs/syncMovies';

export const dynamic = 'force-dynamic';

export async function GET(req: Request): Promise<Response> {
  try {
    verifyCronRequest(req);
    const mode = new URL(req.url).searchParams.get('mode') === 'release' ? 'release' : 'full';
    const { repo, tmdb } = await getDeps();
    return Response.json(await runSyncMovies({ repo, tmdb }, { mode }));
  } catch (e) {
    return errorResponse(e);
  }
}

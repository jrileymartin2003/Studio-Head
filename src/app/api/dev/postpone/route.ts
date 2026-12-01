// Local demo only: pretend TMDB moved a film's date (or restored it), then run the release watch.
import { assertDev, devMoveRelease } from '../../../../server/dev';
import { errorResponse, HttpError } from '../../../../server/errors';

export const dynamic = 'force-dynamic';

export async function POST(req: Request): Promise<Response> {
  try {
    assertDev();
    const b = (await req.json().catch(() => null)) as { movieId?: unknown; days?: unknown; restore?: unknown } | null;
    if (!b || typeof b.movieId !== 'string') throw new HttpError(422, 'movieId is required');
    return Response.json(await devMoveRelease(b.movieId, { days: typeof b.days === 'number' ? b.days : undefined, restore: b.restore === true }));
  } catch (e) {
    return errorResponse(e);
  }
}

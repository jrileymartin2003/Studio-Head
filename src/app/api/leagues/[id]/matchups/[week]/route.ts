// GET /api/leagues/:id/matchups/:week   (week is 1-based)
import { getMatchupView } from '../../../../../../server/actions';
import { getDeps } from '../../../../../../server/deps';
import { errorResponse, HttpError } from '../../../../../../server/errors';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, ctx: { params: Promise<{ id: string; week: string }> }): Promise<Response> {
  try {
    const { id, week } = await ctx.params;
    const n = Number(week);
    if (!Number.isInteger(n) || n < 1) throw new HttpError(422, 'week must be a positive integer');
    const { repo, authUser } = await getDeps();
    await authUser(req);
    return Response.json(await getMatchupView(repo, id, n));
  } catch (e) {
    return errorResponse(e);
  }
}

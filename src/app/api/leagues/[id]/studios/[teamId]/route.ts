// GET /api/leagues/:id/studios/:teamId  any studio's discography (films, how each arrived, cuts, points so far), for league members
import { getDeps } from '../../../../../../server/deps';
import { devNow, isDevMode } from '../../../../../../server/dev';
import { errorResponse } from '../../../../../../server/errors';
import { getStudioDiscography } from '../../../../../../server/pickups';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, ctx: { params: Promise<{ id: string; teamId: string }> }): Promise<Response> {
  try {
    const { id, teamId } = await ctx.params;
    const { repo, authUser } = await getDeps();
    const userId = await authUser(req);
    return Response.json(await getStudioDiscography(repo, userId, id, teamId, isDevMode() ? await devNow() : new Date()));
  } catch (e) {
    return errorResponse(e);
  }
}

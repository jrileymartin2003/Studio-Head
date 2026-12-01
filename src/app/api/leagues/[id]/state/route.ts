// GET /api/leagues/:id/state  one read for the draft room, roster and lineup screens
import { getLeagueState } from '../../../../../server/actions';
import { getDeps } from '../../../../../server/deps';
import { errorResponse } from '../../../../../server/errors';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    const { id } = await ctx.params;
    const { repo, authUser } = await getDeps();
    const userId = await authUser(req);
    return Response.json(await getLeagueState(repo, userId, id));
  } catch (e) {
    return errorResponse(e);
  }
}

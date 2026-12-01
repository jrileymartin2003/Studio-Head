// GET /api/leagues/:id/standings
import { getStandingsView } from '../../../../../server/actions';
import { getDeps } from '../../../../../server/deps';
import { errorResponse } from '../../../../../server/errors';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    const { id } = await ctx.params;
    const { repo, authUser } = await getDeps();
    await authUser(req);
    return Response.json(await getStandingsView(repo, id));
  } catch (e) {
    return errorResponse(e);
  }
}

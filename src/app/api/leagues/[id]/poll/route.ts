// GET /api/leagues/:id/poll  the Monday Awards Poll bulletin
import { getDeps } from '../../../../../server/deps';
import { errorResponse } from '../../../../../server/errors';
import { getPollView } from '../../../../../server/poll';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    const { id } = await ctx.params;
    const { repo, authUser } = await getDeps();
    await authUser(req);
    return Response.json(await getPollView(repo, id));
  } catch (e) {
    return errorResponse(e);
  }
}

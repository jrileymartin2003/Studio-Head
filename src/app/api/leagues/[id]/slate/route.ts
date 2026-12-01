// GET /api/leagues/:id/slate  the caller's eight films with review scores and weekend-by-weekend points
import { getSlateView } from '../../../../../server/actions';
import { getDeps } from '../../../../../server/deps';
import { errorResponse } from '../../../../../server/errors';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    const { id } = await ctx.params;
    const { repo, authUser } = await getDeps();
    const userId = await authUser(req);
    return Response.json(await getSlateView(repo, userId, id));
  } catch (e) {
    return errorResponse(e);
  }
}

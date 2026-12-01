// POST /api/leagues/:id/draft/pick  body: { movieId }
import { makePick } from '../../../../../../server/actions';
import { getDeps } from '../../../../../../server/deps';
import { errorResponse } from '../../../../../../server/errors';

export const dynamic = 'force-dynamic';

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    const { id } = await ctx.params;
    const { repo, authUser } = await getDeps();
    const userId = await authUser(req);
    return Response.json(await makePick(repo, userId, id, await req.json().catch(() => null)), { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}

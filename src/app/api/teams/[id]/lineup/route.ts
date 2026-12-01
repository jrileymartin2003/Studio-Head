// PUT /api/teams/:id/lineup  body: { slots: { blockbuster, sleeper, critics, wildcard, flex1, flex2 }, bench: [movieId, movieId] }
import { updateLineup } from '../../../../../server/actions';
import { getDeps } from '../../../../../server/deps';
import { errorResponse } from '../../../../../server/errors';

export const dynamic = 'force-dynamic';

export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    const { id } = await ctx.params;
    const { repo, authUser } = await getDeps();
    const userId = await authUser(req);
    return Response.json(await updateLineup(repo, userId, id, await req.json().catch(() => null)));
  } catch (e) {
    return errorResponse(e);
  }
}

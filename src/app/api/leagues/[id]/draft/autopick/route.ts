// POST /api/leagues/:id/draft/autopick  drafts the best legal available film for the caller (must be on the clock)
import { autoPick } from '../../../../../../server/actions';
import { getDeps } from '../../../../../../server/deps';
import { errorResponse } from '../../../../../../server/errors';

export const dynamic = 'force-dynamic';

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    const { id } = await ctx.params;
    const { repo, authUser } = await getDeps();
    const userId = await authUser(req);
    return Response.json(await autoPick(repo, userId, id), { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}

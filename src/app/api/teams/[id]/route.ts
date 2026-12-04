// PUT /api/teams/:id  body: { name }  rename your own studio
import { getDeps } from '../../../../server/deps';
import { errorResponse } from '../../../../server/errors';
import { renameTeam } from '../../../../server/lobby';

export const dynamic = 'force-dynamic';

export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    const { id } = await ctx.params;
    const { repo, authUser } = await getDeps();
    return Response.json(await renameTeam(repo, await authUser(req), id, await req.json().catch(() => null)));
  } catch (e) {
    return errorResponse(e);
  }
}

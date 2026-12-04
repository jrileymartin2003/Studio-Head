// GET /api/leagues/:id/preview  no sign-in needed: the league's name, studios and whether it can still be joined (what an invite link shows)
import { getDeps } from '../../../../../server/deps';
import { errorResponse } from '../../../../../server/errors';
import { leaguePreview } from '../../../../../server/lobby';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    const { id } = await ctx.params;
    const { repo } = await getDeps();
    return Response.json(await leaguePreview(repo, id));
  } catch (e) {
    return errorResponse(e);
  }
}

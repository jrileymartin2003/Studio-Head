// POST /api/leagues/:id/start  commissioner only: builds the season calendar and the film pool, and opens the draft
import { getDeps } from '../../../../../server/deps';
import { errorResponse } from '../../../../../server/errors';
import { startLeagueSeason } from '../../../../../server/lobby';

export const dynamic = 'force-dynamic';

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    const { id } = await ctx.params;
    const { repo, authUser } = await getDeps();
    return Response.json(await startLeagueSeason(repo, await authUser(req), id), { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}

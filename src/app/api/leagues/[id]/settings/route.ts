// GET/PUT /api/leagues/:id/settings  commissioner page: draft rules, squad shape and scoring constants
import { getLeagueSettings, updateLeagueSettings } from '../../../../../server/actions';
import { getDeps } from '../../../../../server/deps';
import { errorResponse } from '../../../../../server/errors';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    const { id } = await ctx.params;
    const { repo, authUser } = await getDeps();
    return Response.json(await getLeagueSettings(repo, await authUser(req), id));
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    const { id } = await ctx.params;
    const { repo, authUser } = await getDeps();
    return Response.json(await updateLeagueSettings(repo, await authUser(req), id, await req.json().catch(() => null)));
  } catch (e) {
    return errorResponse(e);
  }
}

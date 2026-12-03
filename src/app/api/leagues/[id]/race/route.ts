// GET /api/leagues/:id/race  one points total per manager, with a per-film breakdown
import { getDeps } from '../../../../../server/deps';
import { errorResponse } from '../../../../../server/errors';
import { getRaceView } from '../../../../../server/seasonBoard';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    const { id } = await ctx.params;
    const { repo, authUser } = await getDeps();
    await authUser(req);
    return Response.json(await getRaceView(repo, id));
  } catch (e) {
    return errorResponse(e);
  }
}

// GET  /api/leagues/:id/moves  your roster moves, the free pool, and the claim list
// POST /api/leagues/:id/moves  { action: 'swap' | 'late_drop' | 'claim', out?, in?, film?, give? }
import { getDeps } from '../../../../../server/deps';
import { devNow, isDevMode } from '../../../../../server/dev';
import { errorResponse, HttpError } from '../../../../../server/errors';
import { claim, getMovesView, lateDrop, swap } from '../../../../../server/moves';

export const dynamic = 'force-dynamic';

const clock = async () => (isDevMode() ? devNow() : new Date());

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    const { id } = await ctx.params;
    const { repo, authUser } = await getDeps();
    const userId = await authUser(req);
    return Response.json(await getMovesView(repo, userId, id, await clock()));
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    const { id } = await ctx.params;
    const { repo, authUser } = await getDeps();
    const userId = await authUser(req);
    const b = (await req.json().catch(() => null)) as { action?: string; out?: string; in?: string; film?: string; give?: string } | null;
    const now = await clock();
    if (b?.action === 'swap') await swap(repo, userId, id, b, now);
    else if (b?.action === 'late_drop') await lateDrop(repo, userId, id, b, now);
    else if (b?.action === 'claim') await claim(repo, userId, id, b, now);
    else throw new HttpError(422, 'action must be swap, late_drop or claim');
    return Response.json(await getMovesView(repo, userId, id, now));
  } catch (e) {
    return errorResponse(e);
  }
}

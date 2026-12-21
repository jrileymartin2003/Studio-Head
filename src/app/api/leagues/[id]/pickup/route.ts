// GET  /api/leagues/:id/pickup  this week's wire, your sealed bids, your budget, last week's bids and your discography
// POST /api/leagues/:id/pickup  { action: 'bid', bids: [{ movieId, amount }] } | { action: 'free_add', movieId } | { action: 'cut', movieId }
import { getDeps } from '../../../../../server/deps';
import { devNow, devPickupTick, isDevMode } from '../../../../../server/dev';
import { errorResponse, HttpError } from '../../../../../server/errors';
import { cutFilm, freeAdd, getPickupView, placeBids } from '../../../../../server/pickups';

export const dynamic = 'force-dynamic';

const clock = async () => (isDevMode() ? devNow() : new Date());

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    const { id } = await ctx.params;
    const { repo, authUser } = await getDeps();
    const userId = await authUser(req);
    if (isDevMode()) await devPickupTick();
    return Response.json(await getPickupView(repo, userId, id, await clock()));
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    const { id } = await ctx.params;
    const { repo, authUser } = await getDeps();
    const userId = await authUser(req);
    const b = (await req.json().catch(() => null)) as { action?: string } | null;
    const now = await clock();
    if (b?.action === 'bid') return Response.json(await placeBids(repo, userId, id, b, now));
    if (b?.action === 'free_add') return Response.json(await freeAdd(repo, userId, id, b, now));
    if (b?.action === 'cut') return Response.json(await cutFilm(repo, userId, id, b, now));
    throw new HttpError(422, 'action must be bid, free_add or cut');
  } catch (e) {
    return errorResponse(e);
  }
}

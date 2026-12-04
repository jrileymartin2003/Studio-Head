// GET  /api/leagues  your leagues, for the lobby
// POST /api/leagues  body: { name, maxTeams?, emphasis?, teamName? }
import { createLeague } from '../../../server/actions';
import { getDeps } from '../../../server/deps';
import { errorResponse } from '../../../server/errors';
import { listMyLeagues } from '../../../server/lobby';

export const dynamic = 'force-dynamic';

export async function GET(req: Request): Promise<Response> {
  try {
    const { repo, authUser } = await getDeps();
    return Response.json(await listMyLeagues(repo, await authUser(req)));
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: Request): Promise<Response> {
  try {
    const { repo, authUser } = await getDeps();
    const userId = await authUser(req);
    return Response.json(await createLeague(repo, userId, await req.json().catch(() => null)), { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}

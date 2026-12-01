// POST /api/leagues  body: { name, maxTeams?, emphasis?, teamName? }
import { createLeague } from '../../../server/actions';
import { getDeps } from '../../../server/deps';
import { errorResponse } from '../../../server/errors';

export const dynamic = 'force-dynamic';

export async function POST(req: Request): Promise<Response> {
  try {
    const { repo, authUser } = await getDeps();
    const userId = await authUser(req);
    return Response.json(await createLeague(repo, userId, await req.json().catch(() => null)), { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}

// GET /api/me  -> { userId, displayName }
// PUT /api/me  body: { displayName }
// PATCH /api/me  body: { username }  share the @handle from your browser profile with your leagues
import { getMe, setMyUsername, updateMe } from '../../../server/lobby';
import { getDeps } from '../../../server/deps';
import { errorResponse } from '../../../server/errors';

export const dynamic = 'force-dynamic';

export async function GET(req: Request): Promise<Response> {
  try {
    const { repo, authUser } = await getDeps();
    return Response.json(await getMe(repo, await authUser(req)));
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PUT(req: Request): Promise<Response> {
  try {
    const { repo, authUser } = await getDeps();
    return Response.json(await updateMe(repo, await authUser(req), await req.json().catch(() => null)));
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PATCH(req: Request): Promise<Response> {
  try {
    const { repo, authUser } = await getDeps();
    return Response.json(await setMyUsername(repo, await authUser(req), await req.json().catch(() => null)));
  } catch (e) {
    return errorResponse(e);
  }
}

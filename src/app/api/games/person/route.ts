// GET /api/games/person?name=Emily%20Blunt&films=1  photo and best-known films. Local-prototype route: no sign-in yet.
import { clubEnv } from '../../../../server/club';
import { personProfile } from '../../../../server/games';
import { errorResponse } from '../../../../server/errors';

export const dynamic = 'force-dynamic';

export async function GET(req: Request): Promise<Response> {
  try {
    const sp = new URL(req.url).searchParams;
    const env = clubEnv();
    if (!env.tmdbToken) return Response.json({ available: false, person: null });
    return Response.json({ available: true, person: await personProfile(sp.get('name') ?? '', sp.get('films') === '1', env) });
  } catch (e) {
    return errorResponse(e);
  }
}

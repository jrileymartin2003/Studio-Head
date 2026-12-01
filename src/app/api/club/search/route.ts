// GET /api/club/search?q=  find a film to log. Local-prototype route: no sign-in yet.
import { searchClub } from '../../../../server/club';
import { errorResponse } from '../../../../server/errors';

export const dynamic = 'force-dynamic';

export async function GET(req: Request): Promise<Response> {
  try {
    const q = new URL(req.url).searchParams.get('q') ?? '';
    return Response.json(await searchClub(q));
  } catch (e) {
    return errorResponse(e);
  }
}

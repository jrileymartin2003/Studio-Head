// Local demo only: tells the UI which league to open. 404 when Supabase is configured.
import { assertDev, DEV_USER, getDevWorld } from '../../../../server/dev';
import { errorResponse } from '../../../../server/errors';

export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  try {
    assertDev();
    const w = await getDevWorld();
    return Response.json({ leagueId: w.leagueId, userId: DEV_USER, token: `dev:${DEV_USER}` });
  } catch (e) {
    return errorResponse(e);
  }
}

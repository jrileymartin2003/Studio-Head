// Local demo only: rebuild the seeded league from scratch.
import { assertDev, resetDevWorld } from '../../../../server/dev';
import { errorResponse } from '../../../../server/errors';

export const dynamic = 'force-dynamic';

export async function POST(req: Request): Promise<Response> {
  try {
    assertDev();
    const fresh = new URL(req.url).searchParams.get('fresh') === '1';
    const w = await resetDevWorld({ fresh });
    return Response.json({ leagueId: w.leagueId });
  } catch (e) {
    return errorResponse(e);
  }
}

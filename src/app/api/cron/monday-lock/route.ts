// GET /api/cron/monday-lock  (Vercel Cron: Mondays and Tuesdays 14:00 UTC; the Tuesday run finalizes actuals)
import { verifyCronRequest } from '../../../../server/auth';
import { getDeps } from '../../../../server/deps';
import { errorResponse } from '../../../../server/errors';
import { runMondayLock } from '../../../../server/jobs/mondayLock';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(req: Request): Promise<Response> {
  try {
    verifyCronRequest(req);
    const { repo, boxOffice, reviews } = await getDeps();
    return Response.json(await runMondayLock({ repo, boxOffice, reviews }));
  } catch (e) {
    return errorResponse(e);
  }
}

// POST /api/club/recs  { entries: DiaryEntry[] }  film recommendations from the caller's diary. Local-prototype route: no sign-in yet.
import { sanitizeEntries } from '../../../../lib/club';
import { recommend } from '../../../../server/club';
import { errorResponse, HttpError } from '../../../../server/errors';

export const dynamic = 'force-dynamic';

export async function POST(req: Request): Promise<Response> {
  try {
    const body = (await req.json().catch(() => null)) as { entries?: unknown } | null;
    const entries = sanitizeEntries(body?.entries);
    if (entries.filter((e) => e.rating > 0).length < 3) throw new HttpError(400, 'Log and rate at least 3 films first.');
    return Response.json(await recommend(entries));
  } catch (e) {
    return errorResponse(e);
  }
}

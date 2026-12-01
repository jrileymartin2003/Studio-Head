// POST /api/club/import  { rows: [{ title, year? }] }  match imported titles to films. Local-prototype route: no sign-in yet.
import { matchTitle } from '../../../../server/club';
import { errorResponse, HttpError } from '../../../../server/errors';

export const dynamic = 'force-dynamic';

export async function POST(req: Request): Promise<Response> {
  try {
    const body = (await req.json().catch(() => null)) as { rows?: Array<{ title?: unknown; year?: unknown }> } | null;
    if (!body || !Array.isArray(body.rows)) throw new HttpError(400, 'rows required');
    const rows = body.rows.slice(0, 60).map((r) => ({ title: typeof r.title === 'string' ? r.title.slice(0, 200) : '', year: typeof r.year === 'string' && /^\d{4}$/.test(r.year) ? r.year : undefined }));
    const matches = new Array(rows.length).fill(null);
    let next = 0;
    await Promise.all(Array.from({ length: 5 }, async () => { while (next < rows.length) { const i = next++; if (rows[i].title) matches[i] = await matchTitle(rows[i].title, rows[i].year); } }));
    return Response.json({ matches });
  } catch (e) {
    return errorResponse(e);
  }
}

// GET  /api/leagues/:id/desk  commissioner only: pool films with current projections, import counts, lock state
// POST /api/leagues/:id/desk  commissioner only: { kind: 'projections' | 'boxoffice' | 'reviews', csv }
import { getDeps } from '../../../../../server/deps';
import { getDeskView, importBoxOffice, importProjections, importReviews } from '../../../../../server/dataDesk';
import { errorResponse, HttpError } from '../../../../../server/errors';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    const { id } = await ctx.params;
    const { repo, authUser } = await getDeps();
    return Response.json(await getDeskView(repo, await authUser(req), id));
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    const { id } = await ctx.params;
    const { repo, authUser } = await getDeps();
    const userId = await authUser(req);
    const b = (await req.json().catch(() => null)) as { kind?: string; csv?: unknown } | null;
    if (!b || typeof b.csv !== 'string' || !b.csv.trim()) throw new HttpError(422, 'paste some CSV first');
    if (b.csv.length > 500_000) throw new HttpError(413, 'that CSV is too large');
    const result = b.kind === 'projections' ? await importProjections(repo, userId, id, b.csv)
      : b.kind === 'boxoffice' ? await importBoxOffice(repo, userId, id, b.csv)
      : b.kind === 'reviews' ? await importReviews(repo, userId, id, b.csv)
      : (() => { throw new HttpError(422, 'kind must be projections, boxoffice or reviews'); })();
    return Response.json({ ...result, desk: await getDeskView(repo, userId, id) });
  } catch (e) {
    return errorResponse(e);
  }
}

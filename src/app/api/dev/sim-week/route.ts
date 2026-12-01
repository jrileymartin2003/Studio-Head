// Local demo only: runs the Monday job as if the next unscored weekend just ended.
import { assertDev, devSimWeek } from '../../../../server/dev';
import { errorResponse } from '../../../../server/errors';

export const dynamic = 'force-dynamic';

export async function POST(): Promise<Response> {
  try {
    assertDev();
    return Response.json(await devSimWeek());
  } catch (e) {
    return errorResponse(e);
  }
}

// Local demo only: makes one bot pick if a bot is on the clock.
import { assertDev, devBotStep } from '../../../../server/dev';
import { errorResponse } from '../../../../server/errors';

export const dynamic = 'force-dynamic';

export async function POST(): Promise<Response> {
  try {
    assertDev();
    return Response.json(await devBotStep());
  } catch (e) {
    return errorResponse(e);
  }
}

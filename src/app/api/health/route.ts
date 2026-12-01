// GET /api/health  liveness check for the hosting platform.
export const dynamic = 'force-dynamic';
export async function GET(): Promise<Response> { return Response.json({ ok: true }); }

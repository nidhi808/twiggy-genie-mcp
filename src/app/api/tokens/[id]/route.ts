import { requireSession, revokeToken } from "@/server/services/auth";
import { toHttpResponse } from "@/server/lib/errors";

export const runtime = "nodejs";

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { userId } = await requireSession(req);
    const { id } = await context.params;
    await revokeToken(userId, id);
    return new Response(null, { status: 204 });
  } catch (err) {
    return toHttpResponse(err);
  }
}

import { requireSession } from "@/server/services/auth";
import { trackOrder } from "@/server/services/order";
import { toHttpResponse } from "@/server/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { userId } = await requireSession(req);
    const { id } = await context.params;
    const order = await trackOrder(userId, id);
    return Response.json({ order });
  } catch (err) {
    return toHttpResponse(err);
  }
}

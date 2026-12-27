import { requireSession } from "@/server/services/auth";
import { cancelOrder } from "@/server/services/order";
import { toHttpResponse } from "@/server/lib/errors";

export const runtime = "nodejs";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { userId } = await requireSession(req);
    const { id } = await context.params;
    const order = await cancelOrder(userId, id);
    return Response.json({ order });
  } catch (err) {
    return toHttpResponse(err);
  }
}

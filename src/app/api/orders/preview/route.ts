import { requireSession } from "@/server/services/auth";
import { previewOrder } from "@/server/services/order";
import { toHttpResponse } from "@/server/lib/errors";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const { userId } = await requireSession(req);
    const preview = await previewOrder(userId);
    return Response.json(preview);
  } catch (err) {
    return toHttpResponse(err);
  }
}

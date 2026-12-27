import { requireSession } from "@/server/services/auth";
import { getMenu } from "@/server/services/menu";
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
    const url = new URL(req.url);
    const res = await getMenu({
      userId,
      restaurantId: id,
      includeBlocked: url.searchParams.get("includeBlocked") === "true",
    });
    return Response.json(res);
  } catch (err) {
    return toHttpResponse(err);
  }
}

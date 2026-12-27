import { requireSession } from "@/server/services/auth";
import { clearCart, getCart } from "@/server/services/cart";
import { toHttpResponse } from "@/server/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { userId } = await requireSession(req);
    const cart = await getCart(userId);
    return Response.json({ cart });
  } catch (err) {
    return toHttpResponse(err);
  }
}

export async function DELETE(req: Request) {
  try {
    const { userId } = await requireSession(req);
    await clearCart(userId);
    return new Response(null, { status: 204 });
  } catch (err) {
    return toHttpResponse(err);
  }
}

import { z } from "zod";
import { requireSession } from "@/server/services/auth";
import { setCartItem } from "@/server/services/cart";
import { AppError, toHttpResponse } from "@/server/lib/errors";

export const runtime = "nodejs";

const schema = z.object({
  dishId: z.string().min(1),
  quantity: z.number().int().min(0).max(20).default(1),
  mode: z.enum(["add", "set"]).default("add"),
  replaceCart: z.boolean().optional(),
});

export async function POST(req: Request) {
  try {
    const { userId } = await requireSession(req);
    const body = await req.json().catch(() => null);
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid cart item payload.");
    }
    const cart = await setCartItem({
      userId,
      dishId: parsed.data.dishId,
      quantity: parsed.data.quantity,
      mode: parsed.data.mode,
      replaceCart: parsed.data.replaceCart,
    });
    return Response.json({ cart });
  } catch (err) {
    return toHttpResponse(err);
  }
}

import { z } from "zod";
import { requireSession } from "@/server/services/auth";
import { listOrders, placeOrder } from "@/server/services/order";
import { AppError, toHttpResponse } from "@/server/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  confirmationId: z.string().uuid(),
});

export async function GET(req: Request) {
  try {
    const { userId } = await requireSession(req);
    const orders = await listOrders(userId);
    return Response.json({ orders });
  } catch (err) {
    return toHttpResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    const { userId } = await requireSession(req);
    const body = await req.json().catch(() => null);
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "confirmationId (UUID) is required.");
    }
    const order = await placeOrder(userId, parsed.data.confirmationId);
    return Response.json({ order }, { status: 201 });
  } catch (err) {
    return toHttpResponse(err);
  }
}

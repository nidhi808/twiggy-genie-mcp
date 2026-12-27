import { z } from "zod";
import { requireSession } from "@/server/services/auth";
import { checkRateLimit } from "@/server/lib/ratelimit";
import { AppError, toHttpResponse } from "@/server/lib/errors";
import { runAgentTurn } from "@/server/agent/run";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const schema = z.object({
  conversationId: z.string().uuid(),
  message: z.string().min(1).max(1000),
});

export async function POST(req: Request) {
  try {
    const { userId } = await requireSession(req);
    await checkRateLimit(`chat:${userId}`, 20, 60);
    const body = await req.json().catch(() => null);
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "conversationId (UUID) and message are required.");
    }
    const { result } = await runAgentTurn({
      userId,
      conversationId: parsed.data.conversationId,
      message: parsed.data.message,
      baseUrl: new URL(req.url).origin,
    });
    return result.toUIMessageStreamResponse();
  } catch (err) {
    return toHttpResponse(err);
  }
}

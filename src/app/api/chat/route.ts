import { z } from "zod";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { chatMessages } from "@/server/db/schema";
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

export async function GET(req: Request) {
  try {
    const { userId } = await requireSession(req);
    const url = new URL(req.url);
    const convParam = url.searchParams.get("conversationId");
    const parsedConv = convParam ? z.string().uuid().safeParse(convParam) : null;

    if (convParam && !parsedConv?.success) {
      throw new AppError("VALIDATION_ERROR", "conversationId must be a valid UUID.");
    }

    const rows = await db
      .select({
        id: chatMessages.id,
        role: chatMessages.role,
        parts: chatMessages.parts,
        createdAt: chatMessages.createdAt,
      })
      .from(chatMessages)
      .where(
        parsedConv?.success
          ? and(
              eq(chatMessages.userId, userId),
              eq(chatMessages.conversationId, parsedConv.data)
            )
          : eq(chatMessages.userId, userId)
      )
      .orderBy(asc(chatMessages.createdAt))
      .limit(100);

    const messages = rows.map((row) => {
      const parts = Array.isArray(row.parts) ? row.parts : [];
      const text = parts
        .filter(
          (p): p is { type: string; text: string } =>
            !!p &&
            typeof p === "object" &&
            (p as { type?: string }).type === "text" &&
            typeof (p as { text?: string }).text === "string"
        )
        .map((p) => p.text)
        .join("\n");
      const tools = parts
        .filter(
          (p): p is {
            type: string;
            toolName?: string;
            args?: unknown;
            result?: { isError?: boolean };
          } =>
            !!p &&
            typeof p === "object" &&
            (p as { type?: string }).type === "tool-invocation"
        )
        .map((p, idx) => ({
          id: `${row.id}-tool-${idx}`,
          toolName: String(p.toolName ?? "tool"),
          args: p.args,
          output: p.result,
          isError: Boolean(p.result?.isError),
        }));
      return {
        role: row.role === "user" ? "user" : "assistant",
        text,
        ...(tools.length > 0 ? { tools } : {}),
      };
    });

    return Response.json({ messages });
  } catch (err) {
    return toHttpResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    const { userId } = await requireSession(req);
    await checkRateLimit(`chat:${userId}`, 20, 60);
    const body = await req.json().catch(() => null);
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        "conversationId (UUID) and message are required."
      );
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

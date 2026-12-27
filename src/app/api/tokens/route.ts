import { z } from "zod";
import { issueToken, listTokens, requireSession } from "@/server/services/auth";
import { AppError, toHttpResponse } from "@/server/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  label: z.string().min(1).max(60).default("mcp-client"),
  ttlDays: z.number().int().min(1).max(90).default(30),
});

export async function GET(req: Request) {
  try {
    const { userId } = await requireSession(req);
    const tokens = await listTokens(userId);
    return Response.json({ tokens });
  } catch (err) {
    return toHttpResponse(err);
  }
}

export async function POST(req: Request) {
  try {
    const { userId } = await requireSession(req);
    const body = await req.json().catch(() => ({}));
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid token request.");
    }
    const issued = await issueToken(
      userId,
      parsed.data.ttlDays * 24 * 60 * 60,
      parsed.data.label
    );
    return Response.json(
      {
        id: issued.id,
        token: issued.token,
        expiresAt: issued.expiresAt.toISOString(),
      },
      { status: 201 }
    );
  } catch (err) {
    return toHttpResponse(err);
  }
}

import { z } from "zod";
import { createEvalUser } from "@/server/services/auth";
import { checkRateLimit, getClientIp } from "@/server/lib/ratelimit";
import { AppError, toHttpResponse } from "@/server/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const evalTokenSchema = z.object({
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]),
  allergens: z.array(z.string()).default([]),
  city: z.string().min(1),
  budget: z.number().positive(),
});

export async function POST(req: Request) {
  try {
    await checkRateLimit(`eval_token:${getClientIp(req)}`, 60, 60);
    const body = await req.json().catch(() => null);
    const parsed = evalTokenSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid eval token payload.", {
        issues: parsed.error.issues,
      });
    }
    const { token } = await createEvalUser(parsed.data);
    return Response.json({ token }, { status: 200 });
  } catch (err) {
    return toHttpResponse(err);
  }
}

import { z } from "zod";
import { login, sessionCookieHeader } from "@/server/services/auth";
import { checkRateLimit, getClientIp } from "@/server/lib/ratelimit";
import { AppError, toHttpResponse } from "@/server/lib/errors";

export const runtime = "nodejs";

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  try {
    await checkRateLimit(`login:${getClientIp(req)}`, 30, 60);
    const body = await req.json().catch(() => null);
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid login payload.");
    }
    const { user, jwt } = await login(parsed.data.email, parsed.data.password);
    return new Response(JSON.stringify({ user }), {
      status: 200,
      headers: {
        "content-type": "application/json",
        "set-cookie": sessionCookieHeader(jwt),
      },
    });
  } catch (err) {
    return toHttpResponse(err);
  }
}

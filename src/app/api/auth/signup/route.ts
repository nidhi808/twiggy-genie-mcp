import { z } from "zod";
import { sessionCookieHeader, signup } from "@/server/services/auth";
import { checkRateLimit, getClientIp } from "@/server/lib/ratelimit";
import { AppError, toHttpResponse } from "@/server/lib/errors";

export const runtime = "nodejs";

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  name: z.string().max(80).optional(),
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).default("veg"),
  allergens: z.array(z.string()).default([]),
  city: z.string().min(1),
  address: z.string().min(3).max(200),
  lat: z.number().optional(),
  lng: z.number().optional(),
  budget: z.number().positive().default(500),
});

export async function POST(req: Request) {
  try {
    await checkRateLimit(`signup:${getClientIp(req)}`, 20, 60);
    const body = await req.json().catch(() => null);
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid signup data.", {
        issues: parsed.error.issues,
      });
    }
    const { user, jwt } = await signup(parsed.data);
    return new Response(JSON.stringify({ user }), {
      status: 201,
      headers: {
        "content-type": "application/json",
        "set-cookie": sessionCookieHeader(jwt),
      },
    });
  } catch (err) {
    return toHttpResponse(err);
  }
}

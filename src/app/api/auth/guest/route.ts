import { randomBytes } from "crypto";
import { db } from "@/server/db/client";
import { profiles, users } from "@/server/db/schema";
import { sessionCookieHeader, signSessionJwt } from "@/server/services/auth";
import { checkRateLimit, getClientIp } from "@/server/lib/ratelimit";
import { toHttpResponse } from "@/server/lib/errors";
import { CITY_CENTERS } from "@/server/services/geo";
import { rupeesToPaise } from "@/server/lib/money";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    await checkRateLimit(`guest:${getClientIp(req)}`, 30, 60);
    const email = `demo-${randomBytes(6).toString("hex")}@twiggy.demo`;
    const center = CITY_CENTERS.Bengaluru;

    const user = await db.transaction(async (tx) => {
      const [u] = await tx
        .insert(users)
        .values({ email, passwordHash: null, isEval: false })
        .returning({ id: users.id, email: users.email });
      if (!u) throw new Error("Failed to create demo user");
      await tx.insert(profiles).values({
        userId: u.id,
        name: "Demo Guest",
        diet: "veg",
        allergens: [],
        city: "Bengaluru",
        address: "City centre, Bengaluru",
        lat: center.lat,
        lng: center.lng,
        defaultBudgetPaise: rupeesToPaise(500),
      });
      return u;
    });

    const jwt = await signSessionJwt(user.id);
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

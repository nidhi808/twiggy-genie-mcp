import { z } from "zod";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { profiles, users } from "@/server/db/schema";
import { sessionCookieHeader, signSessionJwt } from "@/server/services/auth";
import { CITY_CENTERS } from "@/server/services/geo";
import { rupeesToPaise } from "@/server/lib/money";
import { AppError, toHttpResponse } from "@/server/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"
  )
);

const schema = z.object({
  idToken: z.string().min(10),
});

export async function POST(req: Request) {
  try {
    const projectId =
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() || "twiggy-genie-mcp";
    const body = await req.json().catch(() => null);
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Missing Firebase idToken.");
    }

    const { payload } = await jwtVerify(parsed.data.idToken, FIREBASE_JWKS, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
      algorithms: ["RS256"],
    }).catch(() => {
      throw new AppError("UNAUTHORIZED", "Invalid or expired Firebase ID token.");
    });

    const email =
      typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
    const emailVerified = Boolean(payload.email_verified);
    const name = typeof payload.name === "string" ? payload.name.trim() : null;

    if (!email || !emailVerified) {
      throw new AppError(
        "UNAUTHORIZED",
        "A verified Google email is required to sign in."
      );
    }

    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    let userId: string;
    let isNew = false;

    if (existing) {
      userId = existing.id;
    } else {
      isNew = true;
      const center = CITY_CENTERS.Bengaluru;
      userId = await db.transaction(async (tx) => {
        const [u] = await tx
          .insert(users)
          .values({ email, passwordHash: null, isEval: false })
          .returning({ id: users.id });
        if (!u) throw new AppError("INTERNAL", "Failed to create user.");
        await tx.insert(profiles).values({
          userId: u.id,
          name,
          diet: "veg",
          allergens: [],
          city: "Bengaluru",
          address: "City centre, Bengaluru",
          lat: center.lat,
          lng: center.lng,
          defaultBudgetPaise: rupeesToPaise(500),
        });
        return u.id;
      });
    }

    const jwt = await signSessionJwt(userId);
    return new Response(
      JSON.stringify({ user: { id: userId, email }, isNew }),
      {
        status: 200,
        headers: {
          "content-type": "application/json",
          "set-cookie": sessionCookieHeader(jwt),
        },
      }
    );
  } catch (err) {
    return toHttpResponse(err);
  }
}

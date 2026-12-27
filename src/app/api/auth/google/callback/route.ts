import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { profiles, users } from "@/server/db/schema";
import {
  parseCookie,
  sessionCookieHeader,
  signSessionJwt,
} from "@/server/services/auth";
import { CITY_CENTERS } from "@/server/services/geo";
import { rupeesToPaise } from "@/server/lib/money";
import { GOOGLE_STATE_COOKIE } from "@/app/api/auth/google/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = (process.env.APP_URL?.trim() || url.origin).replace(/\/$/, "");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const savedState = parseCookie(req, GOOGLE_STATE_COOKIE);

  if (!code || !state || !savedState || state !== savedState) {
    return NextResponse.redirect(new URL("/login?error=google_state_invalid", origin));
  }

  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(new URL("/login?error=google_not_configured", origin));
  }

  const redirectUri = `${origin}/api/auth/google/callback`;

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenRes.ok) {
      return NextResponse.redirect(new URL("/login?error=google_token_failed", origin));
    }

    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      return NextResponse.redirect(new URL("/login?error=google_token_failed", origin));
    }

    const userRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    if (!userRes.ok) {
      return NextResponse.redirect(new URL("/login?error=google_profile_failed", origin));
    }

    const profileInfo = (await userRes.json()) as {
      email?: string;
      email_verified?: boolean;
      name?: string;
    };

    if (!profileInfo.email || profileInfo.email_verified === false) {
      return NextResponse.redirect(new URL("/login?error=google_email_unverified", origin));
    }

    const email = profileInfo.email.trim().toLowerCase();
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
        if (!u) throw new Error("Failed to create user");
        await tx.insert(profiles).values({
          userId: u.id,
          name: profileInfo.name?.trim() || null,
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
    const res = NextResponse.redirect(new URL(isNew ? "/profile" : "/chat", origin));
    res.headers.append("set-cookie", sessionCookieHeader(jwt));
    res.cookies.set(GOOGLE_STATE_COOKIE, "", { path: "/", maxAge: 0 });
    return res;
  } catch {
    return NextResponse.redirect(new URL("/login?error=google_callback_error", origin));
  }
}

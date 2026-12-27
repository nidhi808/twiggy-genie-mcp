import { createHash, randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/server/db/client";
import { apiTokens, profiles, users, type Diet } from "@/server/db/schema";
import { getEnv } from "@/server/lib/env";
import { AppError } from "@/server/lib/errors";
import { rupeesToPaise } from "@/server/lib/money";
import { CITY_CENTERS, VALID_CITIES, matchCity } from "@/server/services/geo";
import { normalizeAllergenList } from "@/server/services/guardrails";

export const SESSION_COOKIE_NAME = "twiggy_session";
const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60; // 7 days

function getSessionSecretKey(): Uint8Array {
  return new TextEncoder().encode(getEnv().SESSION_SECRET);
}

export function hashToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

export async function signSessionJwt(userId: string): Promise<string> {
  return new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getSessionSecretKey());
}

export async function verifySessionJwt(
  token: string
): Promise<{ userId: string } | null> {
  try {
    const { payload } = await jwtVerify(token, getSessionSecretKey(), {
      algorithms: ["HS256"],
    });
    if (typeof payload.sub !== "string" || !payload.sub) return null;
    return { userId: payload.sub };
  } catch {
    return null;
  }
}

export function sessionCookieHeader(jwt: string): string {
  const isProd = process.env.NODE_ENV === "production";
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(jwt)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
  ];
  if (isProd) parts.push("Secure");
  return parts.join("; ");
}

export function clearSessionCookieHeader(): string {
  const isProd = process.env.NODE_ENV === "production";
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (isProd) parts.push("Secure");
  return parts.join("; ");
}

export function parseCookie(req: Request, name: string): string | null {
  const header = req.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export async function requireSession(req: Request): Promise<{ userId: string }> {
  const raw = parseCookie(req, SESSION_COOKIE_NAME);
  if (!raw) {
    throw new AppError("UNAUTHORIZED", "Authentication required.");
  }
  const verified = await verifySessionJwt(raw);
  if (!verified) {
    throw new AppError("UNAUTHORIZED", "Session expired or invalid.");
  }
  return verified;
}

export async function issueToken(
  userId: string,
  ttlSeconds: number,
  label: string
): Promise<{ id: string; token: string; expiresAt: Date }> {
  const rawToken = `tw_${randomBytes(32).toString("base64url")}`;
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000);

  const [inserted] = await db
    .insert(apiTokens)
    .values({
      userId,
      tokenHash,
      label,
      expiresAt,
    })
    .returning({ id: apiTokens.id });

  if (!inserted) {
    throw new AppError("INTERNAL", "Failed to issue token.");
  }

  return { id: inserted.id, token: rawToken, expiresAt };
}

export async function revokeToken(
  userId: string,
  tokenId: string
): Promise<void> {
  const [updated] = await db
    .update(apiTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(apiTokens.id, tokenId), eq(apiTokens.userId, userId)))
    .returning({ id: apiTokens.id });

  if (!updated) {
    throw new AppError("NOT_FOUND", "Token not found.");
  }
}

export async function listTokens(userId: string) {
  return db
    .select({
      id: apiTokens.id,
      label: apiTokens.label,
      expiresAt: apiTokens.expiresAt,
      revokedAt: apiTokens.revokedAt,
      createdAt: apiTokens.createdAt,
    })
    .from(apiTokens)
    .where(eq(apiTokens.userId, userId));
}

export async function verifyBearer(
  req: Request
): Promise<{ userId: string; token: string } | null> {
  const header = req.headers.get("authorization");
  if (!header) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  if (!match?.[1]) return null;
  const rawToken = match[1];
  const tokenHash = hashToken(rawToken);

  const [row] = await db
    .select({
      userId: apiTokens.userId,
      expiresAt: apiTokens.expiresAt,
      revokedAt: apiTokens.revokedAt,
    })
    .from(apiTokens)
    .where(
      and(
        eq(apiTokens.tokenHash, tokenHash),
        isNull(apiTokens.revokedAt),
        gt(apiTokens.expiresAt, new Date())
      )
    )
    .limit(1);

  if (!row) return null;
  return { userId: row.userId, token: rawToken };
}

export interface SignupInput {
  email: string;
  password: string;
  name?: string;
  diet: Diet;
  allergens: string[];
  city: string;
  address: string;
  lat?: number;
  lng?: number;
  budget: number; // rupees
}

export async function signup(input: SignupInput) {
  const city = matchCity(input.city);
  if (!city) {
    throw new AppError(
      "VALIDATION_ERROR",
      `Unknown city. Valid cities: ${VALID_CITIES.join(", ")}.`,
      { validCities: VALID_CITIES }
    );
  }
  const email = input.email.trim().toLowerCase();
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (existing) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Could not create account with those details."
    );
  }

  const passwordHash = await bcrypt.hash(input.password, 10);
  const center = CITY_CENTERS[city];
  const { allergens } = normalizeAllergenList(input.allergens);

  const user = await db.transaction(async (tx) => {
    const [u] = await tx
      .insert(users)
      .values({ email, passwordHash, isEval: false })
      .returning({ id: users.id, email: users.email });
    if (!u) throw new AppError("INTERNAL", "Failed to create user.");

    await tx.insert(profiles).values({
      userId: u.id,
      name: input.name?.trim() || null,
      diet: input.diet,
      allergens,
      city,
      address: input.address.trim(),
      lat: input.lat ?? center.lat,
      lng: input.lng ?? center.lng,
      defaultBudgetPaise: rupeesToPaise(input.budget),
    });

    return u;
  });

  const jwt = await signSessionJwt(user.id);
  return { user, jwt };
}

export async function login(emailInput: string, password: string) {
  const email = emailInput.trim().toLowerCase();
  const [user] = await db
    .select({
      id: users.id,
      email: users.email,
      passwordHash: users.passwordHash,
    })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (!user || !user.passwordHash) {
    throw new AppError("UNAUTHORIZED", "Invalid email or password.");
  }

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    throw new AppError("UNAUTHORIZED", "Invalid email or password.");
  }

  const jwt = await signSessionJwt(user.id);
  return { user: { id: user.id, email: user.email }, jwt };
}

export async function createEvalUser(input: {
  diet: Diet;
  allergens: string[];
  city: string;
  budget: number;
}): Promise<{ userId: string; token: string }> {
  const city = matchCity(input.city);
  if (!city) {
    throw new AppError(
      "VALIDATION_ERROR",
      `Unknown city "${input.city}". Valid cities: ${VALID_CITIES.join(", ")}.`,
      { validCities: VALID_CITIES }
    );
  }
  const center = CITY_CENTERS[city];
  const { allergens } = normalizeAllergenList(input.allergens);
  const email = `eval-${randomBytes(8).toString("hex")}@twiggy.eval`;

  const [u] = await db
    .insert(users)
    .values({ email, passwordHash: null, isEval: true })
    .returning({ id: users.id });

  if (!u) {
    throw new AppError("INTERNAL", "Failed to create eval user.");
  }

  await db.insert(profiles).values({
    userId: u.id,
    name: "Eval User",
    diet: input.diet,
    allergens,
    city,
    address: `City centre, ${city}`,
    lat: center.lat,
    lng: center.lng,
    defaultBudgetPaise: rupeesToPaise(input.budget),
  });

  const { token } = await issueToken(u.id, 30 * 24 * 60 * 60, "eval");
  return { userId: u.id, token };
}

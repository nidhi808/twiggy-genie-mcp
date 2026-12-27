import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { requireSession } from "@/server/services/auth";
import { getProfile } from "@/server/services/profile";
import { toHttpResponse } from "@/server/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { userId } = await requireSession(req);
    const [user] = await db
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    const profile = await getProfile(userId);
    return Response.json({ user, profile });
  } catch (err) {
    return toHttpResponse(err);
  }
}

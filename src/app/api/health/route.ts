import { sql } from "drizzle-orm";
import { db } from "@/server/db/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await db.execute(sql`SELECT 1`);
    return Response.json({ status: "ok", db: "connected" }, { status: 200 });
  } catch (err) {
    return Response.json(
      {
        status: "error",
        db: "disconnected",
        message: err instanceof Error ? err.message : "Database check failed",
      },
      { status: 500 }
    );
  }
}

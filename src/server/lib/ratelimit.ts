import { sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import { AppError } from "@/server/lib/errors";

/**
 * Postgres-backed fixed-window rate limiter (serverless safe, no in-memory state).
 */
export async function checkRateLimit(
  key: string,
  limit: number,
  windowSeconds: number
): Promise<void> {
  const result = await db.execute<{ count: number }>(sql`
    INSERT INTO rate_limits (key, window_start, count)
    VALUES (${key}, now(), 1)
    ON CONFLICT (key) DO UPDATE SET
      count = CASE
        WHEN rate_limits.window_start + make_interval(secs => ${windowSeconds}) <= now()
        THEN 1
        ELSE rate_limits.count + 1
      END,
      window_start = CASE
        WHEN rate_limits.window_start + make_interval(secs => ${windowSeconds}) <= now()
        THEN now()
        ELSE rate_limits.window_start
      END
    RETURNING count
  `);
  const row = result[0];
  if (row && Number(row.count) > limit) {
    throw new AppError("RATE_LIMITED", "Too many requests. Please slow down.", {
      limit,
      windowSeconds,
    });
  }
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return req.headers.get("x-real-ip") ?? "unknown";
}

import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "./schema";
import { getEnv } from "@/server/lib/env";

const globalForDb = globalThis as unknown as {
  __twiggySql?: ReturnType<typeof postgres>;
};

function getSql() {
  if (!globalForDb.__twiggySql) {
    const env = getEnv();
    globalForDb.__twiggySql = postgres(env.DATABASE_URL, {
      prepare: false,
      max: 5,
      idle_timeout: 20,
      connect_timeout: 15,
    });
  }
  return globalForDb.__twiggySql;
}

export const db = drizzle(getSql(), { schema });
export type DbClient = typeof db;

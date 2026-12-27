import fs from "fs";
import path from "path";
import { z } from "zod";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "../src/server/db/schema";
import { parseOpenHours } from "../src/server/lib/time";
import { rupeesToPaise } from "../src/server/lib/money";
import { normalizeAllergen } from "../src/server/services/guardrails";

// Load .env without depending on dotenv/config export paths
const envPath = path.resolve(process.cwd(), ".env");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (key && !(key in process.env)) process.env[key] = val;
  }
}

const rawRestaurantSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  city: z.string().min(1),
  cuisine: z.string().min(1),
  description: z.string().optional().default(""),
  lat: z.number(),
  lng: z.number(),
  rating: z.number().min(0).max(5).nullable().optional(),
  open_hours: z.string().min(1),
  is_open: z.boolean(),
  price_band: z.number().int().min(1).max(4),
});

const rawDishSchema = z.object({
  id: z.string().min(1),
  restaurant_id: z.string().min(1),
  name: z.string().min(1),
  veg_type: z.enum(["veg", "egg", "nonveg"]),
  jain_friendly: z.boolean(),
  spice_level: z.number().int().min(0).max(5).nullable().optional(),
  allergens: z.array(z.string()).nullable().optional(),
  price: z.number().nonnegative(),
  prep_minutes: z.number().int().nonnegative(),
  rating: z.number().min(0).max(5).nullable().optional(),
});

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required to run scripts/seed.ts");
  }

  const dataDir = path.resolve(process.cwd(), "data/twiggy_genie_v1");
  const restaurantsRaw = JSON.parse(
    fs.readFileSync(path.join(dataDir, "restaurants.json"), "utf8")
  ) as unknown[];
  const dishesRaw = JSON.parse(
    fs.readFileSync(path.join(dataDir, "dishes.json"), "utf8")
  ) as unknown[];

  const sql = postgres(databaseUrl, { prepare: false, max: 2 });
  const db = drizzle(sql, { schema });

  let rejectedRestaurants = 0;
  const restaurantRows: Array<typeof schema.restaurants.$inferInsert> = [];

  for (const row of restaurantsRaw) {
    const parsed = rawRestaurantSchema.safeParse(row);
    if (!parsed.success) {
      rejectedRestaurants++;
      console.warn("Rejected restaurant row:", parsed.error.issues);
      continue;
    }
    const r = parsed.data;
    const { openMinute, closeMinute } = parseOpenHours(r.open_hours);
    restaurantRows.push({
      id: r.id.trim(),
      name: r.name.trim(),
      city: r.city.trim(),
      cuisine: r.cuisine.trim(),
      lat: r.lat,
      lng: r.lng,
      rating: r.rating != null ? r.rating.toFixed(1) : null,
      openMinute,
      closeMinute,
      isOpen: r.is_open,
      priceBand: r.price_band,
      description: r.description,
    });
  }

  let rejectedDishes = 0;
  const dishRows: Array<typeof schema.dishes.$inferInsert> = [];

  for (const row of dishesRaw) {
    const parsed = rawDishSchema.safeParse(row);
    if (!parsed.success) {
      rejectedDishes++;
      console.warn("Rejected dish row:", parsed.error.issues);
      continue;
    }
    const d = parsed.data;
    const normalizedAllergens =
      d.allergens == null
        ? null
        : [...new Set(d.allergens.map((a) => normalizeAllergen(a).canonical))].sort();

    dishRows.push({
      id: d.id.trim(),
      restaurantId: d.restaurant_id.trim(),
      name: d.name.trim(),
      pricePaise: rupeesToPaise(d.price),
      vegType: d.veg_type,
      jainFriendly: d.jain_friendly,
      spiceLevel: d.spice_level ?? null,
      allergens: normalizedAllergens,
      prepMinutes: d.prep_minutes,
      rating: d.rating != null ? d.rating.toFixed(1) : null,
    });
  }

  const BATCH_SIZE = 500;
  for (let i = 0; i < restaurantRows.length; i += BATCH_SIZE) {
    const batch = restaurantRows.slice(i, i + BATCH_SIZE);
    await db
      .insert(schema.restaurants)
      .values(batch)
      .onConflictDoNothing({ target: schema.restaurants.id });
  }

  for (let i = 0; i < dishRows.length; i += BATCH_SIZE) {
    const batch = dishRows.slice(i, i + BATCH_SIZE);
    await db
      .insert(schema.dishes)
      .values(batch)
      .onConflictDoNothing({ target: schema.dishes.id });
  }

  const restCount = await sql`SELECT count(*)::int AS count FROM restaurants`;
  const dishCount = await sql`SELECT count(*)::int AS count FROM dishes`;

  console.log(
    JSON.stringify({
      restaurantsParsed: restaurantRows.length,
      restaurantsRejected: rejectedRestaurants,
      restaurantsInDb: restCount[0]?.count ?? 0,
      dishesParsed: dishRows.length,
      dishesRejected: rejectedDishes,
      dishesInDb: dishCount[0]?.count ?? 0,
    })
  );

  await sql.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

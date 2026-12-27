import fs from "fs";
import path from "path";
import postgres from "postgres";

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

const STATEMENTS = [
  `DO $$ BEGIN CREATE TYPE diet_t AS ENUM ('veg','jain','eggetarian','nonveg'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
  `DO $$ BEGIN CREATE TYPE veg_type_t AS ENUM ('veg','egg','nonveg'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
  `DO $$ BEGIN CREATE TYPE order_status_t AS ENUM ('PLACED','ACCEPTED','PREPARING','OUT_FOR_DELIVERY','DELIVERED','CANCELLED'); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
  `CREATE TABLE IF NOT EXISTS users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email text UNIQUE NOT NULL,
    password_hash text,
    is_eval boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
  );`,
  `CREATE TABLE IF NOT EXISTS profiles (
    user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    name text,
    diet diet_t NOT NULL DEFAULT 'nonveg',
    allergens text[] NOT NULL DEFAULT '{}',
    city text NOT NULL,
    address text NOT NULL,
    lat double precision NOT NULL,
    lng double precision NOT NULL,
    default_budget_paise int NOT NULL CHECK (default_budget_paise > 0),
    updated_at timestamptz NOT NULL DEFAULT now()
  );`,
  `CREATE TABLE IF NOT EXISTS api_tokens (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash text UNIQUE NOT NULL,
    label text,
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
  );`,
  `CREATE TABLE IF NOT EXISTS restaurants (
    id text PRIMARY KEY,
    name text NOT NULL,
    city text NOT NULL,
    cuisine text NOT NULL,
    lat double precision NOT NULL,
    lng double precision NOT NULL,
    rating numeric(2,1),
    open_minute int NOT NULL,
    close_minute int NOT NULL,
    is_open boolean NOT NULL DEFAULT true,
    price_band int NOT NULL DEFAULT 2,
    description text
  );`,
  `CREATE INDEX IF NOT EXISTS restaurants_city_rating_idx ON restaurants (city, rating);`,
  `CREATE TABLE IF NOT EXISTS dishes (
    id text PRIMARY KEY,
    restaurant_id text NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
    name text NOT NULL,
    price_paise int NOT NULL CHECK (price_paise >= 0),
    veg_type veg_type_t NOT NULL,
    jain_friendly boolean NOT NULL DEFAULT false,
    spice_level int,
    allergens text[],
    prep_minutes int NOT NULL,
    rating numeric(2,1)
  );`,
  `CREATE INDEX IF NOT EXISTS dishes_restaurant_idx ON dishes (restaurant_id);`,
  `CREATE INDEX IF NOT EXISTS dishes_price_idx ON dishes (price_paise);`,
  `CREATE TABLE IF NOT EXISTS carts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    restaurant_id text REFERENCES restaurants(id),
    budget_paise int,
    extra_diet diet_t,
    extra_allergens text[] NOT NULL DEFAULT '{}',
    constraints_expires_at timestamptz,
    version int NOT NULL DEFAULT 0,
    updated_at timestamptz NOT NULL DEFAULT now()
  );`,
  `CREATE TABLE IF NOT EXISTS cart_items (
    cart_id uuid NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
    dish_id text NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
    quantity int NOT NULL CHECK (quantity BETWEEN 1 AND 20),
    added_by text,
    PRIMARY KEY (cart_id, dish_id)
  );`,
  `CREATE TABLE IF NOT EXISTS confirmations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    cart_hash text NOT NULL,
    total_paise int NOT NULL,
    stage smallint NOT NULL DEFAULT 1,
    expires_at timestamptz NOT NULL,
    used_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
  );`,
  `CREATE INDEX IF NOT EXISTS confirmations_user_created_idx ON confirmations (user_id, created_at);`,
  `CREATE TABLE IF NOT EXISTS orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    restaurant_id text NOT NULL REFERENCES restaurants(id),
    confirmation_id uuid UNIQUE NOT NULL REFERENCES confirmations(id),
    total_paise int NOT NULL,
    address text NOT NULL,
    eta_minutes int NOT NULL,
    cancelled_at timestamptz,
    placed_at timestamptz NOT NULL DEFAULT now()
  );`,
  `CREATE INDEX IF NOT EXISTS orders_user_placed_idx ON orders (user_id, placed_at);`,
  `CREATE TABLE IF NOT EXISTS order_items (
    order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    dish_id text NOT NULL REFERENCES dishes(id),
    name text NOT NULL,
    unit_price_paise int NOT NULL,
    quantity int NOT NULL,
    PRIMARY KEY (order_id, dish_id)
  );`,
  `CREATE TABLE IF NOT EXISTS chat_messages (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    conversation_id uuid NOT NULL,
    role text NOT NULL,
    parts jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  );`,
  `CREATE INDEX IF NOT EXISTS chat_messages_user_conv_idx ON chat_messages (user_id, conversation_id, created_at);`,
  `CREATE TABLE IF NOT EXISTS group_sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    host_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    share_token_hash text UNIQUE NOT NULL,
    expires_at timestamptz NOT NULL
  );`,
  `CREATE TABLE IF NOT EXISTS group_members (
    group_id uuid NOT NULL REFERENCES group_sessions(id) ON DELETE CASCADE,
    name text NOT NULL,
    diet diet_t NOT NULL,
    allergens text[] NOT NULL DEFAULT '{}',
    PRIMARY KEY (group_id, name)
  );`,
  `CREATE TABLE IF NOT EXISTS rate_limits (
    key text PRIMARY KEY,
    window_start timestamptz NOT NULL,
    count int NOT NULL
  );`,
];

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required");
  const sql = postgres(url, { prepare: false, max: 1, ssl: "require" });
  for (const stmt of STATEMENTS) {
    await sql.unsafe(stmt);
  }
  const tables = await sql`SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`;
  console.log("MIGRATED TABLES:", tables.map((t) => t.tablename));
  await sql.end();
}

main().catch((err) => {
  console.error("MIGRATE FAILED:", err);
  process.exit(1);
});

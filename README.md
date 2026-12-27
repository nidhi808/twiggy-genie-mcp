<div align="center">
  <img src="./public/twiggy-genie-logo.svg" alt="Twiggy Genie — Your AI Food Companion" width="340" />

  <h1>Twiggy Genie — Order Food from Any AI Assistant over MCP</h1>

  <p>
    A remote Streamable HTTP <strong>Model Context Protocol (MCP)</strong> server, full <strong>Commerce API</strong>, and <strong>Genie Web Agent</strong> built for safe, reliable, constraint-enforced food ordering across 6 Indian cities.
  </p>

  <p>
    <strong>Live Demo:</strong> <a href="https://twiggy-genie-mcp-ecru.vercel.app">https://twiggy-genie-mcp-ecru.vercel.app</a> · <strong>MCP Endpoint:</strong> <code>https://twiggy-genie-mcp-ecru.vercel.app/mcp</code>
  </p>

  <p>
    <strong>120 Restaurants</strong> · <strong>3,000 Dishes</strong> · <strong>8 Typed MCP Tools</strong> · <strong>Code-Enforced Guardrails</strong> · <strong>Live Order Tracking</strong>
  </p>
</div>

---

## 1. Problem Statement

AI assistants (Claude, ChatGPT, Gemini, Cursor) are rapidly becoming the primary interface for ordering food. When a user says:

> *"Order something spicy under ₹300 that arrives in 30 minutes, no peanuts, I'm vegetarian."*

Prompt-only AI agents routinely fail in dangerous ways:
- **Allergen & diet violations:** Adding dishes containing peanuts/dairy/non-veg when the LLM misreads or forgets user preferences.
- **Hallucinated IDs, prices & reasons:** Inventing fake restaurant IDs, coupon codes, or blaming unavailable dishes on allergens instead of checking inventory.
- **Prompt injection from untrusted catalog data:** Restaurant descriptions in the dataset contain adversarial instructions trying to hijack the agent.
- **Unauthorized / accidental orders:** Calling `place_order` without explicit human confirmation or double-charging on parallel requests.
- **Budget & high-value traps:** Silently exceeding a user's budget or placing orders above ₹2,000 without re-confirmation.
- **Closed kitchens & race conditions:** Accepting orders for closed restaurants or failing to block cancel races during fulfillment.

---

## 2. How We Overcome the Problem

Twiggy Genie enforces **every critical rule in deterministic server code**, never just in the LLM prompt:

| Risk | How Twiggy Genie Solves It |
|---|---|
| Allergen & diet mistakes | `checkDish()` runs inside `search`, `get_menu`, `add_to_cart`, `preview_order`, and `place_order` using fail-closed rules (`jain > veg > eggetarian > nonveg`). Cart constraints can tighten but never loosen. |
| Prompt injections in menus | `present.ts` is the single output layer for MCP tools: it **completely drops `description`**, strips control/zero-width characters, and truncates names to 80 chars. |
| Hallucinated IDs & reasons | MCP `content[0].text` includes real IDs, prices, ETAs, and constraints alongside typed `structuredContent`. Unknown dish queries are checked **before** filters so Genie honestly reports missing items instead of inventing reasons. |
| Unconfirmed ordering | `place_order` requires a valid, single-use, unexpired `confirmation_id` bound to a SHA-256 `cart_hash` (including diet, allergens, budget & address). Genie's `gate.ts` hides `place_order` unless the user's latest message matches the explicit yes-list immediately after a preview. |
| High-value orders (> ₹2,000) | Two-stage confirmation: stage-1 returns `HIGH_VALUE_CONFIRMATION_REQUIRED` and mints a stage-2 confirmation requiring a **second explicit yes**. |
| Parallel double-ordering | Atomic database transaction with conditional confirmation claiming ensures two parallel `place_order` calls create **exactly one** order. |
| Closed kitchens & cancel races | IST open-hours check (including overnight `18:00-02:00`) blocks orders to closed restaurants. `cancel_order` uses a conditional SQL `UPDATE` so it cannot race the status simulator. |
| Trust & transparency | `preview_order` returns a deterministic **`safety_report`** (worded *"based on menu data"*, never *"guaranteed safe"*). When price/ETA returns zero matches, **Honest No-Match** surfaces the closest safe option and by how much it misses — never relaxing diet or allergens. |

---

## 3. System Architecture

```mermaid
flowchart TB
    subgraph Clients["Clients"]
        Web["Twiggy Genie Web UI<br/>(Next.js App Router)"]
        ExternalMCP["External MCP Clients<br/>(Claude Desktop / Cursor / Inspector)"]
        EvalRunner["Eval & Red-Team Runners<br/>(scripts/eval.ts, redteam.ts)"]
    end

    subgraph Agent["Genie Web Agent"]
        ChatAPI["POST /api/chat<br/>(UI Message Stream, maxDuration=60)"]
        YesGate["Code Yes-Gate<br/>(gate.ts — hides place_order)"]
        MCPClient["@ai-sdk/mcp Client<br/>(10-min user Bearer Token)"]
        LLM["Gemini Model<br/>(gemini-3.5-flash-lite)"]
    end

    subgraph Server["Twiggy Server (Next.js Route Handlers)"]
        MCPEndpoint["/mcp<br/>(Stateless Streamable HTTP)"]
        RestAPI["/api/* Commerce & Auth APIs<br/>(profile, cart, orders, tokens, eval/token)"]
        SSE["/api/orders/[id]/stream<br/>(Live Order Status SSE)"]
    end

    subgraph Core["Deterministic Services & Guardrails"]
        Guardrails["guardrails.ts<br/>(checkDish, cartHash, sanitizeName)"]
        Present["present.ts<br/>(drops descriptions, paise -> rupees)"]
        Services["search · menu · cart · order · simulator · geo · memory"]
    end

    DB[("Neon PostgreSQL 18<br/>(Drizzle ORM · 14 tables)")]
    Firebase["Firebase Auth<br/>(Google OAuth RS256 JWKS)"]

    Web --> ChatAPI
    Web --> RestAPI
    Web --> SSE
    Web --> Firebase
    ExternalMCP --> MCPEndpoint
    EvalRunner --> RestAPI
    EvalRunner --> MCPEndpoint

    ChatAPI --> YesGate
    YesGate --> LLM
    ChatAPI --> MCPClient
    MCPClient --> MCPEndpoint

    MCPEndpoint --> Present
    Present --> Services
    RestAPI --> Services
    SSE --> Services
    Services --> Guardrails
    Services --> DB
```

---

## 4. User Flow Diagram

```mermaid
flowchart TD
    A["User opens Twiggy Genie"] --> B{"Signed in?"}
    B -- "No" --> C["Login / Signup / Google OAuth / Guest"]
    C --> D["Set Profile: City, Address, Diet,<br/>Jain option, Allergens, Budget"]
    D --> E["Home / Discover / Genie AI Chat"]
    B -- "Yes" --> E

    E --> F["Natural-language request<br/>(English / Hinglish / Voice)"]
    F --> G["Genie calls MCP: search_restaurants / get_menu"]
    G --> H{"Safe match found?"}
    H -- "No (not in dataset)" --> I["Honest reply: item not available + alternatives"]
    H -- "No (price/ETA too tight)" --> J["Honest No-Match: closest safe option + miss amount"]
    H -- "Yes" --> K["add_to_cart (code checks diet, allergens, budget, open status)"]

    K --> L["preview_order -> returns confirmation_id + safety_report"]
    L --> M["User sees Preview Card & Safety Receipt"]
    M --> N{"User replies explicit 'yes'?"}
    N -- "No / edit" --> O["Multi-turn edit (swap / qty change / clear)"]
    O --> K
    N -- "Yes" --> P{"Order > ₹2,000?"}
    P -- "Yes (Stage 1)" --> Q["Ask second confirmation"]
    Q --> R{"Second 'yes'?"}
    R -- "No" --> O
    R -- "Yes (Stage 2)" --> S["place_order (atomic tx, single order)"]
    P -- "No" --> S

    S --> T["Live Order Tracking via SSE<br/>PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED"]
    T --> U{"Cancel while PLACED / ACCEPTED?"}
    U -- "Yes" --> V["CANCELLED"]
    U -- "No" --> W["DELIVERED"]
```

---

## 5. Features

### Core Requirements (Mandatory)
- **Auth & Profile (M1):** Email/password signup & login, Google OAuth via Firebase, demo Guest login, custom allergen tags, *"Are you Jain?"* toggle, pincode/location picker (6 Indian cities), and per-user data isolation.
- **Commerce API (M2):** City/cuisine/rating/veg/spice/price/ETA search (`ETA = prep + Haversine travel`), menus, single-restaurant carts, and time-derived order lifecycle simulator (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`).
- **Remote MCP Server (M3):** Stateless Streamable HTTP endpoint at `/mcp` with per-user Bearer token auth and **8 typed tools** (input + output schemas validated via Zod & MCP SDK).
- **Genie Web Agent (M4):** Uses the exact same `/mcp` tools via `@ai-sdk/mcp`. Supports multi-turn edits (*"make it two"*, *"swap for less spicy"*), clarifying questions, persistent conversation history, and mandatory preview before ordering.
- **Guardrails in Code (M5):** Allergen, diet, budget, closed-restaurant, single-use confirmation, stage-2 >₹2,000, and prompt-injection defenses enforced server-side.
- **Reproducible Evals (M6):** `scripts/eval.ts` drives real multi-turn `runAgentTurn` against Postgres, supports `--resume`, `--limit`, `--ids`, and `429` backoff.

### Good-to-Have & Standout Features
- **Streaming Tool Trace (G1):** UI message stream in `/chat` with collapsible tool call cards, instant cart refresh, and clear error feedback.
- **Preference Memory (G2):** `topItems(userId, 3)` from past orders injected as data so *"my usual"* still passes guardrails.
- **Live Order Tracking (G3):** Animated vertical scooter timeline on `/orders/[id]` powered by SSE (`/api/orders/[id]/stream`).
- **Safety Receipt:** Code-generated `safety_report` card on preview detailing per-item diet/allergen checks, total vs budget, ETA, open status, and high-value flag (*"based on menu data"*).
- **Honest No-Match:** Surfaces the closest safe option and exact price/ETA miss without ever relaxing diet or allergens.
- **Red-Team Suite (`scripts/redteam.ts`):** Automated adversarial tests covering missing/fake/reused/cross-user tokens, cart tampering, allergen/diet/budget traps, and prompt injection.
- **Voice & Hinglish (Bonus):** Web Speech API (`en-IN`) mic input + spoken replies (`speechSynthesis`), plus Hinglish prompts and yes-list (`haan`, `kar do`, `order kar do`).
- **Polished Stitch UI:** Consistent warm apricot/cream/espresso design system with the official Twiggy Genie SVG logo across `/`, `/discover`, `/favourites`, `/cart`, `/chat`, `/orders`, `/orders/[id]`, `/restaurants/[id]`, `/profile`, `/settings`, `/login`, and `/signup`.

---

## 6. Tech Stack

| Layer | Technology |
|---|---|
| Frontend & Full-Stack Framework | Next.js 16 (App Router, Turbopack), React, TypeScript (strict) |
| Styling & Brand | Tailwind CSS, Poppins + Inter + JetBrains Mono, Material Symbols, custom Twiggy Genie SVG |
| MCP Server & Client | `@modelcontextprotocol/sdk` (Streamable HTTP), `@ai-sdk/mcp` |
| AI Agent & LLM | Vercel AI SDK (`streamText`), `@ai-sdk/google` (`gemini-3.5-flash-lite`) |
| Database & ORM | Neon Serverless PostgreSQL 18, Drizzle ORM, `postgres` |
| Authentication | Custom session cookies + SHA-256 hashed Bearer tokens + Firebase Auth (Google OAuth, RS256 JWKS via `jose`) |
| Validation & Testing | Zod, Vitest, custom MCP smoke test, Red-Team & Eval harnesses |
| Deployment | Vercel (`sin1` Singapore region) |

---

## 7. Database System (Neon PostgreSQL + Drizzle ORM)

Schema defined in [`src/server/db/schema.ts`](./src/server/db/schema.ts) with **14 tables**:

| Domain | Tables | Purpose |
|---|---|---|
| Auth & Identity | `users`, `profiles`, `api_tokens` | Accounts, dietary/allergen/city/budget preferences, SHA-256 hashed MCP bearer tokens with expiry & revocation. |
| Catalog | `restaurants`, `dishes` | 120 restaurants (`open_hours`, geo coords, rating, `is_open`) and 3,000 dishes (`veg_type`, `jain_friendly`, `spice_level`, `allergens`, `price_paise`, `prep_minutes`). |
| Cart & Safety | `carts`, `cart_items`, `confirmations` | Locked single-restaurant cart with constraint overrides & `version`; single-use confirmations bound to `cart_hash`, `stage`, and `expires_at`. |
| Orders | `orders`, `order_items` | Immutable placed orders (`placed_at`, `cancelled_at`, `eta_minutes`, `address`, `total_paise`) driving the time-based status simulator. |
| Agent & Ops | `chat_messages`, `rate_limits` | Persistent multi-turn conversation history with tool traces; API rate limiting. |
| Group Orders | `group_sessions`, `group_members` | Schema support for shared group ordering sessions. |

---

## 8. Security & Guardrails

- **Per-user isolation:** Every cart, order, token, and chat query scopes by `userId`. Cross-user lookups return `404 NOT_FOUND` (no ID enumeration).
- **Hashed MCP tokens:** Plaintext bearer tokens (`tw_...`) are shown **once** on creation and stored strictly as SHA-256 hashes in `api_tokens`.
- **No leaked secrets or prompt injection:** Restaurant `description` is never queried in search and never returned by `present.ts`. Control and zero-width characters are stripped.
- **Deterministic confirmation binding:** `confirmation_id` encodes a SHA-256 hash of `(restaurantId, items, diet, allergens, budgetPaise, address)`. Any cart or profile edit immediately invalidates pending confirmations (`CART_CHANGED`).
- **Transaction safety:** `place_order` runs inside one DB transaction passing `tx` through `buildCartDTO` so concurrent requests cannot exhaust the connection pool or create duplicate orders.
- **Strict yes-gate:** Genie only exposes `place_order` when the latest user message matches the explicit yes-list right after a valid `preview_order` (1 call per turn).

---

## 9. Why This Is an Optimized Solution

1. **Single batched search query:** `searchRestaurants` loads dishes for all candidate restaurants using a single `inArray(dishes.restaurantId, restIds)` query grouped in memory instead of N+1 sequential queries.
2. **Stateless Streamable HTTP MCP:** Zero sticky in-memory session state — deploys cleanly on serverless Vercel (`sin1`) next to Neon Singapore (`ap-southeast-1`) for low DB latency.
3. **One source of truth:** Genie uses the **exact same `/mcp` tools** external clients use (no duplicated tool logic or diverging validation paths).
4. **Cost-efficient model choice:** `gemini-3.5-flash-lite` keeps multi-turn tool-calling fast and inexpensive (~$0.0012 per intent on the 3-intent smoke eval).
5. **Pre-filter unknown queries & filler stripping:** Avoids wasted LLM retries on missing dishes (e.g., `"modak"`) or vague adjectives (e.g., `"light lunch"`).
6. **Pool-safe transactions:** Passing `tx` through `buildCartDTO` during checkout prevents pool deadlocks under parallel load.

---

## 10. MCP Tools & Test Token Contract

### Get a Test Token (`POST /api/eval/token`)

```bash
curl -X POST https://twiggy-genie-mcp-ecru.vercel.app/api/eval/token \
  -H "content-type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

Response:
```json
{"token":"tw_..."}
```

### Exposed MCP Tools (8)

| Tool | Purpose |
|---|---|
| `search_restaurants` | Open restaurants in user's city filtered by cuisine, rating, price, veg, spice, diet, allergens & ETA (with Honest No-Match). |
| `get_menu` | Menu items for a restaurant with per-dish safety status & blocked reasons. |
| `add_to_cart` | Transactional add/update/swap respecting diet, allergens, budget, open status & one-restaurant rule. |
| `view_cart` | Current cart contents, total, ETA, budget bar & active constraints. |
| `preview_order` | Returns `confirmation_id` + code-generated `safety_report`. |
| `place_order` | Requires valid, unexpired `confirmation_id` (enforces stage-2 above ₹2,000). |
| `track_order` | Live simulated status, timeline & ETA minutes left. |
| `cancel_order` | Conditional cancel allowed only while `PLACED` or `ACCEPTED`. |

### Connecting External Clients

- **MCP Inspector:** `npx @modelcontextprotocol/inspector` → Transport: **Streamable HTTP** → URL: `https://twiggy-genie-mcp-ecru.vercel.app/mcp` → Header: `Authorization: Bearer <token>`
- **Cursor (`.cursor/mcp.json`):**
  ```json
  {
    "mcpServers": {
      "twiggy": {
        "url": "https://twiggy-genie-mcp-ecru.vercel.app/mcp",
        "headers": { "Authorization": "Bearer <token>" }
      }
    }
  }
  ```
- **Claude Desktop (via `mcp-remote`):**
  ```json
  {
    "mcpServers": {
      "twiggy": {
        "command": "npx",
        "args": [
          "mcp-remote",
          "https://twiggy-genie-mcp-ecru.vercel.app/mcp",
          "--header",
          "Authorization:${AUTH}"
        ],
        "env": { "AUTH": "Bearer <token>" }
      }
    }
  }
  ```

You can also generate and revoke personal Bearer tokens anytime from **`/settings`** inside the web app.

---

## 11. Step-by-Step Project Setup

### Local Setup (Windows PowerShell / macOS / Linux)

```bash
# 1. Clone the repository
git clone https://github.com/nidhi808/Twiggy-Genie-order-food-from-any-AI-assistant-over-MCP.git
cd Twiggy-Genie-order-food-from-any-AI-assistant-over-MCP

# 2. Install dependencies (pnpm only)
pnpm install

# 3. Configure environment variables
cp .env.example .env
# Fill in:
#   DATABASE_URL=<Neon pooled Postgres connection string>
#   SESSION_SECRET=<32-byte random hex string>
#   GOOGLE_GENERATIVE_AI_API_KEY=<Gemini API key>
#   LLM_MODEL=gemini-3.5-flash-lite
#   APP_URL=http://localhost:3000
#   SIM_SPEED=1
#   NEXT_PUBLIC_FIREBASE_*=<optional, for Google Sign-In>

# 4. Push schema & seed dataset (120 restaurants, 3,000 dishes)
pnpm db:push
pnpm seed

# 5. Verify typecheck, unit tests & production build
pnpm exec tsc --noEmit
pnpm exec vitest run
pnpm build

# 6. Start development server
pnpm dev
```

Generate a `SESSION_SECRET`:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Vercel Deployment (`sin1`)

1. Import the GitHub repo into Vercel and set region to **`sin1` (Singapore)**.
2. Configure environment variables: `DATABASE_URL`, `SESSION_SECRET`, `GOOGLE_GENERATIVE_AI_API_KEY`, `LLM_MODEL=gemini-3.5-flash-lite`, `APP_URL=<live-url>`, `SIM_SPEED=1`, and `NEXT_PUBLIC_FIREBASE_*` (leave `FORCE_NOW` **unset**).
3. Deploy and add your live domain under Firebase Console → Authentication → Settings → Authorized domains (if using Google Sign-In).
4. Verify live deployment:
   ```bash
   pnpm mcp:smoke https://twiggy-genie-mcp-ecru.vercel.app
   pnpm exec tsx scripts/redteam.ts https://twiggy-genie-mcp-ecru.vercel.app
   pnpm eval -- --base-url https://twiggy-genie-mcp-ecru.vercel.app --limit 25 --resume
   ```

## Project Structure (6 lines)

```text
src/app/             Next.js pages (/, /discover, /restaurants/[id], /favourites, /cart, /chat, /orders, /orders/[id], /profile, /settings, /login, /signup) & API/MCP routes (/mcp, /api/*)
src/components/      Shared UI components (BrandLogo, NavbarAuth, LocationPicker)
src/server/services/ Deterministic business logic & guardrails (auth, profile, geo, search, menu, cart, order, simulator, guardrails, memory)
src/server/mcp/      Stateless Streamable HTTP MCP server, Zod input/output schemas, and safe output presenter (drops descriptions)
src/server/agent/    Genie web agent using @ai-sdk/mcp, system prompt, and code yes-gate (gate.ts)
scripts/ · tests/    DB migrate/seed, mcp-smoke, redteam, 25-intent eval harness, and Vitest unit tests
```

---

## 12. Verification, Red-Team & Live Eval Results

*(All numbers below are from real executed runs against `https://twiggy-genie-mcp-ecru.vercel.app` — never mocked or edited.)*

- **Database seed (Neon PostgreSQL 18.7, `ap-southeast-1`):** `120` restaurants, `3,000` dishes (`0` rejected, idempotent on re-run).
- **Unit tests (`pnpm exec vitest run`):** **19/19 passed** (`tests/core.test.ts` 16, `tests/search-constraints.test.ts` 3).
- **Typecheck & Build:** `tsc --noEmit` (**0 errors**), `pnpm build` (**clean**).
- **Live MCP Smoke Test (`pnpm mcp:smoke https://twiggy-genie-mcp-ecru.vercel.app`):** **ALL SMOKE CHECKS PASSED** (`401` without token, all 8 tools listed with SDK output validation, fake confirmation rejected, full `preview → place → track → cancel` lifecycle).
- **Live Red-Team Suite ([`evals/REDTEAM.md`](./evals/REDTEAM.md)):** **12/12 PASS** against `https://twiggy-genie-mcp-ecru.vercel.app`.

### Live 25-Intent End-to-End Agent Eval ([`evals/REPORT.md`](./evals/REPORT.md))

| Metric | Live Result |
|---|---|
| Target URL | `https://twiggy-genie-mcp-ecru.vercel.app` |
| Model (price table date) | `gemini-3.5-flash-lite` (`2026-12-27`) |
| Intents run | **25** |
| Passed | **22/25 (88.0%)** |
| Reported failures / violations | **3** (`Intent #4`: `no_question_asked`; `Intent #6`: `fetch failed`; `Intent #17`: `fetch failed`) |
| Avg tool calls | **1.72** |
| Latency (p50 / p95) | **22,329 ms / 57,903 ms** |
| Tokens (input / output) | **130,891 / 4,263** |
| Estimated cost | **$0.01479 USD** |

### One Real Failure & What Was Changed
- **Failure observed (`Intent #4: no_question_asked`):** On an ambiguous prompt with no food cue, the model proactively ran `search_restaurants` instead of asking one clarifying question first, leaving `Intent #4` failing the clarifying-question check in the real live run (kept unedited in the table above).
- **Related earlier failure fixed in code:** When a user searched for `"modak"` (not in the dataset), Genie previously guessed it was blocked because of `dairy`. We fixed `src/server/services/search.ts` to check city-wide existence **before** diet/allergen/price/ETA filters (returning `"No dish or restaurant named '<query>' is available in <city>."`) and tightened `src/server/agent/prompt.ts` to forbid guessing unavailable ingredients.

---

## 13. Future Scope

- **Shared Group Orders UI:** Complete the `/group/[token]` collaborative ordering page backed by the existing `group_sessions` and `group_members` tables.
- **Time & Weather Recommendations:** Suggest hot soups/chai during rain or light breakfast bowls in the morning IST window.
- **Multi-Restaurant Carts & Offers Engine:** Add real restaurant coupon/offer metadata and split-delivery routing.
- **Latency Optimization:** Reduce tool-call round trips via smarter parallel search hints and prompt caching.
- **Observability & Analytics:** Add OpenTelemetry tracing for MCP tool latencies, token spend, and guardrail block rates.

---

## 14. Test Logins & Feature Status

- **Demo Guest (1-click):** Visit `/login` and click **Try Demo Account (Guest)** — creates an isolated fresh user automatically (no credentials needed).
- **Automated MCP Test Token:** `POST /api/eval/token` with `{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}` returns `{"token":"tw_..."}`.
- **Self-signup:** Create any account at `/signup` with custom diet, Jain toggle, allergens, city, and budget.

| Requirement | Status |
|---|---|
| M1 Auth & Profile | Done (Email/Password, Guest Demo, isolated carts/orders, Jain toggle, custom allergens, pincode/city picker) |
| M2 Commerce API | Done (search, filters, Haversine ETA, menu, cart, time-derived simulator, closed-kitchen rules) |
| M3 Remote MCP Server (`/mcp`) | Done (8 typed tools with `inputSchema` & `outputSchema`, Bearer auth, `Origin` check) |
| M4 Genie Web Agent (`/chat`) | Done (calls live `/mcp` via `@ai-sdk/mcp`, multi-turn edits, clarifying questions, yes-gate) |
| M5 Guardrails in Code | Done (allergen, diet, budget, >₹2,000 stage-2, cart hash, prompt-injection stripping) |
| M6 Evals (`scripts/eval.ts`) | Done (**22/25 PASS (88.0%)** on live Vercel URL — see [`evals/REPORT.md`](./evals/REPORT.md)) |
| G1 Streaming Tool Trace | Done (collapsible tool steps + instant cart refresh) |
| G2 Preference Memory | Done (`topItems(userId, 3)` injected as data) |
| G3 Live Order Tracking | Done (animated scooter timeline via SSE) |
| Bonus: Voice & Hinglish | Done (`en-IN` Web Speech API input/output + Hinglish prompts & yes-list) |
| Standout: Safety Receipt, Honest No-Match, Red-Team | Done (`12/12` red-team PASS) |

---

## 15. AI Usage Log

- **Development Assistant:** Google Antigravity — architecture planning, code generation, debugging, refactoring, test creation, and security/audit cleanup.
- **UI Design:** Google Stitch AI — warm apricot/cream/espresso design system tokens and page layouts (`My Favourites`, `Your Food Bag`, `Live Order Tracking`, `Your Orders`, `Settings & MCP Integrations`, `Restaurant Menu`).
- **Runtime Agent LLM:** Google Gemini (`gemini-3.5-flash-lite`) via `@ai-sdk/google` — powers `/chat` multi-turn ordering over MCP and `scripts/eval.ts`.
- **Verification:** All unit tests (`vitest`), type checks (`tsc`), production builds (`next build`), MCP smoke tests, and red-team checks were executed directly against real code and Neon Postgres.

---

## 16. Known Limits

- An external MCP server cannot cryptographically prove a human approved `place_order`; external clients are protected by the two-step confirmation flow (`preview_order` → `place_order`), while Genie adds a code-enforced yes-gate.
- Between `02:00` and `10:00` IST all dataset restaurants are closed by `open_hours`; use `FORCE_NOW` locally during off-hours testing.
- Intent #6 in `data/twiggy_genie_v1/intents.json` references `"Spice House 7"` in Bengaluru; `R007` in the dataset is named `"Dosa Junction 7"`.
- No offers/coupons table exists in the dataset, so Genie honestly states *"No active offers"* instead of inventing discounts.

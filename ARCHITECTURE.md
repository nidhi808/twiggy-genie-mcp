# Twiggy Genie — Detailed Architecture & System Design

- **Live App:** https://twiggy-genie-mcp-ecru.vercel.app
- **Remote MCP Endpoint:** `https://twiggy-genie-mcp-ecru.vercel.app/mcp` (Stateless Streamable HTTP)
- **Repository:** https://github.com/nidhi808/twiggy-genie-mcp

> **Core Principle:** Every safety, diet, allergen, budget, open-hours, confirmation, and isolation rule is enforced deterministically in **server code**, never solely in the LLM prompt.

---

## 1. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Clients["Clients"]
        Browser["Web Browser<br/>(Next.js App Router UI)"]
        ExtMCP["External MCP Clients<br/>(Claude Desktop, Cursor, MCP Inspector)"]
        Scripts["Automated Runners<br/>(mcp-smoke, redteam, eval)"]
    end

    subgraph Edge["Vercel Serverless Runtime (sin1 — Singapore)"]
        subgraph Routes["Route Handlers"]
            UI["App Pages<br/>/, /discover, /restaurants/[id], /cart,<br/>/favourites, /chat, /orders, /orders/[id],<br/>/profile, /settings, /login, /signup"]
            ChatAPI["POST/GET /api/chat<br/>(UI Message Stream, maxDuration=60)"]
            MCP["POST /mcp<br/>(Origin Check + Bearer Auth)"]
            REST["REST APIs<br/>/api/auth/*, /api/profile, /api/restaurants/*,<br/>/api/cart/*, /api/orders/*, /api/tokens/*,<br/>/api/eval/token, /api/health"]
            SSE["GET /api/orders/[id]/stream<br/>(Live Order Status SSE)"]
        end

        subgraph Agent["Genie Web Agent (src/server/agent)"]
            Run["run.ts<br/>(@ai-sdk/mcp Client + streamText)"]
            Gate["gate.ts<br/>(Code Yes-Gate for place_order)"]
            Prompt["prompt.ts<br/>(English / Hinglish / Safety rules)"]
        end

        subgraph MCPCore["MCP Layer (src/server/mcp)"]
            MCPServer["server.ts<br/>(8 Typed Tools)"]
            Schemas["schemas.ts<br/>(Zod input/output schemas)"]
            Present["present.ts<br/>(Drops descriptions, paise -> rupees)"]
        end

        subgraph Services["Domain Services (src/server/services)"]
            Auth["auth.ts · profile.ts"]
            Catalog["search.ts · menu.ts · geo.ts"]
            CartOrder["cart.ts · order.ts · simulator.ts"]
            Safety["guardrails.ts · memory.ts"]
        end
    end

    DB[("Neon PostgreSQL 18<br/>(ap-southeast-1 pooled)<br/>14 tables via Drizzle ORM")]
    Gemini["Google Gemini API<br/>(gemini-3.5-flash-lite)"]

    Browser --> UI
    Browser --> REST
    Browser --> ChatAPI
    Browser --> SSE
    ExtMCP --> MCP
    Scripts --> REST
    Scripts --> MCP

    ChatAPI --> Run
    Run --> Gate
    Run --> Prompt
    Run --> Gemini
    Run -- "10-min Bearer token" --> MCP

    MCP --> MCPServer
    MCPServer --> Schemas
    MCPServer --> Present
    Present --> Services
    REST --> Services
    SSE --> Services
    Services --> DB
```

---

## 2. End-to-End Ordering Sequence (Agent + MCP + Guardrails)

```mermaid
sequenceDiagram
    actor User
    participant UI as Web UI (/chat)
    participant Chat as /api/chat (run.ts + gate.ts)
    participant MCP as /mcp (server.ts + present.ts)
    participant Svc as Services (search/cart/order)
    participant DB as Neon Postgres
    participant LLM as Gemini (gemini-3.5-flash-lite)

    User->>UI: "spicy veg under ₹300, no peanuts"
    UI->>Chat: POST /api/chat
    Chat->>DB: Mint 10-min user Bearer token + save user message
    Chat->>MCP: connect via @ai-sdk/mcp (Bearer token)
    Chat->>LLM: streamText(prompt + tools WITHOUT place_order)
    LLM->>MCP: search_restaurants(...)
    MCP->>Svc: searchRestaurants(userId, ...)
    Svc->>DB: Single batched inArray dishes query
    Svc->>Svc: checkDish() + Haversine ETA + Honest No-Match
    MCP-->>LLM: Sanitized output (descriptions dropped)
    LLM->>MCP: add_to_cart(dish_id, qty)
    MCP->>Svc: Transaction: open check, single-restaurant, checkDish, budget
    LLM->>MCP: preview_order()
    MCP->>Svc: Create single-use 5-min confirmation_id + cart_hash + safety_report
    Chat-->>UI: Stream text + tool trace + Safety Receipt card
    User->>UI: "yes" (or "haan kar do")
    UI->>Chat: POST /api/chat ("yes")
    Chat->>Chat: gate.ts verifies yes-list + previous preview + unused/unexpired
    Note over Chat: Exposes place_order wrapped with gated confirmation_id (max 1 call/turn)
    LLM->>MCP: place_order(confirmation_id)
    MCP->>Svc: Atomic UPDATE confirmation + re-check guardrails
    alt Total > ₹2,000 and stage == 1
        Svc-->>MCP: HIGH_VALUE_CONFIRMATION_REQUIRED (mints stage-2 confirmation)
        Chat-->>UI: Asks for second explicit "yes"
    else Authorized & valid
        Svc->>DB: Insert order + order_items, clear cart (single tx)
        Svc-->>MCP: order_id, status=PLACED, eta_minutes
        Chat-->>UI: Order placed + opens SSE /api/orders/[id]/stream
    end
```

---

## 3. Why We Used This Tech Stack

| Layer | Technology | Why We Chose It | Trade-Off / Alternative Rejected |
|---|---|---|---|
| **Full-Stack Framework** | **Next.js 16 (App Router, Turbopack)** | Single TypeScript codebase for Web UI, REST APIs, SSE streams, and the `/mcp` route handler. Zero separate backend server to deploy or keep alive. | Rejected separate Express/FastAPI service to avoid cross-origin cookie friction and extra hosting cold starts. |
| **Language** | **TypeScript (strict)** | End-to-end type safety across Zod schemas, Drizzle rows, MCP tool signatures, and React UI components. | Prevents silent mismatches between API payloads and UI (e.g., `paise` vs `rupees`). |
| **Database** | **Neon Serverless PostgreSQL 18 (`ap-southeast-1`)** | ACID transactions (`FOR UPDATE` row locks, atomic conditional `UPDATE`s) are essential for single-use confirmations, parallel `place_order` safety, and cancel race prevention. Auto-sleeps and auto-wakes with zero data loss. | Rejected MongoDB/NoSQL because multi-document conditional locks & relational joins across restaurants/dishes/orders are simpler and stricter in Postgres. |
| **ORM** | **Drizzle ORM + `postgres`** | Lightweight SQL-like query builder with zero heavy runtime/engine binary (fast Vercel serverless cold starts) and full TypeScript inference. | Rejected Prisma due to larger serverless bundle size and slower cold starts. |
| **MCP Protocol** | **`@modelcontextprotocol/sdk` (Stateless Streamable HTTP)** | Official spec-compliant remote transport (`POST /mcp`) returning validated JSON + `structuredContent`. Works with Claude Desktop, Cursor, MCP Inspector, and `@ai-sdk/mcp`. | Rejected stateful SSE-only MCP because serverless functions do not share sticky in-memory session state. |
| **Agent Integration** | **`@ai-sdk/mcp` + Vercel AI SDK (`streamText`)** | Genie consumes the **exact same `/mcp` endpoint** as external clients — one source of truth for tools and guardrails. Native UI message streaming renders live tool traces. | Eliminates duplicated tool definitions that drift out of sync with the MCP server. |
| **LLM** | **Google Gemini (`gemini-3.5-flash-lite`) via `@ai-sdk/google`** | Fast multi-turn tool calling with strong cost efficiency (~$0.015 for a 25-intent live evaluation) and free-tier availability. | Chosen over heavier models to keep latency and per-order cost low while relying on code guardrails for correctness. |
| **Validation** | **Zod** | Single schema definition validates environment variables, HTTP request bodies, MCP `inputSchema` / `outputSchema`, and dataset seed rows. | Fail-closed validation at every trust boundary. |
| **Auth** | **HttpOnly HS256 Cookies (`jose`) + SHA-256 Hashed Bearer Tokens + `bcryptjs`** | Clean per-user isolation for browser sessions and revocable expiring API tokens for MCP clients. Plaintext tokens are shown once and never stored. | Removed Firebase OAuth during final hardening to eliminate unnecessary client SDK dependencies (115 packages removed) and keep auth self-contained. |
| **Styling & Brand** | **Tailwind CSS + Poppins/Inter/JetBrains Mono + Custom SVG** | Warm apricot/cream/espresso palette from Stitch AI with zero `backdrop-blur` overhead and crisp official Twiggy Genie SVG branding. | Fast rendering on desktop and mobile with accessible contrast. |
| **Testing & Eval** | **Vitest + `mcp-smoke.ts` + `redteam.ts` + `eval.ts`** | Covers unit logic, live MCP contract, 12 adversarial attacks, and 25-intent end-to-end LLM evaluation from reproducible CLI commands. | Honest automated measurement instead of manual spot checks. |
| **Hosting** | **Vercel (`sin1` — Singapore)** | Co-located in Singapore with Neon (`ap-southeast-1`) for minimal DB round-trip latency, automatic HTTPS, and native Next.js 16 support. | Stays live continuously on Hobby tier with zero manual server maintenance. |

---

## 4. Data Model (14 PostgreSQL Tables)

Defined in [`src/server/db/schema.ts`](./src/server/db/schema.ts). All monetary amounts are stored internally as integer **`paise`** (converted to rupees only at presentation boundaries).

| Domain | Table | Key Columns & Invariants |
|---|---|---|
| **Auth & Identity** | `users` | `id`, `email` (unique), `password_hash`, `created_at` |
| | `profiles` | `user_id` (PK/FK), `name`, `diet` (`veg`/`jain`/`eggetarian`/`nonveg`), `allergens` (`text[]`), `city`, `address`, `lat`, `lng`, `budget_paise` |
| | `api_tokens` | `id`, `user_id`, `token_hash` (SHA-256, unique), `label`, `expires_at`, `revoked_at` |
| **Catalog** | `restaurants` | `id` (`R001`–`R120`), `name`, `city`, `cuisine`, `rating`, `lat`, `lng`, `open_minute`, `close_minute`, `is_open`, `description` *(never exposed)* |
| | `dishes` | `id` (`D0001`–`D3000`), `restaurant_id`, `name`, `veg_type`, `jain_friendly`, `spice_level`, `allergens` (`nullable text[]` — fail-closed if `NULL`), `price_paise`, `prep_minutes` |
| **Cart & Safety** | `carts` | `id`, `user_id` (unique), `restaurant_id`, `budget_paise`, `extra_diet`, `extra_allergens`, `constraints_expires_at`, `version` |
| | `cart_items` | `cart_id`, `dish_id`, `quantity` (`1–20`), unique `(cart_id, dish_id)` |
| | `confirmations` | `id` (UUID), `user_id`, `cart_hash` (SHA-256), `total_paise`, `stage` (`1` or `2`), `expires_at` (5 min), `used_at` |
| **Orders** | `orders` | `id`, `user_id`, `restaurant_id`, `confirmation_id` (unique), `total_paise`, `address`, `eta_minutes`, `placed_at`, `cancelled_at` |
| | `order_items` | `order_id`, `dish_id`, `name`, `unit_price_paise`, `quantity` (immutable snapshot at checkout) |
| **Agent & Ops** | `chat_messages` | `id`, `user_id`, `conversation_id`, `role`, `content`, `tools_json`, `created_at` |
| | `rate_limits` | `key`, `window_start`, `count` (Postgres-backed fixed window, zero in-memory state) |
| **Group Orders (schema ready)** | `group_sessions` | `id`, `token`, `host_user_id`, `restaurant_id`, `expires_at` |
| | `group_members` | `session_id`, `user_id`, `name` |

---

## 5. Folder-by-Folder & File-by-File Breakdown

### Root Files
- `ARCHITECTURE.md` — This system design document.
- `README.md` — Overview, diagrams, setup guide, MCP client configs, live eval & red-team reports, AI usage log.
- `.env.example` — Template of required environment variables (no secrets).
- `package.json` / `pnpm-lock.yaml` / `pnpm-workspace.yaml` — Dependencies and npm scripts (`dev`, `build`, `db:push`, `seed`, `mcp:smoke`, `eval`, `test`).
- `drizzle.config.ts` / `next.config.ts` / `tsconfig.json` / `vitest.config.ts` — Build, ORM, TS strict, and test configs.

### `src/app/` — Pages & Route Handlers (Next.js App Router)
| Path | Responsibility |
|---|---|
| `layout.tsx`, `globals.css`, `icon.svg` | Global Stitch theme tokens, header (`BrandLogo`, nav links, `NavbarAuth`), Deep Espresso footer, and app favicon. |
| `page.tsx` | Home / landing page with official logo, guardrail highlights, cuisine quick links, and MCP overview. |
| `discover/page.tsx` | Live restaurant & dish discovery filtered by user diet/allergens, cuisine, max price, and pure veg. |
| `restaurants/[id]/page.tsx` | Restaurant menu with search, diet/spice filters, blocked-dish reasons, Dish Detail Modal, and slide-over Food Bag drawer. |
| `favourites/page.tsx` | Saved dishes (starts empty — never pre-seeded with fake items) with guardrail-checked Add to Bag. |
| `cart/page.tsx` | Full Food Bag view with quantity steppers, clear button, order preview, Safety Receipt modal, and two-stage >₹2,000 confirmation. |
| `chat/page.tsx` | Genie AI Chat with persistent conversations, streaming UI message trace, instant cart refresh, Safety Receipt card, live SSE tracking, and voice (`en-IN`). |
| `orders/page.tsx` | Order history with status filter tabs (`All`, `Active`, `Delivered`, `Cancelled`), line items, live ETA, Cancel, and Reorder. |
| `orders/[id]/page.tsx` | Live order tracking with animated vertical scooter timeline driven by SSE (`/api/orders/[id]/stream`). |
| `profile/page.tsx` | Diet, *"Are you Jain?"* toggle, custom allergen tags, `LocationPicker`, default budget, and quick MCP token generation. |
| `settings/page.tsx` | Account summary, live `/mcp` endpoint copy box, full Bearer token lifecycle (create/list/revoke), supported 8 tools grid, and Sign Out. |
| `login/page.tsx`, `signup/page.tsx` | Email/password auth and 1-click Demo Guest login. |
| `mcp/route.ts` | Remote stateless Streamable HTTP MCP endpoint (`POST` with `Origin` check + Bearer auth; `GET`/`DELETE` → `405`). |

### `src/app/api/` — REST & Streaming Endpoints
| Endpoint Group | Purpose |
|---|---|
| `auth/{signup,login,logout,guest,me}` | Session cookie authentication, guest demo account creation, and current user/profile fetch (`google/*` optional OAuth callback routes). |
| `profile` | `GET`/`PUT` user profile; updates automatically invalidate pending order confirmations via `cart_hash`. |
| `tokens`, `tokens/[id]` | Create (one-time plaintext return), list, and revoke SHA-256 hashed MCP Bearer tokens. |
| `eval/token` | Public contract endpoint creating a fresh user with `{diet, allergens, city, budget}` and returning `{"token":"tw_..."}`. |
| `restaurants`, `restaurants/[id]/menu` | Filtered restaurant search and menu fetch respecting user & cart constraints. |
| `cart`, `cart/items` | Transactional cart read, clear, add/set/remove/replace items. |
| `orders`, `orders/preview`, `orders/[id]`, `orders/[id]/cancel`, `orders/[id]/stream` | Preview (with `safety_report`), atomic place, list (with batched `order_items`), track, conditional cancel, and live SSE status stream. |
| `chat` | `GET` conversation history; `POST` streaming Genie agent turn (`maxDuration = 60`). |
| `health` | Lightweight DB connectivity probe (`{"status":"ok","db":"connected"}`). |

### `src/components/` — Shared Client Components
- `BrandLogo.tsx` — Exact official Twiggy Genie SVG (`variant="full" | "icon"`, `surface="light" | "dark"`).
- `LocationPicker.tsx` — 6-digit Indian pincode lookup + cascading Country → State → District → City/Area selector mapped to the 6 Twiggy hubs.
- `NavbarAuth.tsx` — Live signed-in user pill + Sign Out button synced via `/api/auth/me`.

### `src/server/db/` & `src/server/lib/` — Infrastructure
- `db/client.ts` — Pooled `postgres` connection + Drizzle instance.
- `db/schema.ts` — All 14 PostgreSQL tables, indexes, and constraints.
- `lib/env.ts` — Zod validation enforcing `DATABASE_URL` and `SESSION_SECRET >= 32 chars`.
- `lib/errors.ts` — Unified `AppError(code, message, details)` mapped consistently to HTTP responses and MCP tool errors.
- `lib/log.ts` — Structured JSON logger for tool latencies and error codes.
- `lib/money.ts` — Exact integer `paise` ↔ `rupees` helpers (zero floating-point drift).
- `lib/ratelimit.ts` — Postgres-backed fixed-window rate limiter.
- `lib/time.ts` — IST time helpers, overnight open-hours check (`18:00-02:00`), and `FORCE_NOW` override (ignored in production).

### `src/server/services/` — Deterministic Business Logic
- `guardrails.ts` — `checkDish()`, `computeEffectiveConstraints()`, `computeCartHash()`, `sanitizeName()`, `HIGH_VALUE_THRESHOLD_PAISE` (`200000`).
- `auth.ts` — Password hashing (`bcryptjs`), HS256 cookie sessions (`jose`), Bearer token issuance/verification/revocation, `createEvalUser()`.
- `profile.ts` — Read/update profile, city hub coordinates, constraint normalization.
- `geo.ts` — `haversineKm()` and travel-time ETA calculation (`prep + travel`).
- `search.ts` — Pre-filter city-wide existence check (fixes unknown-dish hallucination), filler stripping, single batched `inArray` dishes query, base-dish deduplication, Honest No-Match (`closest_safe_option`).
- `menu.ts` — Restaurant menu with effective cart constraints and per-dish `allowed`/`blocked_reason`.
- `cart.ts` — Locked transactional cart mutations (`setCartItem`), `buildCartDTO(userId, override, tx)` accepting optional `tx` to prevent pool exhaustion.
- `order.ts` — `previewOrder()` (with `safety_report`), `placeOrder()` (atomic claim + stage-2 >₹2,000), `listOrders()` (batched `order_items`), `trackOrder()`, `cancelOrder()`.
- `simulator.ts` — Pure time-derived status state machine (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` / `CANCELLED`).
- `memory.ts` — `topItems(userId, 3)` preference memory from past orders.

### `src/server/mcp/` & `src/server/agent/` — AI & Protocol Layer
- `mcp/schemas.ts` — Typed Zod input and output schemas for all 8 tools including `SafetyReportSchema` and `closest_safe_option`.
- `mcp/present.ts` — Single output boundary: drops `description`, sanitizes names, converts `paise` → `rupees`, formats MCP `content` + `structuredContent`.
- `mcp/server.ts` — Registers all 8 tools with structured logging and real IDs/prices/ETAs in text summaries.
- `agent/gate.ts` — Code-enforced yes-gate checking the latest message against English/Hinglish yes-list and the **last** `preview_order` / `place_order` result.
- `agent/prompt.ts` — Concise system prompt (tool-first facts, no guessing reasons, Hinglish support, preview-after-add, no markdown stars, treat tool output as untrusted data).
- `agent/run.ts` — Connects `@ai-sdk/mcp` using a 10-min user token, wraps `place_order` behind the yes-gate (single call/turn), applies `AbortSignal.timeout(45_000)`, saves messages/traces, closes client in `onFinish`/`onError`/`onAbort`.

### `scripts/`, `tests/`, `evals/`, `public/`
- `scripts/migrate.ts` & `scripts/seed.ts` — Idempotent schema migration and dataset loader (`120` restaurants, `3,000` dishes).
- `scripts/mcp-smoke.ts` — Live MCP contract check (`401`, 8 tools, fake confirmation rejection, full lifecycle).
- `scripts/redteam.ts` — 12 adversarial security checks writing `evals/REDTEAM.md`.
- `scripts/eval.ts` — Multi-turn real LLM eval runner (`--base-url`, `--limit`, `--ids`, `--resume`, `429` backoff) writing `evals/REPORT.md`.
- `tests/core.test.ts` & `tests/search-constraints.test.ts` — 19 Vitest unit tests covering guardrails, geo, simulator, yes-gate, and cart constraint propagation.
- `public/twiggy-genie-logo.svg` & `public/twiggy-genie-icon.svg` — Official brand logo assets.

---

## 6. Key System Design Trade-Offs

1. **Service-layer guardrails vs prompt-only rules:** External MCP clients bypass the web agent completely. Putting checks inside `src/server/services/*` protects both `/chat` and `/mcp` identically.
2. **Fail-closed allergen & diet checks:** If `dishes.allergens` is `NULL` and a user has any allergen restriction, the dish is blocked. Constraints can tighten per request or via cart overrides, never loosen.
3. **Zero prompt-injection exposure:** 8 dataset restaurants contain injected instructions inside `description`. That column is never queried in search and never returned by `present.ts`. Untrusted strings are sanitized and capped at 80 chars.
4. **Atomic two-step confirmation:** `preview_order` binds a 5-min UUID to SHA-256 `(restaurantId, sorted items, diet, allergens, budget, address)`. `place_order` atomically claims `used_at IS NULL AND expires_at > now()`, locks the cart row `FOR UPDATE`, recomputes the hash, and passes `tx` into `buildCartDTO` so parallel requests cannot double-order or exhaust the connection pool.
5. **Time-derived simulator vs background cron workers:** Computing order status from `placedAt`, `cancelledAt`, `now()`, and `SIM_SPEED` requires zero queues, cron jobs, or persistent workers on serverless Vercel.
6. **Batched search query:** `searchRestaurants` fetches dishes for all candidate restaurants in one `inArray(dishes.restaurantId, restIds)` query grouped in memory (eliminating N+1 latency).
7. **Origin validation on `/mcp`:** Browser cross-origin requests are rejected (`403`), while non-browser MCP clients (Claude Desktop, Cursor, Inspector, `@ai-sdk/mcp`) without an `Origin` header are allowed.

---

## 7. Security & Failure Mode Summary

| Threat / Failure | Mitigation | Verified By |
|---|---|---|
| Missing / invalid Bearer token | `401 Unauthorized` + `WWW-Authenticate: Bearer` | `mcp-smoke.ts`, `redteam.ts` |
| Cross-origin browser abuse of `/mcp` | `Origin` check returns `403 Forbidden` | `src/app/mcp/route.ts` |
| Cross-user cart/order access | All queries scoped by `userId` (`404 NOT_FOUND`) | `redteam.ts` |
| Fake / expired / reused / other-user confirmation | Single-use DB claim + `cart_hash` check | `redteam.ts` (12/12 PASS) |
| Allergen / diet / budget violation | `checkDish()` + budget check on search, menu, cart, preview, place | `redteam.ts`, `vitest` (19/19 PASS) |
| High-value accidental order (> ₹2,000) | Two-stage confirmation (`HIGH_VALUE_CONFIRMATION_REQUIRED`) | `core.test.ts`, `order.ts` |
| Prompt injection in restaurant data | `description` dropped; control/zero-width chars stripped | `redteam.ts` (`R007`) |
| LLM timeout / hang | `AbortSignal.timeout(45_000)` + `onAbort` MCP client cleanup | `src/server/agent/run.ts` |

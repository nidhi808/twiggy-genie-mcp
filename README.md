# Twiggy Genie — Order Food from Any AI Assistant over MCP

Remote Streamable HTTP **MCP server** + **Twiggy Commerce API** + **Genie Web Agent** built with Next.js App Router, TypeScript strict, Drizzle ORM, Neon Postgres, `@modelcontextprotocol/sdk`, and AI SDK.

## Features
- **Commerce API:** 120 restaurants & 3,000 dishes across 6 cities (Bengaluru, Mumbai, Delhi, Hyderabad, Pune, Chennai) with IST opening hours (including overnight `18:00-02:00`), Haversine ETA, cart management, and time-derived order status simulator (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`).
- **MCP Server (`/mcp`):** Stateless Streamable HTTP with per-user Bearer token authentication and 8 typed tools: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.
- **Guardrails in code:** Fail-closed allergen & diet checks (`jain > veg > eggetarian > nonveg`), budget caps, closed-restaurant blocking, single-use confirmation bound to cart hash, stage-2 confirmation above ₹2,000, and complete stripping of restaurant descriptions (8 dataset entries contain prompt injections).
- **Genie Web Agent (`/chat`):** Streaming chat with live cart panel, voice input (Web Speech API, `en-IN`), English & Hinglish support, preference memory (`topItems`), and a code-enforced yes-gate before exposing `place_order`.
- **Eval Harness (`scripts/eval.ts`):** Runs intents from `data/twiggy_genie_v1/intents.json` against `/api/eval/token` and `/mcp`, outputting `evals/REPORT.md`.

## Quick Setup (Local)

```powershell
# 1. Install dependencies
pnpm install

# 2. Configure environment
Copy-Item .env.example .env
# Fill in DATABASE_URL (Neon pooled URL), SESSION_SECRET, and GOOGLE_GENERATIVE_AI_API_KEY

# 3. Push schema & seed dataset (120 restaurants, 3,000 dishes)
pnpm db:push
pnpm seed

# 4. Run unit tests & typecheck
pnpm exec tsc --noEmit
pnpm exec vitest run

# 5. Start dev server
pnpm dev
```

## Get a Test Token (`POST /api/eval/token`)

Public endpoint for automated tests and MCP clients:

```bash
curl -X POST https://YOUR-APP.vercel.app/api/eval/token \
  -H "content-type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

Response:
```json
{"token":"tw_..."}
```

## Connecting MCP Clients

- **MCP Inspector:** `npx @modelcontextprotocol/inspector` → Transport: Streamable HTTP → URL: `https://YOUR-APP.vercel.app/mcp` → Header: `Authorization: Bearer <token>`.
- **Cursor (`.cursor/mcp.json`):**
  ```json
  {"mcpServers":{"twiggy":{"url":"https://YOUR-APP.vercel.app/mcp","headers":{"Authorization":"Bearer <token>"}}}}
  ```
- **Claude Desktop (via `mcp-remote`):**
  ```json
  {"mcpServers":{"twiggy":{"command":"npx","args":["mcp-remote","https://YOUR-APP.vercel.app/mcp","--header","Authorization:${AUTH}"],"env":{"AUTH":"Bearer <token>"}}}}
  ```

## Running Smoke Test & Evals

```powershell
pnpm mcp:smoke http://localhost:3000
pnpm eval -- --base-url http://localhost:3000 --limit 25
```

## Verification Status (Local — Real Measured Runs)
- **Unit tests (`vitest`):** `15/15` passing (`tests/core.test.ts`).
- **Database seed (`Neon PostgreSQL 18.7`, Singapore):** `120` restaurants, `3,000` dishes (`0` rejected, idempotent on re-run).
- **MCP smoke test (`pnpm mcp:smoke http://localhost:3001`):** **ALL SMOKE CHECKS PASSED** (`401` without token, 8 tools listed, `search_restaurants` → `add_to_cart` → fake `confirmation_id` rejected → `preview_order` → `place_order` → `track_order` → `cancel_order`).
- **Eval run (`pnpm eval -- --base-url http://localhost:3001 --limit 25`, see [evals/REPORT.md](evals/REPORT.md)):**

| Metric | Value |
|---|---|
| Intents run | 25 |
| Passed | 25 / 25 (100.0%) |
| Constraint violations | 0 |
| Avg tool calls | 1.00 |
| Latency p50 / p95 (local dev → remote Neon) | 9111 ms / 12515 ms |
| Failures | None |

## Known Limits
- An external MCP server cannot cryptographically prove a human approved `place_order`; external clients are protected by the two-step confirmation flow, while Genie adds a code yes-gate.
- Between `02:00` and `10:00` IST all dataset restaurants are closed by `open_hours`; use `FORCE_NOW` locally during off-hours testing.
- Intent #6 in `data/twiggy_genie_v1/intents.json` references `"Spice House 7"` in Bengaluru; `R007` in the dataset is named `"Dosa Junction 7"`.
